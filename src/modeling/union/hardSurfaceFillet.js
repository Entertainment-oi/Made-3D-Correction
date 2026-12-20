import { edgeKey } from "../EditableMesh.js";
import { computeFaceUnitNormal } from "./topologyCleanup.js";

function dot3(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function sub3(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function addScaled3(a, b, s) {
  return { x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s };
}

function cross3(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function norm3(v) {
  const l = Math.hypot(v.x, v.y, v.z);
  if (l < 1e-12) return null;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

function faceAreaVec(face, verts) {
  let nx = 0, ny = 0, nz = 0;
  const n = face.length;
  for (let i = 0; i < n; i++) {
    const p = verts[face[i]];
    const q = verts[face[(i + 1) % n]];
    nx += (p.y - q.y) * (p.z + q.z);
    ny += (p.z - q.z) * (p.x + q.x);
    nz += (p.x - q.x) * (p.y + q.y);
  }
  return { x: nx, y: ny, z: nz, len: Math.hypot(nx, ny, nz) };
}

function buildPlaneBasis(n) {
  const ref = Math.abs(n.x) < 0.8 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
  const u = norm3(cross3(n, ref));
  if (!u) return null;
  const v = norm3(cross3(n, u));
  if (!v) return null;
  return { u, v, n };
}

function projectTo2D(p, origin, basis) {
  const r = sub3(p, origin);
  return { x: dot3(r, basis.u), y: dot3(r, basis.v) };
}

function getCornerUv(face, faceUvs, vi) {
  const idx = face.indexOf(vi);
  if (idx >= 0 && faceUvs && faceUvs[idx]) return faceUvs[idx].slice();
  return [0, 0];
}

function projectPointToPlane(p, planePoint, planeNormal) {
  const dist = dot3(sub3(p, planePoint), planeNormal);
  return addScaled3(p, planeNormal, -dist);
}

/**
 * Calcula direcciones de deslizamiento (miter) en Side A y Side B para cualquier bucle cerrado
 * cóncavo entre dos shells (plano-plano, plano-curvo, curvo-plano o curvo-curvo).
 */
function computeSideMiters({
  K,
  orientedVerts,
  orientedFaceIndices,
  vertFaces,
  faces,
  verts,
  fNormals,
  loopVertSet,
  isPlanar,
  planarNormal,
  isSideB,
}) {
  // 1. Normal hacia adentro de cada arista del bucle en el plano de su cara incidente
  const edgeOut = new Array(K);
  for (let i = 0; i < K; i++) {
    const a = orientedVerts[i];
    const b = orientedVerts[(i + 1) % K];
    const pa = verts[a], pb = verts[b];
    const dir = norm3(sub3(pb, pa));
    if (!dir) return null;
    const fi = orientedFaceIndices[i];
    const fn = isPlanar ? planarNormal : fNormals[fi];
    if (!fn) return null;
    let out = norm3(cross3(fn, dir));
    if (!out) return null;

    const f = faces[fi];
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < f.length; k++) {
      const p = verts[f[k]];
      cx += p.x; cy += p.y; cz += p.z;
    }
    const mid = { x: (pa.x + pb.x) * 0.5, y: (pa.y + pb.y) * 0.5, z: (pa.z + pb.z) * 0.5 };
    const toCenter = { x: cx / f.length - mid.x, y: cy / f.length - mid.y, z: cz / f.length - mid.z };
    if (dot3(toCenter, out) < 0) out = { x: -out.x, y: -out.y, z: -out.z };
    edgeOut[i] = out;
  }

  // 2. Para cada vértice del bucle, elegir vector de deslizamiento exacto:
  //    - Plano único: bisectriz exacta en el plano
  //    - Esquina viva (ej. aristas de cubo en Box+Sphere / Cyl+Box): seguir la arista viva compartida
  //    - Superficie curva suave (ej. esfera o cilindro): bisectriz tangente proyectada
  const miters = new Array(K);
  const vertNormals = new Array(K);
  const isCreaseVert = new Uint8Array(K);
  const slidePlaneNormals = new Array(K); // null si sigue arista viva exacta

  for (let i = 0; i < K; i++) {
    const vi = orientedVerts[i];
    const pv = verts[vi];
    const incF = vertFaces[i];
    const prevOut = edgeOut[(i - 1 + K) % K];
    const currOut = edgeOut[i];

    // Normal media del vértice en este lado
    let avgN = planarNormal;
    let minFaceDot = 1;
    if (!isPlanar) {
      let nx = 0, ny = 0, nz = 0;
      for (let k = 0; k < incF.length; k++) {
        const fn = fNormals[incF[k]];
        if (fn) { nx += fn.x; ny += fn.y; nz += fn.z; }
      }
      avgN = norm3({ x: nx, y: ny, z: nz });
      if (!avgN) return null;
      for (let k = 0; k < incF.length; k++) {
        const fn = fNormals[incF[k]];
        if (fn) {
          const dt = dot3(fn, avgN);
          if (dt < minFaceDot) minFaceDot = dt;
        }
      }
    }
    vertNormals[i] = avgN;

    // Si es plano único, bisectriz exacta en el plano
    if (isPlanar) {
      const bis = norm3({
        x: prevOut.x + currOut.x,
        y: prevOut.y + currOut.y,
        z: prevOut.z + currOut.z,
      });
      if (!bis) return null;
      const denom = Math.max(0.35, dot3(bis, currOut));
      const scale = Math.min(2.2, 1 / denom);
      miters[i] = { x: bis.x * scale, y: bis.y * scale, z: bis.z * scale };
      slidePlaneNormals[i] = planarNormal;
      continue;
    }

    // Buscar si las caras incidentes de este lado se encuentran en una arista viva (crease)
    const edgeToFaces = new Map();
    for (let k = 0; k < incF.length; k++) {
      const fi = incF[k];
      const f = faces[fi];
      const pos = f.indexOf(vi);
      if (pos < 0) continue;
      for (const w of [f[(pos - 1 + f.length) % f.length], f[(pos + 1) % f.length]]) {
        if (loopVertSet.has(w)) continue;
        let arr = edgeToFaces.get(w);
        if (!arr) { arr = []; edgeToFaces.set(w, arr); }
        arr.push(fi);
      }
    }

    const avgOutDir = norm3({
      x: prevOut.x + currOut.x,
      y: prevOut.y + currOut.y,
      z: prevOut.z + currOut.z,
    }) || currOut;

    // Recolectar aristas vivas que entran hacia el interior de este lado
    const creaseDirs = [];
    for (const [w, fList] of edgeToFaces.entries()) {
      if (fList.length < 2) continue;
      let pairMinDot = 1;
      for (let a = 0; a < fList.length; a++) {
        for (let b = a + 1; b < fList.length; b++) {
          const na = fNormals[fList[a]], nb = fNormals[fList[b]];
          if (na && nb) {
            const dt = dot3(na, nb);
            if (dt < pairMinDot) pairMinDot = dt;
          }
        }
      }
      if (pairMinDot < 0.86) {
        const dVec = sub3(verts[w], pv);
        const len = Math.hypot(dVec.x, dVec.y, dVec.z);
        if (len > 1e-6) {
          const uDir = { x: dVec.x / len, y: dVec.y / len, z: dVec.z / len };
          const align = dot3(uDir, avgOutDir);
          if (align > 0.15) creaseDirs.push({ dir: uDir, align, pairMinDot });
        }
      }
    }

    // Caso 1: esquina con arista viva única (ej. esquina de un cubo saliendo de una esfera/cilindro)
    if (creaseDirs.length === 1 && minFaceDot < 0.96) {
      const cd = creaseDirs[0];
      const dPrev = dot3(cd.dir, prevOut);
      const dCurr = dot3(cd.dir, currOut);
      const refAlign = Math.max(0.38, Math.min(cd.align, (dPrev + dCurr) * 0.5 > 0.1 ? (dPrev + dCurr) * 0.5 : cd.align));
      const scale = Math.min(2.2, 1 / refAlign);
      miters[i] = { x: cd.dir.x * scale, y: cd.dir.y * scale, z: cd.dir.z * scale };
      isCreaseVert[i] = 1;
      slidePlaneNormals[i] = null; // Desliza EXACTAMENTE sobre la arista viva
      continue;
    }

    // Caso 2: Side B clásico casi plano/vertical (preserva compatibilidad con cubos/cilindros sobre plano)
    if (isSideB && creaseDirs.length > 0 && minFaceDot < 0.92) {
      let ax = 0, ay = 0, az = 0;
      for (const cd of creaseDirs) { ax += cd.dir.x; ay += cd.dir.y; az += cd.dir.z; }
      const avgDir = norm3({ x: ax, y: ay, z: az });
      if (avgDir) {
        const align = Math.max(0.38, dot3(avgDir, avgOutDir));
        const scale = Math.min(2.2, 1 / align);
        miters[i] = { x: avgDir.x * scale, y: avgDir.y * scale, z: avgDir.z * scale };
        isCreaseVert[i] = 1;
        slidePlaneNormals[i] = null;
        continue;
      }
    }

    // Caso 3: superficie curva suave o cara plana individual (esfera, cilindro, cara de caja sin esquina)
    // Si todas las caras incidentes son prácticamente coplanares (ej. en medio de una cara del cubo),
    // usar directamente la normal exacta de la cara para evitar cualquier alabeo.
    const refN = minFaceDot >= 0.996 ? (fNormals[incF[0]] || avgN) : avgN;
    const proj = (v) => norm3(addScaled3(v, refN, -dot3(v, refN)));
    const pPrev = proj(prevOut) || prevOut;
    const pCurr = proj(currOut) || currOut;
    const bis = norm3({ x: pPrev.x + pCurr.x, y: pPrev.y + pCurr.y, z: pPrev.z + pCurr.z });
    if (!bis) {
      // Respaldo: usar la arista saliente hacia el interior de este lado
      const fallback = proj(avgOutDir) || avgOutDir;
      miters[i] = fallback;
      slidePlaneNormals[i] = refN;
      continue;
    }
    const denom = Math.max(0.42, dot3(bis, pCurr));
    const scale = Math.min(2.2, 1 / denom);
    miters[i] = { x: bis.x * scale, y: bis.y * scale, z: bis.z * scale };
    slidePlaneNormals[i] = refN;
  }

  return { miters, vertNormals, isCreaseVert, slidePlaneNormals, edgeOut };
}

/**
 * Calcula la posición desplazada de un vértice sobre su lado, proyectándola sobre el plano
 * de la cara incidente más alineada en superficies curvas para evitar que el anillo "flote".
 */
function evalSidePoint(baseP, miter, dist, vi, incF, faces, verts, fNormals, isPlanar, isCrease, slidePlaneN) {
  const raw = addScaled3(baseP, miter, dist);
  if (isPlanar || isCrease || !slidePlaneN) return raw;
  // Para vértices en superficies curvas, elegir la cara incidente más alineada con la dirección de avance
  // y proyectar el punto sobre su plano para que descanse al ras de la curva.
  let bestFn = slidePlaneN;
  if (incF.length > 1) {
    const mLen = Math.hypot(miter.x, miter.y, miter.z) || 1;
    const mdx = miter.x / mLen, mdy = miter.y / mLen, mdz = miter.z / mLen;
    let bestScore = -Infinity;
    for (let k = 0; k < incF.length; k++) {
      const f = faces[incF[k]];
      const fn = fNormals[incF[k]];
      if (!fn) continue;
      let cx = 0, cy = 0, cz = 0;
      for (let m = 0; m < f.length; m++) {
        cx += verts[f[m]].x; cy += verts[f[m]].y; cz += verts[f[m]].z;
      }
      const dx = cx / f.length - baseP.x, dy = cy / f.length - baseP.y, dz = cz / f.length - baseP.z;
      const dl = Math.hypot(dx, dy, dz) || 1;
      const score = (dx * mdx + dy * mdy + dz * mdz) / dl;
      if (score > bestScore) { bestScore = score; bestFn = fn; }
    }
  }
  return projectPointToPlane(raw, baseP, bestFn);
}

/**
 * Construye chaflanes/fillets 360° exclusivamente con quads limpios sobre bucles cerrados
 * cóncavos entre dos shells:
 *  - Plano-plano (ej. cubo sobre cubo)
 *  - Plano-curvo / curvo-plano (ej. cilindro/esfera con cubo)
 *  - Curvo-curvo (ej. esfera+esfera, cilindro+cilindro, toroide+esfera)
 * Conserva intactos los quads exteriores existentes sin triangular ni añadir ruido.
 */
export function applyPlanarLoopQuadFillet(editableMesh, faceOrigins, seamEdges, s) {
  if (!editableMesh || !faceOrigins || !seamEdges || seamEdges.length < 3) {
    return { applied: false, handledEdges: new Set(), refinedFaces: 0 };
  }

  const verts = editableMesh.verts;
  const faces = editableMesh.faces;
  const topo = editableMesh.getTopology();
  const fNormals = faces.map((f) => computeFaceUnitNormal(f, verts));

  // Agrupar aristas de costura por vértice
  const adj = new Map();
  const addAdj = (u, e) => {
    let arr = adj.get(u);
    if (!arr) { arr = []; adj.set(u, arr); }
    arr.push(e);
  };
  for (let i = 0; i < seamEdges.length; i++) {
    const e = seamEdges[i];
    if (e.faces.length !== 2) continue;
    addAdj(e.a, e);
    addAdj(e.b, e);
  }

  // Extraer bucles cerrados simples (grado === 2 en todos los vértices)
  const visitedEdge = new Set();
  const candidateLoops = [];
  for (let i = 0; i < seamEdges.length; i++) {
    const startE = seamEdges[i];
    if (startE.faces.length !== 2 || visitedEdge.has(startE.key)) continue;

    const compVerts = new Set([startE.a, startE.b]);
    const compEdges = new Set();
    const queue = [startE.a, startE.b];
    let simpleClosed = true;

    while (queue.length) {
      const u = queue.pop();
      const inc = adj.get(u) || [];
      if (inc.length !== 2) simpleClosed = false;
      for (let k = 0; k < inc.length; k++) {
        const ie = inc[k];
        if (!compEdges.has(ie.key)) {
          compEdges.add(ie.key);
          visitedEdge.add(ie.key);
        }
        const w = ie.a === u ? ie.b : ie.a;
        if (!compVerts.has(w)) {
          compVerts.add(w);
          queue.push(w);
        }
      }
    }
    if (!simpleClosed || compEdges.size < 3 || compVerts.size !== compEdges.size) continue;

    const loopVerts = [startE.a];
    const loopEdges = [startE];
    let prevV = startE.a;
    let curV = startE.b;
    while (curV !== startE.a && loopVerts.length <= compVerts.size + 1) {
      loopVerts.push(curV);
      const inc = adj.get(curV) || [];
      const nextE = inc.find((ie) => (ie.a === curV ? ie.b : ie.a) !== prevV);
      if (!nextE) break;
      loopEdges.push(nextE);
      prevV = curV;
      curV = nextE.a === curV ? nextE.b : nextE.a;
    }
    if (curV !== startE.a || loopVerts.length !== compVerts.size) continue;
    candidateLoops.push({ loopVerts, loopEdges });
  }

  if (!candidateLoops.length) {
    return { applied: false, handledEdges: new Set(), refinedFaces: 0 };
  }

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
    if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
  }
  const diag = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) || 1;
  const planeTol = Math.max(1e-4, diag * 2e-3);

  const usedVerts = new Set();
  const usedFaces = new Set();
  const handledEdges = new Set();
  const planned = [];

  for (let li = 0; li < candidateLoops.length; li++) {
    const { loopVerts, loopEdges } = candidateLoops[li];
    const K = loopVerts.length;
    if (loopVerts.some((vi) => usedVerts.has(vi))) continue;

    const s0 = faceOrigins[loopEdges[0].faces[0]]?.shell ?? -1;
    const s1 = faceOrigins[loopEdges[0].faces[1]]?.shell ?? -1;
    if (s0 < 0 || s1 < 0 || s0 === s1) continue;

    let validPair = true;
    const shell0Faces = [];
    const shell1Faces = [];
    for (let i = 0; i < K; i++) {
      const e = loopEdges[i];
      const shA = faceOrigins[e.faces[0]]?.shell ?? -1;
      const shB = faceOrigins[e.faces[1]]?.shell ?? -1;
      if (shA === s0 && shB === s1) {
        shell0Faces.push(e.faces[0]);
        shell1Faces.push(e.faces[1]);
      } else if (shA === s1 && shB === s0) {
        shell0Faces.push(e.faces[1]);
        shell1Faces.push(e.faces[0]);
      } else {
        validPair = false;
        break;
      }
    }
    if (!validPair) continue;

    const isPlanarSide = (sideFaces) => {
      const nRef = fNormals[sideFaces[0]];
      if (!nRef) return null;
      const pRef = verts[loopVerts[0]];
      for (let i = 0; i < K; i++) {
        const ni = fNormals[sideFaces[i]];
        if (!ni || dot3(ni, nRef) < 0.9985) return null;
        if (Math.abs(dot3(sub3(verts[loopVerts[i]], pRef), nRef)) > planeTol) return null;
      }
      return nRef;
    };

    const n0 = isPlanarSide(shell0Faces);
    const n1 = isPlanarSide(shell1Faces);
    const isPlanarHostCase = Boolean(n0 || n1);

    let shellA = s0, shellB = s1;
    let hostNormal = n0;
    let otherNormal = n1;
    let edgeFacesA = shell0Faces;
    let edgeFacesB = shell1Faces;

    if (n0 && n1) {
      const area0 = faceAreaVec(faces[shell0Faces[0]], verts).len;
      const area1 = faceAreaVec(faces[shell1Faces[0]], verts).len;
      if (area1 > area0) {
        shellA = s1; shellB = s0; hostNormal = n1; otherNormal = n0;
        edgeFacesA = shell1Faces; edgeFacesB = shell0Faces;
      }
    } else if (!n0 && n1) {
      shellA = s1; shellB = s0; hostNormal = n1; otherNormal = null;
      edgeFacesA = shell1Faces; edgeFacesB = shell0Faces;
    }

    // En caso plano huésped, verificar ángulo claro de levantamiento (> ~35°)
    if (isPlanarHostCase) {
      let sideBOk = true;
      for (let i = 0; i < K; i++) {
        const nB = fNormals[edgeFacesB[i]];
        if (!nB) { sideBOk = false; break; }
        const dt = dot3(nB, hostNormal);
        if (dt > 0.82 || dt < -0.55) { sideBOk = false; break; }
      }
      if (!sideBOk) continue;
    } else {
      // En caso general (curvo-curvo o multi-plano), verificar que ambas caras tengan diedro real
      let dihedralOk = true;
      for (let i = 0; i < K; i++) {
        const nA = fNormals[edgeFacesA[i]];
        const nB = fNormals[edgeFacesB[i]];
        if (!nA || !nB) { dihedralOk = false; break; }
        const dt = dot3(nA, nB);
        if (dt > 0.90 || dt < -0.82) { dihedralOk = false; break; }
      }
      if (!dihedralOk) continue;
    }

    // Orientar el bucle para que cada cara fA recorra la arista dirigida v_i -> v_{i+1}
    let orientedVerts = loopVerts.slice();
    let orientedEdges = loopEdges.slice();
    let orientedFA = edgeFacesA.slice();
    let orientedFB = edgeFacesB.slice();
    {
      const f0 = faces[orientedFA[0]];
      const idx0 = f0.indexOf(orientedVerts[0]);
      if (idx0 < 0) continue;
      if (f0[(idx0 + 1) % f0.length] !== orientedVerts[1]) {
        orientedVerts.reverse();
        orientedEdges.reverse();
        orientedFA.reverse();
        orientedFB.reverse();
        orientedEdges.push(orientedEdges.shift());
        orientedFA.push(orientedFA.shift());
        orientedFB.push(orientedFB.shift());
      }
      let orientOk = true;
      for (let i = 0; i < K; i++) {
        const a = orientedVerts[i];
        const b = orientedVerts[(i + 1) % K];
        const fA = faces[orientedFA[i]];
        const fB = faces[orientedFB[i]];
        const ia = fA.indexOf(a);
        const ib = fB.indexOf(b);
        if (ia < 0 || fA[(ia + 1) % fA.length] !== b) { orientOk = false; break; }
        if (ib < 0 || fB[(ib + 1) % fB.length] !== a) { orientOk = false; break; }
      }
      if (!orientOk) continue;
    }

    const loopVertSet = new Set(orientedVerts);

    // Recolectar caras incidentes a cada vértice del bucle en Side A y Side B
    const vertFacesA = new Array(K);
    const vertFacesB = new Array(K);
    const allFacesA = new Set();
    const allFacesB = new Set();
    let fanClean = true;
    for (let i = 0; i < K; i++) {
      const vi = orientedVerts[i];
      const inc = topo.vertFaces[vi] || [];
      const fA = [];
      const fB = [];
      for (let k = 0; k < inc.length; k++) {
        const fi = inc[k];
        if (usedFaces.has(fi)) { fanClean = false; break; }
        const sh = faceOrigins[fi]?.shell ?? -1;
        if (sh === shellA) { fA.push(fi); allFacesA.add(fi); }
        else if (sh === shellB) { fB.push(fi); allFacesB.add(fi); }
        else { fanClean = false; break; }
      }
      if (!fanClean || !fA.length || !fB.length) { fanClean = false; break; }
      if (isPlanarHostCase) {
        for (let k = 0; k < fA.length; k++) {
          const fn = fNormals[fA[k]];
          if (!fn || dot3(fn, hostNormal) < 0.9985) { fanClean = false; break; }
        }
        if (!fanClean) break;
      }
      vertFacesA[i] = fA;
      vertFacesB[i] = fB;
    }
    if (!fanClean) continue;

    // Verificar que ninguna cara de Side A o Side B tenga vértices duplicados y tenga geometría válida
    let sideARes = null;
    let sideBRes = null;

    if (isPlanarHostCase) {
      // Preservar exactamente el cálculo de ingletes del caso plano huésped
      const edgeOutA = new Array(K);
      let edgeOutOk = true;
      for (let i = 0; i < K; i++) {
        const a = orientedVerts[i];
        const b = orientedVerts[(i + 1) % K];
        const pa = verts[a], pb = verts[b];
        const dir = norm3(sub3(pb, pa));
        if (!dir) { edgeOutOk = false; break; }
        let out = norm3(cross3(hostNormal, dir));
        if (!out) { edgeOutOk = false; break; }
        const fA = faces[orientedFA[i]];
        let cx = 0, cy = 0, cz = 0;
        for (let k = 0; k < fA.length; k++) {
          cx += verts[fA[k]].x; cy += verts[fA[k]].y; cz += verts[fA[k]].z;
        }
        const mid = { x: (pa.x + pb.x) * 0.5, y: (pa.y + pb.y) * 0.5, z: (pa.z + pb.z) * 0.5 };
        const toCenter = { x: cx / fA.length - mid.x, y: cy / fA.length - mid.y, z: cz / fA.length - mid.z };
        if (dot3(toCenter, out) < 0) out = { x: -out.x, y: -out.y, z: -out.z };
        edgeOutA[i] = out;
      }
      if (!edgeOutOk) continue;

      const miterA = new Array(K);
      const miterB = new Array(K);
      const maxLenB = new Array(K);
      let mitersOk = true;
      for (let i = 0; i < K; i++) {
        const prevOut = edgeOutA[(i - 1 + K) % K];
        const currOut = edgeOutA[i];
        const bis = norm3({ x: prevOut.x + currOut.x, y: prevOut.y + currOut.y, z: prevOut.z + currOut.z });
        if (!bis) { mitersOk = false; break; }
        const denom = Math.max(0.35, dot3(bis, currOut));
        const scale = 1 / denom;
        miterA[i] = { x: bis.x * scale, y: bis.y * scale, z: bis.z * scale };

        const vi = orientedVerts[i];
        const pv = verts[vi];
        const sideBEdgeDirs = [];
        let minBLen = Infinity;
        const seenNbr = new Set();
        for (let k = 0; k < vertFacesB[i].length; k++) {
          const fB = faces[vertFacesB[i][k]];
          const pos = fB.indexOf(vi);
          if (pos < 0) continue;
          const candNbrs = [fB[(pos - 1 + fB.length) % fB.length], fB[(pos + 1) % fB.length]];
          for (let m = 0; m < candNbrs.length; m++) {
            const w = candNbrs[m];
            if (loopVertSet.has(w) || seenNbr.has(w)) continue;
            seenNbr.add(w);
            const dVec = sub3(verts[w], pv);
            const len = Math.hypot(dVec.x, dVec.y, dVec.z);
            if (len < 1e-6) continue;
            const uDir = { x: dVec.x / len, y: dVec.y / len, z: dVec.z / len };
            const hDot = dot3(uDir, hostNormal);
            if (hDot > 0.2) {
              sideBEdgeDirs.push({ dir: uDir, len, hDot });
              if (len < minBLen) minBLen = len;
            }
          }
        }
        if (!sideBEdgeDirs.length || !Number.isFinite(minBLen)) { mitersOk = false; break; }
        let ax = 0, ay = 0, az = 0;
        for (let k = 0; k < sideBEdgeDirs.length; k++) {
          ax += sideBEdgeDirs[k].dir.x;
          ay += sideBEdgeDirs[k].dir.y;
          az += sideBEdgeDirs[k].dir.z;
        }
        const avgDir = norm3({ x: ax, y: ay, z: az });
        if (!avgDir) { mitersOk = false; break; }
        const hDotAvg = dot3(avgDir, hostNormal);
        if (hDotAvg < 0.25) { mitersOk = false; break; }
        const bScale = 1 / Math.max(0.35, hDotAvg);
        miterB[i] = { x: avgDir.x * bScale, y: avgDir.y * bScale, z: avgDir.z * bScale };
        maxLenB[i] = minBLen * hDotAvg;
      }
      if (!mitersOk) continue;

      sideARes = {
        miters: miterA,
        vertNormals: new Array(K).fill(hostNormal),
        isCreaseVert: new Uint8Array(K),
        slidePlaneNormals: new Array(K).fill(hostNormal),
        isPlanar: true,
      };
      sideBRes = {
        miters: miterB,
        vertNormals: new Array(K).fill(null),
        isCreaseVert: new Uint8Array(K).fill(1),
        slidePlaneNormals: new Array(K).fill(null),
        isPlanar: Boolean(otherNormal),
        maxLenB,
      };
    } else {
      const mA = computeSideMiters({
        K, orientedVerts, orientedFaceIndices: orientedFA, vertFaces: vertFacesA,
        faces, verts, fNormals, loopVertSet, isPlanar: false, planarNormal: null, isSideB: false,
      });
      const mB = computeSideMiters({
        K, orientedVerts, orientedFaceIndices: orientedFB, vertFaces: vertFacesB,
        faces, verts, fNormals, loopVertSet, isPlanar: false, planarNormal: null, isSideB: true,
      });
      if (!mA || !mB) continue;
      sideARes = { ...mA, isPlanar: false };
      sideBRes = { ...mB, isPlanar: false };
    }

    // Calcular distancia máxima segura (Clamp Overlap) sobre Side A y Side B
    const clampSideRayD = (vi, miter, incF, slideN) => {
      let localMax = Infinity;
      const pv = verts[vi];
      const mLen = Math.hypot(miter.x, miter.y, miter.z);
      if (mLen < 1e-6) return 0;

      // Límite por intersección de rayo 2D en el plano local de cada cara incidente
      for (let k = 0; k < incF.length; k++) {
        const f = faces[incF[k]];
        const fn = fNormals[incF[k]] || slideN;
        if (!fn) continue;
        const fBasis = buildPlaneBasis(fn);
        if (!fBasis) continue;
        const p2 = projectTo2D(pv, pv, fBasis);
        const mProj = addScaled3(miter, fn, -dot3(miter, fn));
        const m2 = { x: dot3(mProj, fBasis.u), y: dot3(mProj, fBasis.v) };
        if (Math.hypot(m2.x, m2.y) < 1e-6) continue;

        const fnLen = f.length;
        for (let m = 0; m < fnLen; m++) {
          const u = f[m];
          const v = f[(m + 1) % fnLen];
          if (u === vi || v === vi) continue;
          const s1 = projectTo2D(verts[u], pv, fBasis);
          const s2 = projectTo2D(verts[v], pv, fBasis);
          const ex = s2.x - s1.x, ey = s2.y - s1.y;
          const denom = m2.x * ey - m2.y * ex;
          if (Math.abs(denom) < 1e-9) continue;
          const rx = s1.x - p2.x, ry = s1.y - p2.y;
          const t = (rx * ey - ry * ex) / denom;
          const segU = (rx * m2.y - ry * m2.x) / denom;
          if (t > 1e-6 && segU >= -0.02 && segU <= 1.02) {
            const segLen = Math.hypot(ex, ey);
            // Dejar un margen proporcional a la longitud de la arista opuesta para evitar
            // triángulos aguja cuando el bucle se acerca a un borde largo (ej. cara de cubo).
            const safeT = Math.min(t * 0.78, Math.max(t * 0.25, t - segLen * 0.038));
            localMax = Math.min(localMax, safeT);
          }
        }
      }
      return localMax;
    };

    let dMax = Infinity;
    let dArrA = null;
    let dArrB = null;
    if (isPlanarHostCase) {
      const basis = buildPlaneBasis(hostNormal);
      if (!basis) continue;
      const origin = verts[orientedVerts[0]];
      for (let i = 0; i < K; i++) {
        dMax = Math.min(dMax, sideBRes.maxLenB[i] * 0.85);
        const vi = orientedVerts[i];
        const p2 = projectTo2D(verts[vi], origin, basis);
        const m2 = { x: dot3(sideARes.miters[i], basis.u), y: dot3(sideARes.miters[i], basis.v) };
        for (let k = 0; k < vertFacesA[i].length; k++) {
          const fA = faces[vertFacesA[i][k]];
          const fn = fA.length;
          for (let m = 0; m < fn; m++) {
            const u = fA[m], v = fA[(m + 1) % fn];
            if (u === vi || v === vi) continue;
            const s1 = projectTo2D(verts[u], origin, basis);
            const s2 = projectTo2D(verts[v], origin, basis);
            const ex = s2.x - s1.x, ey = s2.y - s1.y;
            const denom = m2.x * ey - m2.y * ex;
            if (Math.abs(denom) < 1e-9) continue;
            const rx = s1.x - p2.x, ry = s1.y - p2.y;
            const t = (rx * ey - ry * ex) / denom;
            const segU = (rx * m2.y - ry * m2.x) / denom;
            if (t > 1e-6 && segU >= -0.02 && segU <= 1.02) {
              dMax = Math.min(dMax, t * 0.88);
            }
          }
        }
      }
      for (let i = 0; i < K; i++) {
        const j = (i + 1) % K;
        const pi = verts[orientedVerts[i]];
        const pj = verts[orientedVerts[j]];
        const eVec = sub3(pj, pi);
        const eLen = Math.hypot(eVec.x, eVec.y, eVec.z);
        if (eLen < 1e-6) { dMax = 0; break; }
        const eDir = { x: eVec.x / eLen, y: eVec.y / eLen, z: eVec.z / eLen };
        const deltaM = sub3(sideARes.miters[j], sideARes.miters[i]);
        const rate = dot3(deltaM, eDir);
        if (rate < -1e-6) {
          dMax = Math.min(dMax, (eLen * 0.82) / -rate);
        }
      }
      if (!Number.isFinite(dMax) || dMax < Math.max(1e-4, diag * 0.008)) continue;
    } else {
      dArrA = new Float64Array(K);
      dArrB = new Float64Array(K);
      const localMins = [];
      for (let i = 0; i < K; i++) {
        const vi = orientedVerts[i];
        const maxA = clampSideRayD(vi, sideARes.miters[i], vertFacesA[i], sideARes.vertNormals[i]);
        const maxB = clampSideRayD(vi, sideBRes.miters[i], vertFacesB[i], sideBRes.vertNormals[i]);
        dArrA[i] = Number.isFinite(maxA) ? maxA : diag;
        dArrB[i] = Number.isFinite(maxB) ? maxB : diag;
        localMins.push(Math.min(dArrA[i], dArrB[i]));
      }
      localMins.sort((a, b) => a - b);
      // Usar un percentil robusto (mediana) como referencia para que una arista diminuta
      // no ahogue ni aborte el chaflán 360° en todo el bucle.
      const refCap = localMins[Math.floor(localMins.length * 0.5)] || 0;
      if (!Number.isFinite(refCap) || refCap < Math.max(1e-4, diag * 0.0015)) continue;
      dMax = refCap;
    }

    // Tamaño característico del bucle (bounding box 3D o 2D en plano huésped)
    let loopMinSpan;
    if (isPlanarHostCase) {
      const basis = buildPlaneBasis(hostNormal);
      const origin = verts[orientedVerts[0]];
      let bMinX = Infinity, bMinY = Infinity, bMaxX = -Infinity, bMaxY = -Infinity;
      for (let i = 0; i < K; i++) {
        const p2 = projectTo2D(verts[orientedVerts[i]], origin, basis);
        if (p2.x < bMinX) bMinX = p2.x; if (p2.x > bMaxX) bMaxX = p2.x;
        if (p2.y < bMinY) bMinY = p2.y; if (p2.y > bMaxY) bMaxY = p2.y;
      }
      loopMinSpan = Math.max(diag * 0.02, Math.min(bMaxX - bMinX, bMaxY - bMinY));
    } else {
      let lx0 = Infinity, ly0 = Infinity, lz0 = Infinity;
      let lx1 = -Infinity, ly1 = -Infinity, lz1 = -Infinity;
      for (let i = 0; i < K; i++) {
        const p = verts[orientedVerts[i]];
        if (p.x < lx0) lx0 = p.x; if (p.x > lx1) lx1 = p.x;
        if (p.y < ly0) ly0 = p.y; if (p.y > ly1) ly1 = p.y;
        if (p.z < lz0) lz0 = p.z; if (p.z > lz1) lz1 = p.z;
      }
      const spans = [lx1 - lx0, ly1 - ly0, lz1 - lz0].sort((a, b) => a - b);
      loopMinSpan = Math.max(diag * 0.02, spans[1]);
    }

    const clampedCap = Math.min(dMax, loopMinSpan * (isPlanarHostCase ? 0.78 : 0.45));
    let d = clampedCap * (isPlanarHostCase ? (0.18 + 0.82 * s) : (0.28 + 0.72 * s));
    if (d < Math.max(1e-4, diag * (isPlanarHostCase ? 0.005 : 0.0012))) continue;

    // Validar que ninguna cara en Side A o Side B invierta o colapse
    const origNormA = new Map();
    const origAreaA = new Map();
    for (const fi of allFacesA) {
      origAreaA.set(fi, faceAreaVec(faces[fi], verts).len);
      origNormA.set(fi, fNormals[fi]);
    }
    const origNormB = new Map();
    const origAreaB = new Map();
    for (const fi of allFacesB) {
      origAreaB.set(fi, faceAreaVec(faces[fi], verts).len);
      origNormB.set(fi, fNormals[fi]);
    }

    const minDotAllowedA = isPlanarHostCase ? 0.92 : 0.72;
    const minDotAllowedB = isPlanarHostCase ? 0.92 : 0.72;

    const evalPlanarOrVarPoint = (i, dist, isB) => {
      const vi = orientedVerts[i];
      const p = verts[vi];
      const res = isB ? sideBRes : sideARes;
      const vf = isB ? vertFacesB[i] : vertFacesA[i];
      return evalSidePoint(
        p, res.miters[i], dist, vi, vf, faces, verts, fNormals,
        res.isPlanar, res.isCreaseVert[i], res.slidePlaneNormals[i]
      );
    };

    const checkFaceSet = (faceSet, tempMap, origN, origA, minDot, outBadVerts) => {
      let ok = true;
      for (const fi of faceSet) {
        const f = faces[fi];
        const pts = f.map((vi) => tempMap.get(vi) || verts[vi]);
        let nx = 0, ny = 0, nz = 0;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i], q = pts[(i + 1) % pts.length];
          nx += (p.y - q.y) * (p.z + q.z);
          ny += (p.z - q.z) * (p.x + q.x);
          nz += (p.x - q.x) * (p.y + q.y);
        }
        const len = Math.hypot(nx, ny, nz);
        const refArea = origA.get(fi) || 0;
        const refN = origN.get(fi);
        const bad =
          len < Math.max(1e-12, refArea * 0.03) ||
          (refN && (nx * refN.x + ny * refN.y + nz * refN.z) / len < minDot);
        if (bad) {
          ok = false;
          if (!outBadVerts) return false;
          for (let m = 0; m < f.length; m++) outBadVerts.add(f[m]);
        }
      }
      return ok;
    };

    let dPerA = null;
    let dPerB = null;
    let dValid = false;

    if (isPlanarHostCase) {
      for (let attempt = 0; attempt < 8; attempt++) {
        const tempA = new Map();
        const tempB = new Map();
        for (let i = 0; i < K; i++) {
          const vi = orientedVerts[i];
          tempA.set(vi, evalPlanarOrVarPoint(i, d, false));
          tempB.set(vi, evalPlanarOrVarPoint(i, d, true));
        }
        if (
          checkFaceSet(allFacesA, tempA, origNormA, origAreaA, minDotAllowedA, null) &&
          checkFaceSet(allFacesB, tempB, origNormB, origAreaB, minDotAllowedB, null)
        ) {
          dValid = true;
          break;
        }
        d *= 0.72;
      }
      if (!dValid || d < Math.max(1e-4, diag * 0.0025)) continue;
      dPerA = new Float64Array(K).fill(d);
      dPerB = new Float64Array(K).fill(d);
    } else {
      const capA = new Float64Array(K);
      const capB = new Float64Array(K);
      for (let i = 0; i < K; i++) {
        capA[i] = Math.min(d, dArrA[i]);
        capB[i] = Math.min(d, dArrB[i]);
      }

      // Evitar auto-intersección entre vecinos en ambos lados (respetando ancho local)
      const clampNeighbors = (arr, mArr) => {
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < K; i++) {
            const j = (i + 1) % K;
            const pi = verts[orientedVerts[i]];
            const pj = verts[orientedVerts[j]];
            const eVec = sub3(pj, pi);
            const eLen = Math.hypot(eVec.x, eVec.y, eVec.z);
            if (eLen < 1e-6) { arr[i] = 0; arr[j] = 0; continue; }
            const eDir = { x: eVec.x / eLen, y: eVec.y / eLen, z: eVec.z / eLen };
            const piNext = addScaled3(pi, mArr[i], arr[i]);
            const pjNext = addScaled3(pj, mArr[j], arr[j]);
            const curProj = dot3(sub3(pjNext, piNext), eDir);
            if (curProj < eLen * 0.18) {
              const rateI = dot3(mArr[i], eDir);
              const rateJ = -dot3(mArr[j], eDir);
              const closing = Math.max(0, rateI) * arr[i] + Math.max(0, rateJ) * arr[j];
              if (closing > 1e-8) {
                const need = eLen * 0.82;
                const scale = Math.max(0.05, Math.min(1, need / closing));
                if (rateI > 1e-6) arr[i] *= scale;
                if (rateJ > 1e-6) arr[j] *= scale;
              }
            }
          }
        }
      };

      const smoothClamped = (arr, maxArr) => {
        for (let pass = 0; pass < 2; pass++) {
          const next = new Float64Array(K);
          for (let i = 0; i < K; i++) {
            const prev = arr[(i - 1 + K) % K];
            const nxt = arr[(i + 1) % K];
            const avg = arr[i] * 0.5 + (prev + nxt) * 0.25;
            next[i] = Math.min(maxArr[i], avg);
          }
          for (let i = 0; i < K; i++) arr[i] = next[i];
        }
      };

      dPerA = capA.slice();
      dPerB = capB.slice();
      smoothClamped(dPerA, capA);
      smoothClamped(dPerB, capB);
      clampNeighbors(dPerA, sideARes.miters);
      clampNeighbors(dPerB, sideBRes.miters);

      const vToIdx = new Map();
      for (let i = 0; i < K; i++) vToIdx.set(orientedVerts[i], i);

      // Si alguna cara falla validación, encoger únicamente sus vértices incidentes
      for (let attempt = 0; attempt < 10; attempt++) {
        const tempA = new Map();
        const tempB = new Map();
        for (let i = 0; i < K; i++) {
          const vi = orientedVerts[i];
          tempA.set(vi, evalPlanarOrVarPoint(i, dPerA[i], false));
          tempB.set(vi, evalPlanarOrVarPoint(i, dPerB[i], true));
        }
        const badA = new Set();
        const badB = new Set();
        const okA = checkFaceSet(allFacesA, tempA, origNormA, origAreaA, minDotAllowedA, badA);
        const okB = checkFaceSet(allFacesB, tempB, origNormB, origAreaB, minDotAllowedB, badB);
        if (okA && okB) { dValid = true; break; }
        for (const vi of badA) {
          const idx = vToIdx.get(vi);
          if (idx !== undefined) dPerA[idx] *= 0.68;
        }
        for (const vi of badB) {
          const idx = vToIdx.get(vi);
          if (idx !== undefined) dPerB[idx] *= 0.68;
        }
      }

      if (!dValid) continue;
      // Garantizar un desplazamiento mínimo visible en el bucle
      const medA = Array.from(dPerA).sort((a, b) => a - b)[Math.floor(K * 0.5)] || 0;
      const medB = Array.from(dPerB).sort((a, b) => a - b)[Math.floor(K * 0.5)] || 0;
      if (Math.min(medA, medB) < Math.max(1e-4, diag * 0.0012)) continue;
    }

    planned.push({
      K,
      shellA,
      shellB,
      isPlanarHostCase,
      orientedVerts,
      orientedEdges,
      orientedFA,
      orientedFB,
      vertFacesA,
      vertFacesB,
      allFacesA,
      allFacesB,
      sideARes,
      sideBRes,
      d,
      dPerA,
      dPerB,
    });
    for (let i = 0; i < K; i++) {
      usedVerts.add(orientedVerts[i]);
      handledEdges.add(orientedEdges[i].key);
    }
    for (const fi of allFacesA) usedFaces.add(fi);
    for (const fi of allFacesB) usedFaces.add(fi);
  }

  if (!planned.length) {
    return { applied: false, handledEdges: new Set(), refinedFaces: 0 };
  }

  const segs = Math.max(2, Math.min(5, Math.round(2 + 3 * s)));
  const droppedFaces = new Set();
  const protectedFaces = new Set(usedFaces);
  let refinedFaces = 0;

  const segIntersectStrict2D = (a, b, c, d) => {
    const abx = b.x - a.x, aby = b.y - a.y;
    const cdx = d.x - c.x, cdy = d.y - c.y;
    const denom = abx * cdy - aby * cdx;
    if (Math.abs(denom) < 1e-10) return false;
    const acx = c.x - a.x, acy = c.y - a.y;
    const t = (acx * cdy - acy * cdx) / denom;
    const u = (acx * aby - acy * abx) / denom;
    return t > 1e-5 && t < 1 - 1e-5 && u > 1e-5 && u < 1 - 1e-5;
  };

  const signedArea2D = (pts) => {
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      sum += p.x * q.y - q.x * p.y;
    }
    return sum * 0.5;
  };

  const tryCleanPlanarHostAnnulus = (allFacesA, innerRingSet, hostNormal, shellA) => {
    const basis = buildPlaneBasis(hostNormal);
    if (!basis) return false;

    // Recolectar medias aristas dirigidas de allFacesA y cancelar pares interiores opuestos
    const halfEdges = new Map();
    const uvMap = new Map();
    let origAreaSum = 0;
    for (const fi of allFacesA) {
      if (droppedFaces.has(fi)) return false;
      const f = faces[fi];
      const fuv = editableMesh.faceUvs[fi] || [];
      const n = f.length;
      if (n < 3) return false;
      origAreaSum += faceAreaVec(f, verts).len * 0.5;
      for (let i = 0; i < n; i++) {
        const u = f[i];
        const v = f[(i + 1) % n];
        if (!uvMap.has(u) && fuv[i]) uvMap.set(u, fuv[i].slice());
        const revKey = `${v}->${u}`;
        if (halfEdges.has(revKey)) {
          halfEdges.delete(revKey);
        } else {
          halfEdges.set(`${u}->${v}`, [u, v, fi, i]);
        }
      }
    }

    // Construir bucles de frontera a partir de las medias aristas restantes
    const outMap = new Map();
    const inDeg = new Map();
    for (const [u, v, fi, idx] of halfEdges.values()) {
      if (outMap.has(u)) return false;
      outMap.set(u, [v, fi, idx]);
      inDeg.set(v, (inDeg.get(v) || 0) + 1);
    }
    if (outMap.size < 6) return false;
    for (const u of outMap.keys()) {
      if (inDeg.get(u) !== 1) return false;
    }

    const loops = [];
    const seenV = new Set();
    for (const startU of outMap.keys()) {
      if (seenV.has(startU)) continue;
      const loop = [];
      let cur = startU;
      while (!seenV.has(cur)) {
        seenV.add(cur);
        loop.push(cur);
        const nxt = outMap.get(cur);
        if (!nxt) return false;
        cur = nxt[0];
      }
      if (cur !== startU || loop.length < 3) return false;
      loops.push(loop);
    }
    if (loops.length !== 2) return false;

    const l0IsInner = loops[0].every((vi) => innerRingSet.has(vi));
    const l1IsInner = loops[1].every((vi) => innerRingSet.has(vi));
    if (l0IsInner === l1IsInner) return false;
    const innerLoop = l0IsInner ? loops[0] : loops[1];
    const outerLoop = l0IsInner ? loops[1] : loops[0];
    if (outerLoop.length < 3 || innerLoop.length < 6) return false;

    const origin = verts[outerLoop[0]];
    const outer2D = outerLoop.map((vi) => projectTo2D(verts[vi], origin, basis));
    const inner2D = innerLoop.map((vi) => projectTo2D(verts[vi], origin, basis));
    const outerArea = signedArea2D(outer2D);
    const innerArea = signedArea2D(inner2D);
    if (outerArea <= 1e-8 || innerArea >= -1e-8) return false;
    const expectedArea = outerArea + innerArea;
    if (Math.abs(expectedArea - origAreaSum) > Math.max(1e-5, origAreaSum * 0.05)) return false;

    // Verificar que el bucle exterior no esté ya limpio (solo 2 puentes) ni sea más pequeño que el interior
    let cx = 0, cy = 0;
    for (let i = 0; i < inner2D.length; i++) { cx += inner2D[i].x; cy += inner2D[i].y; }
    cx /= inner2D.length; cy /= inner2D.length;

    // Ejes candidatos: paralelos a la arista más larga del bucle exterior (evita cortar hacia esquinas)
    let bestEdgeLenSq = -1;
    let axis0 = { x: 1, y: 0 };
    for (let i = 0; i < outer2D.length; i++) {
      const p = outer2D[i], q = outer2D[(i + 1) % outer2D.length];
      const dx = q.x - p.x, dy = q.y - p.y;
      const lSq = dx * dx + dy * dy;
      if (lSq > bestEdgeLenSq) {
        bestEdgeLenSq = lSq;
        const l = Math.sqrt(lSq) || 1;
        axis0 = { x: dx / l, y: dy / l };
      }
    }
    const axis1 = { x: -axis0.y, y: axis0.x };

    // Buscar cara vecina de cada arista exterior (para dividirla sin T-junctions)
    const edgeToOtherFace = new Map();
    for (let fi = 0; fi < faces.length; fi++) {
      if (allFacesA.has(fi) || droppedFaces.has(fi)) continue;
      const f = faces[fi];
      for (let i = 0; i < f.length; i++) {
        const u = f[i], v = f[(i + 1) % f.length];
        const k = edgeKey(u, v);
        let arr = edgeToOtherFace.get(k);
        if (!arr) { arr = []; edgeToOtherFace.set(k, arr); }
        arr.push(fi);
      }
    }

    const findBestPair = (dir) => {
      const pickExtreme = (sign) => {
        let bestIdx = 0, bestDot = -Infinity;
        for (let i = 0; i < inner2D.length; i++) {
          const dt = ((inner2D[i].x - cx) * dir.x + (inner2D[i].y - cy) * dir.y) * sign;
          if (dt > bestDot) { bestDot = dt; bestIdx = i; }
        }
        return bestIdx;
      };
      const castOuter = (pStart, sign) => {
        const rx = dir.x * sign, ry = dir.y * sign;
        let bestHit = null;
        for (let ei = 0; ei < outer2D.length; ei++) {
          const a = outer2D[ei], b = outer2D[(ei + 1) % outer2D.length];
          const ex = b.x - a.x, ey = b.y - a.y;
          const denom = rx * ey - ry * ex;
          if (Math.abs(denom) < 1e-9) continue;
          const qx = a.x - pStart.x, qy = a.y - pStart.y;
          const t = (qx * ey - qy * ex) / denom;
          const u = (qx * ry - qy * rx) / denom;
          // Exigir impacto interior lejos de las esquinas de la cara huésped
          if (t > 1e-5 && u >= 0.12 && u <= 0.88) {
            if (!bestHit || t < bestHit.t) {
              bestHit = { ei, t, u, pt: { x: pStart.x + rx * t, y: pStart.y + ry * t } };
            }
          }
        }
        return bestHit;
      };

      const i0 = pickExtreme(1);
      const i1 = pickExtreme(-1);
      if (i0 === i1) return null;
      const h0 = castOuter(inner2D[i0], 1);
      const h1 = castOuter(inner2D[i1], -1);
      if (!h0 || !h1 || h0.ei === h1.ei) return null;

      // Verificar que ambos segmentos puente no crucen ninguna arista interior ni exterior
      for (const [pi, h] of [[inner2D[i0], h0], [inner2D[i1], h1]]) {
        for (let k = 0; k < inner2D.length; k++) {
          if (segIntersectStrict2D(pi, h.pt, inner2D[k], inner2D[(k + 1) % inner2D.length])) return null;
        }
        for (let k = 0; k < outer2D.length; k++) {
          if (k === h.ei) continue;
          if (segIntersectStrict2D(pi, h.pt, outer2D[k], outer2D[(k + 1) % outer2D.length])) return null;
        }
      }

      // Verificar que ambas aristas exteriores tengan exactamente 1 cara vecina editable no protegida
      const e0a = outerLoop[h0.ei], e0b = outerLoop[(h0.ei + 1) % outerLoop.length];
      const e1a = outerLoop[h1.ei], e1b = outerLoop[(h1.ei + 1) % outerLoop.length];
      const n0 = edgeToOtherFace.get(edgeKey(e0a, e0b)) || [];
      const n1 = edgeToOtherFace.get(edgeKey(e1a, e1b)) || [];
      if (n0.length !== 1 || n1.length !== 1) return null;
      const nf0 = n0[0], nf1 = n1[0];
      if (protectedFaces.has(nf0) || protectedFaces.has(nf1)) return null;
      if (faceOrigins[nf0]?.isFillet || faceOrigins[nf1]?.isFillet) return null;

      return { i0, i1, h0, h1, e0a, e0b, e1a, e1b, nf0, nf1 };
    };

    const chosen = findBestPair(axis0) || findBestPair(axis1);
    if (!chosen) return false;

    const { i0, i1, h0, h1, e0a, e0b, e1a, e1b, nf0, nf1 } = chosen;

    // Insertar vértices intermedios en las 2 aristas exteriores y en sus caras vecinas (sin T-junctions)
    const splitEdge = (oa, ob, uFrac, nf) => {
      const pa = verts[oa], pb = verts[ob];
      const mv = {
        x: pa.x + (pb.x - pa.x) * uFrac,
        y: pa.y + (pb.y - pa.y) * uFrac,
        z: pa.z + (pb.z - pa.z) * uFrac,
      };
      const mIdx = verts.length;
      verts.push(mv);

      const uva = uvMap.get(oa) || [0, 0];
      const uvb = uvMap.get(ob) || [0, 0];
      const mUv = [uva[0] + (uvb[0] - uva[0]) * uFrac, uva[1] + (uvb[1] - uva[1]) * uFrac];
      uvMap.set(mIdx, mUv);

      // Insertar mIdx en la cara vecina nf (recorriendo arista opuesta ob -> oa)
      const fNbr = faces[nf];
      const uvNbr = editableMesh.faceUvs[nf];
      for (let k = 0; k < fNbr.length; k++) {
        if (fNbr[k] === ob && fNbr[(k + 1) % fNbr.length] === oa) {
          fNbr.splice(k + 1, 0, mIdx);
          if (uvNbr && uvNbr.length === fNbr.length - 1) {
            const na = uvNbr[k] || [0, 0];
            const nb = uvNbr[(k + 1) % uvNbr.length] || [0, 0];
            uvNbr.splice(k + 1, 0, [
              na[0] + (nb[0] - na[0]) * (1 - uFrac),
              na[1] + (nb[1] - na[1]) * (1 - uFrac),
            ]);
          }
          break;
        }
      }
      if (faceOrigins[nf]) faceOrigins[nf].wasTouched = true;
      return mIdx;
    };

    const m0 = splitEdge(e0a, e0b, h0.u, nf0);
    const m1 = splitEdge(e1a, e1b, h1.u, nf1);

    // Construir nuevo bucle exterior CCW con m0 y m1 insertados
    const nextOuter = [];
    for (let ei = 0; ei < outerLoop.length; ei++) {
      nextOuter.push(outerLoop[ei]);
      if (ei === h0.ei) nextOuter.push(m0);
      if (ei === h1.ei) nextOuter.push(m1);
    }
    const om0 = nextOuter.indexOf(m0);
    const om1 = nextOuter.indexOf(m1);
    if (om0 < 0 || om1 < 0) return false;

    const buildHalf = (oStart, oEnd, iStart, iEnd) => {
      const ring = [];
      let oi = oStart;
      while (true) {
        ring.push(nextOuter[oi]);
        if (oi === oEnd) break;
        oi = (oi + 1) % nextOuter.length;
      }
      let ii = iStart;
      while (true) {
        ring.push(innerLoop[ii]);
        if (ii === iEnd) break;
        ii = (ii + 1) % innerLoop.length;
      }
      return ring;
    };

    const face1 = buildHalf(om0, om1, i1, i0);
    const face2 = buildHalf(om1, om0, i0, i1);
    if (face1.length < 4 || face2.length < 4) return false;

    // Verificar áreas positivas y normales coplanares exactas
    const n1 = computeFaceUnitNormal(face1, verts);
    const n2 = computeFaceUnitNormal(face2, verts);
    if (!n1 || !n2 || dot3(n1, hostNormal) < 0.999 || dot3(n2, hostNormal) < 0.999) return false;
    const area12 = (faceAreaVec(face1, verts).len + faceAreaVec(face2, verts).len) * 0.5;
    if (Math.abs(area12 - origAreaSum) > Math.max(1e-5, origAreaSum * 0.05)) return false;

    // Reemplazar todas las caras abanico por las 2 caras limpias sin cortes a las esquinas
    for (const fi of allFacesA) droppedFaces.add(fi);
    faces.push(face1, face2);
    planarHostProtected.add(faces.length - 2);
    planarHostProtected.add(faces.length - 1);
    editableMesh.faceUvs.push(
      face1.map((vi) => (uvMap.get(vi) || [0, 0]).slice()),
      face2.map((vi) => (uvMap.get(vi) || [0, 0]).slice())
    );
    faceOrigins.push(
      { origFaceId: -1, shell: shellA, wasTouched: true },
      { origFaceId: -1, shell: shellA, wasTouched: true }
    );
    return true;
  };

  const dissolveCoplanarUnionPatches = () => {
    const initialFaceCount = faces.length;
    if (initialFaceCount < 2) return;

    // Tolerancia de coplanaridad proporcional a la escala del modelo
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let vi = 0; vi < verts.length; vi++) {
      const p = verts[vi];
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
      if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
    }
    const diag = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) || 1;
    const planeTol = Math.max(1e-5, diag * 1e-4);

    const eligible = new Uint8Array(initialFaceCount);
    const curNormals = new Array(initialFaceCount);
    const edgeToFaces = new Map();

    for (let fi = 0; fi < initialFaceCount; fi++) {
      if (droppedFaces.has(fi) || planarHostProtected.has(fi)) continue;
      if (faceOrigins[fi]?.isFillet) continue;
      const f = faces[fi];
      if (!f || f.length < 3) continue;
      const av = faceAreaVec(f, verts);
      if (av.len < 1e-12) continue;
      eligible[fi] = 1;
      curNormals[fi] = { x: av.x / av.len, y: av.y / av.len, z: av.z / av.len };
      for (let i = 0; i < f.length; i++) {
        const k = edgeKey(f[i], f[(i + 1) % f.length]);
        let arr = edgeToFaces.get(k);
        if (!arr) { arr = []; edgeToFaces.set(k, arr); }
        arr.push(fi);
      }
    }

    const visited = new Uint8Array(initialFaceCount);
    for (let seed = 0; seed < initialFaceCount; seed++) {
      if (visited[seed] || !eligible[seed]) continue;
      const refN = curNormals[seed];
      const refP = verts[faces[seed][0]];
      const refD = dot3(refN, refP);
      const seedShell = faceOrigins[seed]?.shell ?? -1;

      const patch = [seed];
      visited[seed] = 1;
      let hasTouched = Boolean(faceOrigins[seed]?.wasTouched);

      for (let qi = 0; qi < patch.length; qi++) {
        const curFi = patch[qi];
        const f = faces[curFi];
        for (let i = 0; i < f.length; i++) {
          const k = edgeKey(f[i], f[(i + 1) % f.length]);
          const adj = edgeToFaces.get(k);
          if (!adj || adj.length !== 2) continue;
          const nbFi = adj[0] === curFi ? adj[1] : adj[0];
          if (visited[nbFi] || !eligible[nbFi]) continue;
          const nbShell = faceOrigins[nbFi]?.shell ?? -1;
          if (seedShell >= 0 && nbShell >= 0 && nbShell !== seedShell) continue;
          const nbN = curNormals[nbFi];
          if (dot3(nbN, refN) < 0.9992) continue;
          const nf = faces[nbFi];
          let coplanar = true;
          for (let j = 0; j < nf.length; j++) {
            if (Math.abs(dot3(refN, verts[nf[j]]) - refD) > planeTol) {
              coplanar = false;
              break;
            }
          }
          if (!coplanar) continue;
          visited[nbFi] = 1;
          patch.push(nbFi);
          if (faceOrigins[nbFi]?.wasTouched) hasTouched = true;
        }
      }

      if (patch.length < 2 || !hasTouched) continue;

      // Extraer frontera dirigida cancelando pares interiores opuestos
      const halfEdges = new Map();
      const interiorEdgeKeys = new Set();
      let origAreaSum = 0;
      let valid = true;

      for (let pi = 0; pi < patch.length && valid; pi++) {
        const fi = patch[pi];
        const f = faces[fi];
        const fuv = editableMesh.faceUvs[fi] || [];
        origAreaSum += faceAreaVec(f, verts).len * 0.5;
        for (let i = 0; i < f.length; i++) {
          const u = f[i];
          const v = f[(i + 1) % f.length];
          if (u === v) { valid = false; break; }
          const fwdKey = `${u}->${v}`;
          const revKey = `${v}->${u}`;
          if (halfEdges.has(fwdKey)) { valid = false; break; }
          if (halfEdges.has(revKey)) {
            halfEdges.delete(revKey);
            interiorEdgeKeys.add(edgeKey(u, v));
          } else {
            const uv = fuv[i] ? fuv[i].slice() : [0, 0];
            halfEdges.set(fwdKey, [u, v, uv]);
          }
        }
      }
      if (!valid || interiorEdgeKeys.size === 0 || halfEdges.size < 3) continue;

      // Verificar exactamente 1 bucle exterior simple y cerrado (sin vértices repetidos)
      const outMap = new Map();
      const inDeg = new Map();
      for (const [u, v, uv] of halfEdges.values()) {
        if (outMap.has(u)) { valid = false; break; }
        outMap.set(u, [v, uv]);
        inDeg.set(v, (inDeg.get(v) || 0) + 1);
      }
      if (!valid || outMap.size < 3) continue;
      for (const u of outMap.keys()) {
        if (inDeg.get(u) !== 1) { valid = false; break; }
      }
      if (!valid) continue;

      const loop = [];
      const loopUvs = [];
      const seenV = new Set();
      const startU = outMap.keys().next().value;
      let cur = startU;
      while (!seenV.has(cur)) {
        seenV.add(cur);
        const nxt = outMap.get(cur);
        if (!nxt) { valid = false; break; }
        loop.push(cur);
        loopUvs.push(nxt[1]);
        cur = nxt[0];
      }
      if (!valid || cur !== startU || loop.length !== outMap.size || loop.length < 3) continue;

      // Verificar que la normal y el área del polígono unido coincidan exactamente
      const mergedAv = faceAreaVec(loop, verts);
      if (mergedAv.len < 1e-12) continue;
      const mergedN = { x: mergedAv.x / mergedAv.len, y: mergedAv.y / mergedAv.len, z: mergedAv.z / mergedAv.len };
      if (dot3(mergedN, refN) < 0.9995) continue;
      if (Math.abs(mergedAv.len * 0.5 - origAreaSum) > Math.max(1e-5, origAreaSum * 0.05)) continue;

      // Rotar el bucle para iniciar en la esquina convexa más limpia (evita normales invertidas si alguien usa solo los 3 primeros vértices)
      let bestStart = 0;
      let bestSin = -Infinity;
      const ln = loop.length;
      for (let i = 0; i < ln; i++) {
        const p0 = verts[loop[i]];
        const p1 = verts[loop[(i + 1) % ln]];
        const p2 = verts[loop[(i + 2) % ln]];
        const e1 = sub3(p1, p0);
        const e2 = sub3(p2, p1);
        const l1 = Math.hypot(e1.x, e1.y, e1.z);
        const l2 = Math.hypot(e2.x, e2.y, e2.z);
        if (l1 < 1e-10 || l2 < 1e-10) continue;
        const cr = cross3(e1, e2);
        const sVal = dot3(cr, refN) / (l1 * l2);
        if (sVal > bestSin) {
          bestSin = sVal;
          bestStart = i;
        }
      }
      if (bestSin <= 1e-4) continue;
      if (bestStart > 0) {
        const rotLoop = loop.slice(bestStart).concat(loop.slice(0, bestStart));
        const rotUvs = loopUvs.slice(bestStart).concat(loopUvs.slice(0, bestStart));
        loop.splice(0, ln, ...rotLoop);
        loopUvs.splice(0, ln, ...rotUvs);
      }

      for (let pi = 0; pi < patch.length; pi++) droppedFaces.add(patch[pi]);
      faces.push(loop);
      editableMesh.faceUvs.push(loopUvs);
      faceOrigins.push({ origFaceId: -1, shell: seedShell, wasTouched: true });
      if (editableMesh.creases && editableMesh.creases.size > 0) {
        for (const ek of interiorEdgeKeys) editableMesh.creases.delete(ek);
      }
    }
  };

  const planarCleanups = [];
  const planarHostProtected = new Set();

  for (let pi = 0; pi < planned.length; pi++) {
    const plan = planned[pi];
    const {
      K, shellA, isPlanarHostCase, orientedVerts, orientedFA, orientedFB,
      vertFacesA, vertFacesB, allFacesA, allFacesB, sideARes, sideBRes, d, dPerA, dPerB,
    } = plan;

    const uvAtA = new Array(K);
    const uvAtB = new Array(K);
    const pA = new Array(K);
    const pB = new Array(K);
    const bezW = new Float64Array(K);
    for (let i = 0; i < K; i++) {
      const vi = orientedVerts[i];
      const baseP = verts[vi];
      uvAtA[i] = getCornerUv(faces[orientedFA[i]], editableMesh.faceUvs[orientedFA[i]], vi);
      uvAtB[i] = getCornerUv(faces[orientedFB[i]], editableMesh.faceUvs[orientedFB[i]], vi);
      pA[i] = evalSidePoint(
        baseP, sideARes.miters[i], dPerA[i], vi, vertFacesA[i], faces, verts, fNormals,
        sideARes.isPlanar, sideARes.isCreaseVert[i], sideARes.slidePlaneNormals[i]
      );
      pB[i] = evalSidePoint(
        baseP, sideBRes.miters[i], dPerB[i], vi, vertFacesB[i], faces, verts, fNormals,
        sideBRes.isPlanar, sideBRes.isCreaseVert[i], sideBRes.slidePlaneNormals[i]
      );
      const uA = norm3(sub3(pA[i], baseP));
      const uB = norm3(sub3(pB[i], baseP));
      const dt = uA && uB ? Math.max(-0.92, Math.min(0.92, dot3(uA, uB))) : 0;
      bezW[i] = Math.sqrt(Math.max(0.08, (1 + dt) * 0.5));
    }

    // Crear N+1 anillos concéntricos suaves con arco circular racional (Bézier cuadrático exacto)
    const rings = Array.from({ length: segs + 1 }, () => new Array(K));
    const ringUvs = Array.from({ length: segs + 1 }, () => new Array(K));
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const phi = t * (Math.PI * 0.5);
      const wA = 1 - Math.sin(phi);
      const wB = 1 - Math.cos(phi);
      const omt = 1 - t;
      const b0 = omt * omt;
      const b2 = t * t;
      for (let i = 0; i < K; i++) {
        const baseP = verts[orientedVerts[i]];
        let px, py, pz;
        if (k === 0) {
          px = pA[i].x; py = pA[i].y; pz = pA[i].z;
        } else if (k === segs) {
          px = pB[i].x; py = pB[i].y; pz = pB[i].z;
        } else if (isPlanarHostCase) {
          px = baseP.x + sideARes.miters[i].x * (d * wA) + sideBRes.miters[i].x * (d * wB);
          py = baseP.y + sideARes.miters[i].y * (d * wA) + sideBRes.miters[i].y * (d * wB);
          pz = baseP.z + sideARes.miters[i].z * (d * wA) + sideBRes.miters[i].z * (d * wB);
        } else {
          const b1 = 2 * bezW[i] * omt * t;
          const denom = b0 + b1 + b2;
          px = (b0 * pA[i].x + b1 * baseP.x + b2 * pB[i].x) / denom;
          py = (b0 * pA[i].y + b1 * baseP.y + b2 * pB[i].y) / denom;
          pz = (b0 * pA[i].z + b1 * baseP.z + b2 * pB[i].z) / denom;
        }
        const viNew = verts.length;
        verts.push({ x: px, y: py, z: pz });
        rings[k][i] = viNew;
        ringUvs[k][i] = [
          uvAtA[i][0] * omt + uvAtB[i][0] * t,
          uvAtA[i][1] * omt + uvAtB[i][1] * t,
        ];
      }
    }

    const mapA = new Map();
    const mapB = new Map();
    for (let i = 0; i < K; i++) {
      mapA.set(orientedVerts[i], rings[0][i]);
      mapB.set(orientedVerts[i], rings[segs][i]);
    }

    for (const fi of allFacesA) {
      const f = faces[fi];
      for (let m = 0; m < f.length; m++) {
        const nv = mapA.get(f[m]);
        if (nv !== undefined) f[m] = nv;
      }
      if (faceOrigins[fi]) faceOrigins[fi].wasTouched = true;
    }
    for (const fi of allFacesB) {
      const f = faces[fi];
      for (let m = 0; m < f.length; m++) {
        const nv = mapB.get(f[m]);
        if (nv !== undefined) f[m] = nv;
      }
      if (faceOrigins[fi]) faceOrigins[fi].wasTouched = true;
    }

    // Emitir las tiras de quads concéntricos 360° (winding exacto)
    for (let k = 0; k < segs; k++) {
      for (let i = 0; i < K; i++) {
        const j = (i + 1) % K;
        faces.push([rings[k][j], rings[k][i], rings[k + 1][i], rings[k + 1][j]]);
        editableMesh.faceUvs.push([
          ringUvs[k][j].slice(),
          ringUvs[k][i].slice(),
          ringUvs[k + 1][i].slice(),
          ringUvs[k + 1][j].slice(),
        ]);
        faceOrigins.push({ origFaceId: -1, shell: shellA, wasTouched: true, isFillet: true });
        refinedFaces++;
      }
    }

    if (isPlanarHostCase) {
      for (const fi of allFacesA) planarHostProtected.add(fi);
      if (K >= 6 && sideARes.vertNormals[0]) {
        planarCleanups.push({ allFacesA, innerRingSet: new Set(rings[0]), hostNormal: sideARes.vertNormals[0], shellA });
      }
    }

    if (editableMesh.creases && editableMesh.creases.size > 0) {
      for (let i = 0; i < K; i++) {
        const a = orientedVerts[i];
        const b = orientedVerts[(i + 1) % K];
        editableMesh.creases.delete(edgeKey(a, b));
      }
    }
  }

  for (let i = 0; i < planarCleanups.length; i++) {
    const c = planarCleanups[i];
    tryCleanPlanarHostAnnulus(c.allFacesA, c.innerRingSet, c.hostNormal, c.shellA);
  }

  dissolveCoplanarUnionPatches();

  // Compactar caras eliminadas por la limpieza de corona plana y fusión coplanar
  if (droppedFaces.size > 0) {
    const nextFaces = [];
    const nextUvs = [];
    const nextOrigins = [];
    for (let fi = 0; fi < faces.length; fi++) {
      if (droppedFaces.has(fi)) continue;
      nextFaces.push(faces[fi]);
      nextUvs.push(editableMesh.faceUvs[fi]);
      nextOrigins.push(faceOrigins[fi]);
    }
    editableMesh.faces = nextFaces;
    editableMesh.faceUvs = nextUvs;
    faceOrigins.splice(0, faceOrigins.length, ...nextOrigins);
  }

  // Compactar vértices huérfanos del bucle original
  if (editableMesh.verts.length > 0) {
    const usedV = new Uint8Array(editableMesh.verts.length);
    for (let fi = 0; fi < editableMesh.faces.length; fi++) {
      const f = editableMesh.faces[fi];
      for (let k = 0; k < f.length; k++) usedV[f[k]] = 1;
    }
    const remap = new Int32Array(editableMesh.verts.length).fill(-1);
    const nextVerts = [];
    for (let vi = 0; vi < editableMesh.verts.length; vi++) {
      if (usedV[vi]) {
        remap[vi] = nextVerts.length;
        nextVerts.push(editableMesh.verts[vi]);
      }
    }
    if (nextVerts.length !== editableMesh.verts.length) {
      editableMesh.verts = nextVerts;
      for (let fi = 0; fi < editableMesh.faces.length; fi++) {
        const f = editableMesh.faces[fi];
        for (let k = 0; k < f.length; k++) f[k] = remap[f[k]];
      }
      if (editableMesh.creases && editableMesh.creases.size > 0) {
        const nextCreases = new Map();
        for (const [ck, val] of editableMesh.creases.entries()) {
          const sep = ck.indexOf('_');
          if (sep < 0) continue;
          const na = remap[Number(ck.slice(0, sep))];
          const nb = remap[Number(ck.slice(sep + 1))];
          if (na >= 0 && nb >= 0 && na !== nb) nextCreases.set(edgeKey(na, nb), val);
        }
        editableMesh.creases = nextCreases;
      }
    }
  }

  editableMesh.invalidateTopology();
  return { applied: true, handledEdges, refinedFaces };
}
