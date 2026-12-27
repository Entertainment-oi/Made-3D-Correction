import { edgeKey } from "../EditableMesh.js";
import { computePolygonBasis3D } from "./polySplit.js";

export function computeFaceUnitNormal(face, verts) {
  const n = face.length;
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < n; i++) {
    const p = verts[face[i]];
    const q = verts[face[(i + 1) % n]];
    nx += (p.y - q.y) * (p.z + q.z);
    ny += (p.z - q.z) * (p.x + q.x);
    nz += (p.x - q.x) * (p.y + q.y);
  }
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-12) return null;
  return { x: nx / len, y: ny / len, z: nz / len };
}

function analyzeMergedRing2D(ring, verts, planeTol) {
  const n = ring.length;
  if (n < 3) return null;
  const pts = new Array(n);
  for (let i = 0; i < n; i++) pts[i] = verts[ring[i]];
  const basis = computePolygonBasis3D(pts);
  if (!basis || basis.area2 <= 1e-12) return null;
  if (basis.maxPlaneDist > planeTol) return null;

  const { pts2D } = basis;
  let trueCorners = 0;
  for (let i = 0; i < n; i++) {
    const prev = pts2D[(i - 1 + n) % n];
    const curr = pts2D[i];
    const next = pts2D[(i + 1) % n];
    const e1x = curr.x - prev.x, e1y = curr.y - prev.y;
    const e2x = next.x - curr.x, e2y = next.y - curr.y;
    const l1 = Math.hypot(e1x, e1y);
    const l2 = Math.hypot(e2x, e2y);
    if (l1 < 1e-8 || l2 < 1e-8) return null;
    const inv = 1 / (l1 * l2);
    const sinTurn = (e1x * e2y - e1y * e2x) * inv;
    const cosTurn = (e1x * e2x + e1y * e2y) * inv;
    if (sinTurn < -0.008) return null; // Esquina cóncava / reflex no permitida
    if (Math.abs(sinTurn) > 0.015 || cosTurn < 0.999) trueCorners++;
  }
  let maxDiamSq = 0;
  for (let i = 0; i < n; i++) {
    const a = pts2D[i];
    for (let j = i + 1; j < n; j++) {
      const b = pts2D[j];
      const dSq = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
      if (dSq > maxDiamSq) maxDiamSq = dSq;
    }
  }
  const shapeRatio = maxDiamSq > 1e-14 ? basis.area2 / maxDiamSq : 0;
  return { trueCorners, basis, shapeRatio };
}

function tryBuildMergedFace(fA, uvA, fB, uvB, u, v, verts, planeTol) {
  const nA = fA.length, nB = fB.length;
  let ia = -1, p = -1, q = -1;
  for (let i = 0; i < nA; i++) {
    const a = fA[i], b = fA[(i + 1) % nA];
    if ((a === u && b === v) || (a === v && b === u)) {
      ia = i; p = a; q = b;
      break;
    }
  }
  if (ia < 0) return null;

  let ib = -1;
  for (let i = 0; i < nB; i++) {
    if (fB[i] === q && fB[(i + 1) % nB] === p) {
      ib = i;
      break;
    }
  }
  if (ib < 0) return null;

  const ring = [];
  const uvs = [];
  for (let k = 1; k <= nA; k++) {
    const idx = (ia + k) % nA;
    ring.push(fA[idx]);
    uvs.push((uvA[idx] || [0, 0]).slice());
  }
  for (let k = 2; k < nB; k++) {
    const idx = (ib + k) % nB;
    ring.push(fB[idx]);
    uvs.push((uvB[idx] || [0, 0]).slice());
  }

  if (ring.length < 3) return null;
  if (new Set(ring).size !== ring.length) return null;

  const info = analyzeMergedRing2D(ring, verts, planeTol);
  if (!info) return null;
  return { ring, uvs, trueCorners: info.trueCorners, shapeRatio: info.shapeRatio };
}

function mergeCoplanarFacesPass(
  editableMesh,
  faceOrigins,
  planeTol,
  allowCrossFace,
  normalDotMin = 0.9997,
  maxCrossCorners = 4,
  allowUntouched = false
) {
  const verts = editableMesh.verts;
  let totalMerged = 0;

  for (let iter = 0; iter < 64; iter++) {
    const F = editableMesh.faces.length;
    if (F < 2) break;
    const topo = editableMesh.getTopology();
    const normals = new Array(F);
    for (let fi = 0; fi < F; fi++) {
      normals[fi] = computeFaceUnitNormal(editableMesh.faces[fi], verts);
    }

    // Buscar el mejor par candidato (priorizando mismo origFaceId -> quads <= 4 esquinas -> eliminar triángulos aguja -> aristas más largas)
    const candidates = [];
    for (let ei = 0; ei < topo.edges.length; ei++) {
      const e = topo.edges[ei];
      if (!e || e.faces.length !== 2) continue;
      const fa = e.faces[0], fb = e.faces[1];
      if (fa === fb) continue;
      const normA = normals[fa], normB = normals[fb];
      if (!normA || !normB) continue;
      if (normA.x * normB.x + normA.y * normB.y + normA.z * normB.z < normalDotMin) continue;

      const origA = faceOrigins ? faceOrigins[fa] : null;
      const origB = faceOrigins ? faceOrigins[fb] : null;
      const sameOrig = Boolean(origA && origB && origA.origFaceId >= 0 && origA.origFaceId === origB.origFaceId);
      if (!sameOrig) {
        if (!allowCrossFace) continue;
        if (!allowUntouched && origA && origB && !origA.wasTouched && !origB.wasTouched) continue;
      }

      const merged = tryBuildMergedFace(
        editableMesh.faces[fa],
        editableMesh.faceUvs[fa] || [],
        editableMesh.faces[fb],
        editableMesh.faceUvs[fb] || [],
        e.a,
        e.b,
        verts,
        planeTol
      );
      if (!merged) continue;
      if (!sameOrig && merged.trueCorners > maxCrossCorners) continue;
      if (!sameOrig && merged.trueCorners <= 3 && merged.ring.length >= 4 && merged.shapeRatio < 0.08) continue;
      if (allowUntouched && !sameOrig && merged.shapeRatio < 0.03) continue;

      const pa = verts[e.a], pb = verts[e.b];
      const edgeLenSq = (pb.x - pa.x) ** 2 + (pb.y - pa.y) ** 2 + (pb.z - pa.z) ** 2;
      const triBonus =
        (editableMesh.faces[fa].length === 3 ? 250 : 0) +
        (editableMesh.faces[fb].length === 3 ? 250 : 0);
      const priority =
        (sameOrig ? 1e6 : 0) +
        (merged.trueCorners <= 4 ? 1e4 : 0) +
        triBonus -
        merged.trueCorners * 100 +
        Math.min(100, edgeLenSq);

      candidates.push({ fa, fb, merged, origA, origB, priority });
    }

    if (!candidates.length) break;
    candidates.sort((x, y) => y.priority - x.priority);

    const usedFace = new Uint8Array(F);
    const replaceWith = new Map();
    const dropFace = new Uint8Array(F);
    let mergedThisPass = 0;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (usedFace[c.fa] || usedFace[c.fb]) continue;
      usedFace[c.fa] = 1;
      usedFace[c.fb] = 1;
      dropFace[c.fb] = 1;
      replaceWith.set(c.fa, c);
      mergedThisPass++;
    }

    if (!mergedThisPass) break;
    totalMerged += mergedThisPass;

    const nextFaces = [];
    const nextUvs = [];
    const nextOrigins = faceOrigins ? [] : null;
    for (let fi = 0; fi < F; fi++) {
      if (dropFace[fi]) continue;
      const rep = replaceWith.get(fi);
      if (rep) {
        nextFaces.push(rep.merged.ring);
        nextUvs.push(rep.merged.uvs);
        if (nextOrigins) {
          nextOrigins.push({
            origFaceId: rep.origA && rep.origB && rep.origA.origFaceId === rep.origB.origFaceId
              ? rep.origA.origFaceId
              : -1,
            shell: rep.origA ? rep.origA.shell : -1,
            wasTouched: true,
          });
        }
      } else {
        nextFaces.push(editableMesh.faces[fi]);
        nextUvs.push(editableMesh.faceUvs[fi] || editableMesh.faces[fi].map(() => [0, 0]));
        if (nextOrigins) nextOrigins.push(faceOrigins[fi]);
      }
    }
    editableMesh.faces = nextFaces;
    editableMesh.faceUvs = nextUvs;
    if (faceOrigins && nextOrigins) {
      faceOrigins.splice(0, faceOrigins.length, ...nextOrigins);
    }
    editableMesh.invalidateTopology();
  }

  return totalMerged;
}

function dissolveFlatInteriorVertices(editableMesh, faceOrigins, planeTol, normalDotMin = 0.9997) {
  let dissolved = 0;
  const verts = editableMesh.verts;

  for (let pass = 0; pass < 8; pass++) {
    let changedPass = false;
    const topo = editableMesh.getTopology();
    const F = editableMesh.faces.length;
    const normals = new Array(F);
    for (let fi = 0; fi < F; fi++) {
      normals[fi] = computeFaceUnitNormal(editableMesh.faces[fi], verts);
    }

    const removedFaces = new Uint8Array(F);
    const addedFaces = [];
    const addedUvs = [];
    const addedOrigins = [];

    for (let vi = 0; vi < verts.length; vi++) {
      const incEdges = topo.vertEdges[vi];
      const incFaces = topo.vertFaces[vi];
      if (!incEdges || !incFaces || incFaces.length < 3 || incFaces.length !== incEdges.length) continue;

      let skip = false;
      let anyTouched = !faceOrigins;
      for (let i = 0; i < incEdges.length; i++) {
        const e = topo.edges[incEdges[i]];
        if (!e || e.faces.length !== 2) { skip = true; break; }
      }
      if (skip) continue;

      for (let i = 0; i < incFaces.length; i++) {
        const fi = incFaces[i];
        if (removedFaces[fi] || !normals[fi]) { skip = true; break; }
        if (faceOrigins && faceOrigins[fi]?.wasTouched) anyTouched = true;
      }
      if (skip || !anyTouched) continue;

      const refN = normals[incFaces[0]];
      const pV = verts[vi];
      let coplanar = true;
      for (let i = 0; i < incFaces.length; i++) {
        const fi = incFaces[i];
        const ni = normals[fi];
        if (ni.x * refN.x + ni.y * refN.y + ni.z * refN.z < normalDotMin) {
          coplanar = false;
          break;
        }
        const f = editableMesh.faces[fi];
        for (let k = 0; k < f.length; k++) {
          const p = verts[f[k]];
          const d = Math.abs((p.x - pV.x) * refN.x + (p.y - pV.y) * refN.y + (p.z - pV.z) * refN.z);
          if (d > planeTol) { coplanar = false; break; }
        }
        if (!coplanar) break;
      }
      if (!coplanar) continue;

      // Construir anillo exterior ordenado alrededor de vi
      const byStart = new Map();
      let validRing = true;
      for (let i = 0; i < incFaces.length; i++) {
        const fi = incFaces[i];
        const f = editableMesh.faces[fi];
        const fUv = editableMesh.faceUvs[fi] || f.map(() => [0, 0]);
        const pos = f.indexOf(vi);
        if (pos < 0) { validRing = false; break; }
        const n = f.length;
        const startV = f[(pos + 1) % n];
        const endV = f[(pos - 1 + n) % n];
        if (byStart.has(startV)) { validRing = false; break; }
        const chain = [];
        const chainUv = [];
        for (let step = 1; step < n - 1; step++) {
          const idx = (pos + step) % n;
          chain.push(f[idx]);
          chainUv.push((fUv[idx] || [0, 0]).slice());
        }
        byStart.set(startV, { startV, endV, chain, chainUv, origId: faceOrigins ? faceOrigins[fi]?.origFaceId : -1 });
      }
      if (!validRing || byStart.size !== incFaces.length) continue;

      const firstEntry = byStart.values().next().value;
      const loop = [];
      const loopUv = [];
      let cur = firstEntry;
      let visited = 0;
      const origSet = new Set();
      while (cur && visited < incFaces.length) {
        visited++;
        origSet.add(cur.origId);
        for (let k = 0; k < cur.chain.length; k++) {
          loop.push(cur.chain[k]);
          loopUv.push(cur.chainUv[k]);
        }
        cur = byStart.get(cur.endV);
      }
      if (visited !== incFaces.length || !cur || cur.startV !== firstEntry.startV) continue;
      if (loop.length < 3 || new Set(loop).size !== loop.length) continue;

      const ringInfo = analyzeMergedRing2D(loop, verts, planeTol);
      const sameOrigAll = origSet.size === 1 && !origSet.has(-1);
      if (ringInfo && (sameOrigAll || ringInfo.trueCorners <= 6)) {
        for (let i = 0; i < incFaces.length; i++) removedFaces[incFaces[i]] = 1;
        addedFaces.push(loop);
        addedUvs.push(loopUv);
        addedOrigins.push({
          origFaceId: sameOrigAll ? firstEntry.origId : -1,
          shell: faceOrigins ? faceOrigins[incFaces[0]]?.shell ?? -1 : -1,
          wasTouched: true,
        });
        dissolved++;
        changedPass = true;
      }
    }

    if (!changedPass) break;

    const nextFaces = [];
    const nextUvs = [];
    const nextOrigins = faceOrigins ? [] : null;
    for (let fi = 0; fi < F; fi++) {
      if (removedFaces[fi]) continue;
      nextFaces.push(editableMesh.faces[fi]);
      nextUvs.push(editableMesh.faceUvs[fi] || editableMesh.faces[fi].map(() => [0, 0]));
      if (nextOrigins) nextOrigins.push(faceOrigins[fi]);
    }
    for (let i = 0; i < addedFaces.length; i++) {
      nextFaces.push(addedFaces[i]);
      nextUvs.push(addedUvs[i]);
      if (nextOrigins) nextOrigins.push(addedOrigins[i]);
    }
    editableMesh.faces = nextFaces;
    editableMesh.faceUvs = nextUvs;
    if (faceOrigins && nextOrigins) {
      faceOrigins.splice(0, faceOrigins.length, ...nextOrigins);
    }
    editableMesh.invalidateTopology();
  }

  return dissolved;
}

function dissolveCollinearVertices(editableMesh, faceOrigins, edgeTol, collinearDotMax = -0.9999) {
  let dissolved = 0;
  const verts = editableMesh.verts;

  for (let pass = 0; pass < 12; pass++) {
    let changedPass = false;
    const topo = editableMesh.getTopology();
    const activeEdges = new Set();

    for (let vi = 0; vi < verts.length; vi++) {
      const incEdges = topo.vertEdges[vi];
      const incFaces = topo.vertFaces[vi];
      if (!incEdges || !incFaces || incEdges.length !== 2 || incFaces.length !== 2) continue;
      if (incFaces[0] === incFaces[1]) continue;

      const e0 = topo.edges[incEdges[0]];
      const e1 = topo.edges[incEdges[1]];
      if (!e0 || !e1 || e0.faces.length !== 2 || e1.faces.length !== 2) continue;

      const a = e0.a === vi ? e0.b : e0.a;
      const b = e1.a === vi ? e1.b : e1.a;
      if (a === b) continue;

      const f0 = editableMesh.faces[incFaces[0]];
      const f1 = editableMesh.faces[incFaces[1]];
      if (!f0 || !f1 || f0.length < 4 || f1.length < 4) continue;

      const abKey = edgeKey(a, b);
      if (topo.edgeMap.has(abKey) || activeEdges.has(abKey)) continue;

      if (faceOrigins && !faceOrigins[incFaces[0]]?.wasTouched && !faceOrigins[incFaces[1]]?.wasTouched) continue;

      const pv = verts[vi], pa = verts[a], pb = verts[b];
      const dax = pa.x - pv.x, day = pa.y - pv.y, daz = pa.z - pv.z;
      const dbx = pb.x - pv.x, dby = pb.y - pv.y, dbz = pb.z - pv.z;
      const la = Math.hypot(dax, day, daz);
      const lb = Math.hypot(dbx, dby, dbz);
      if (la < 1e-8 || lb < 1e-8) continue;
      const dot = (dax * dbx + day * dby + daz * dbz) / (la * lb);
      if (dot > collinearDotMax) continue;

      // Comprobar distancia perpendicular de pv al segmento ab
      const abx = pb.x - pa.x, aby = pb.y - pa.y, abz = pb.z - pa.z;
      const abSq = abx * abx + aby * aby + abz * abz;
      if (abSq < 1e-14) continue;
      const t = ((pv.x - pa.x) * abx + (pv.y - pa.y) * aby + (pv.z - pa.z) * abz) / abSq;
      if (t <= 0 || t >= 1) continue;
      const px = pa.x + abx * t, py = pa.y + aby * t, pz = pa.z + abz * t;
      if (Math.hypot(pv.x - px, pv.y - py, pv.z - pz) > edgeTol * 0.5) continue;

      const pos0 = f0.indexOf(vi);
      const pos1 = f1.indexOf(vi);
      if (pos0 < 0 || pos1 < 0) continue;
      const prev0 = f0[(pos0 - 1 + f0.length) % f0.length];
      const next0 = f0[(pos0 + 1) % f0.length];
      const prev1 = f1[(pos1 - 1 + f1.length) % f1.length];
      const next1 = f1[(pos1 + 1) % f1.length];
      if (!((prev0 === a && next0 === b) || (prev0 === b && next0 === a))) continue;
      if (!((prev1 === a && next1 === b) || (prev1 === b && next1 === a))) continue;

      f0.splice(pos0, 1);
      if (editableMesh.faceUvs[incFaces[0]]) editableMesh.faceUvs[incFaces[0]].splice(pos0, 1);
      f1.splice(pos1, 1);
      if (editableMesh.faceUvs[incFaces[1]]) editableMesh.faceUvs[incFaces[1]].splice(pos1, 1);
      if (faceOrigins) {
        faceOrigins[incFaces[0]].wasTouched = true;
        faceOrigins[incFaces[1]].wasTouched = true;
      }
      activeEdges.add(abKey);
      dissolved++;
      changedPass = true;
      break; // re-indexar topología de forma segura tras modificar caras
    }

    if (!changedPass) break;
    editableMesh.invalidateTopology();
  }

  return dissolved;
}

export function simplifyUnionTopology(editableMesh, faceOrigins = null, {
  planeTol = 1e-4,
  edgeTol = 1e-3,
  solidity = 0.8,
  strictFlatOnly = false,
  allowUntouched = false,
} = {}) {
  if (!editableMesh || editableMesh.faces.length < 2) return { mergedFaces: 0, dissolvedVerts: 0 };

  const rawSolidity = Number(solidity);
  const s = Number.isFinite(rawSolidity) ? Math.max(0, Math.min(1, rawSolidity)) : 0.8;
  if (s <= 0) {
    return { mergedFaces: 0, dissolvedVerts: 0 };
  }

  const allowCrossFace = strictFlatOnly ? true : s >= 0.45;
  const allowCollinearDissolve = strictFlatOnly ? true : s >= 0.45;
  const normalDotMin = strictFlatOnly
    ? 0.99985
    : (s >= 0.85
      ? 0.9996 - ((s - 0.85) / 0.15) * 0.0026
      : 0.9999 - s * 0.0003);
  const effPlaneTol = strictFlatOnly
    ? planeTol
    : planeTol * (s >= 0.85 ? 1 + ((s - 0.85) / 0.15) * 1.5 : 0.5 + s * 0.625);
  const effEdgeTol = strictFlatOnly
    ? edgeTol
    : edgeTol * (s >= 0.85 ? 1 + ((s - 0.85) / 0.15) * 0.75 : 0.6 + s * 0.5);
  const maxCrossCorners = strictFlatOnly ? 4 : (s >= 0.95 ? 6 : 4);
  const collinearDotMax = strictFlatOnly ? -0.9999 : -(0.99995 - s * 0.00025);

  let mergedFaces = 0;
  let dissolvedVerts = 0;

  for (let outer = 0; outer < 4; outer++) {
    let changed = false;
    // 1. Restaurar sub-triángulos de una misma cara original (sin diagonales internas innecesarias)
    const m1 = mergeCoplanarFacesPass(editableMesh, faceOrigins, effPlaneTol, false, normalDotMin, maxCrossCorners, allowUntouched);
    if (m1 > 0) { mergedFaces += m1; changed = true; }

    // 2. Eliminar vértices interiores coplanares atrapados entre sub-parches
    const d1 = dissolveFlatInteriorVertices(editableMesh, faceOrigins, effPlaneTol, normalDotMin);
    if (d1 > 0) { dissolvedVerts += d1; changed = true; }

    // 3. Fusionar caras coplanares alineadas entre parches vecinos formando rectángulos/quads limpios
    if (allowCrossFace) {
      const m2 = mergeCoplanarFacesPass(editableMesh, faceOrigins, effPlaneTol, true, normalDotMin, maxCrossCorners, allowUntouched);
      if (m2 > 0) { mergedFaces += m2; changed = true; }
    }

    // 4. Eliminar vértices de costura colineales de grado 2 sobre aristas rectas
    if (allowCollinearDissolve) {
      const d2 = dissolveCollinearVertices(editableMesh, faceOrigins, effEdgeTol, collinearDotMax);
      if (d2 > 0) { dissolvedVerts += d2; changed = true; }
    }

    if (!changed) break;
  }

  return { mergedFaces, dissolvedVerts };
}

// ============================================================================
// Saneamiento No-Manifold, Colapso de Astillas y Suavizado de Pegue (Fillet)
// ============================================================================

function computeFaceAreaSq3D(face, verts) {
  if (!face || face.length < 3) return 0;
  const p0 = verts[face[0]];
  let nx = 0, ny = 0, nz = 0;
  for (let i = 1; i + 1 < face.length; i++) {
    const p1 = verts[face[i]];
    const p2 = verts[face[i + 1]];
    const ax = p1.x - p0.x, ay = p1.y - p0.y, az = p1.z - p0.z;
    const bx = p2.x - p0.x, by = p2.y - p0.y, bz = p2.z - p0.z;
    nx += ay * bz - az * by;
    ny += az * bx - ax * bz;
    nz += ax * by - ay * bx;
  }
  return 0.25 * (nx * nx + ny * ny + nz * nz);
}

export function pruneNonManifoldFlaps(editableMesh, faceOrigins = null, { sealPinholes = false } = {}) {
  if (!editableMesh || editableMesh.faces.length < 2) {
    return { removed: 0, sealed: 0 };
  }

  let removedTotal = 0;
  let sealedTotal = 0;
  const verts = editableMesh.verts;

  // 1. Eliminar caras exactamente duplicadas o con el mismo conjunto de vértices en sentido opuesto
  {
    const F = editableMesh.faces.length;
    const removed = new Uint8Array(F);
    const sigGroups = new Map();
    const normals = new Array(F);
    for (let fi = 0; fi < F; fi++) {
      const f = editableMesh.faces[fi];
      normals[fi] = computeFaceUnitNormal(f, verts);
      const sig = f.slice().sort((a, b) => a - b).join(',');
      let list = sigGroups.get(sig);
      if (!list) { list = []; sigGroups.set(sig, list); }
      list.push(fi);
    }
    let dropped = 0;
    for (const list of sigGroups.values()) {
      if (list.length < 2) continue;
      for (let i = 0; i < list.length; i++) {
        const fa = list[i];
        if (removed[fa] || !normals[fa]) continue;
        for (let j = i + 1; j < list.length; j++) {
          const fb = list[j];
          if (removed[fb] || !normals[fb]) continue;
          const dot = normals[fa].x * normals[fb].x + normals[fa].y * normals[fb].y + normals[fa].z * normals[fb].z;
          if (dot < -0.5) {
            removed[fa] = 1;
            removed[fb] = 1;
            dropped += 2;
            break;
          } else if (dot > 0.8) {
            removed[fb] = 1;
            dropped += 1;
          }
        }
      }
    }
    if (dropped > 0) {
      const nextFaces = [];
      const nextUvs = [];
      const nextOrigins = faceOrigins ? [] : null;
      for (let fi = 0; fi < F; fi++) {
        if (removed[fi]) continue;
        nextFaces.push(editableMesh.faces[fi]);
        nextUvs.push(editableMesh.faceUvs[fi] || editableMesh.faces[fi].map(() => [0, 0]));
        if (nextOrigins) nextOrigins.push(faceOrigins[fi]);
      }
      editableMesh.faces = nextFaces;
      editableMesh.faceUvs = nextUvs;
      if (faceOrigins && nextOrigins) faceOrigins.splice(0, faceOrigins.length, ...nextOrigins);
      editableMesh.invalidateTopology();
      removedTotal += dropped;
    }
  }

  // 2. Poda voraz basada en reducción de defecto de arista:
  // Elimina pestañas colgantes y triángulos puente en aristas con >= 3 caras sin abrir mallas válidas.
  const edgeDefect = (c) => (c <= 0 || c === 2 ? 0 : c === 1 ? 1 : (c - 2) * 1.5);

  for (let pass = 0; pass < 16; pass++) {
    const F = editableMesh.faces.length;
    if (F < 3) break;
    const topo = editableMesh.getTopology();
    let hasNonManifold = false;
    for (let ei = 0; ei < topo.edges.length; ei++) {
      if (topo.edges[ei].faces.length >= 3) {
        hasNonManifold = true;
        break;
      }
    }
    if (!hasNonManifold) break;

    const edgeCounts = new Int32Array(topo.edges.length);
    for (let ei = 0; ei < topo.edges.length; ei++) {
      edgeCounts[ei] = topo.edges[ei].faces.length;
    }

    const candidates = [];
    const candidateSeen = new Uint8Array(F);
    for (let ei = 0; ei < topo.edges.length; ei++) {
      const e = topo.edges[ei];
      if (e.faces.length < 3) continue;
      for (let k = 0; k < e.faces.length; k++) {
        const fi = e.faces[k];
        if (candidateSeen[fi]) continue;
        candidateSeen[fi] = 1;
        const fe = topo.faceEdges[fi] || [];
        const uniqueEdges = [];
        const edgeSeen = new Set();
        let gain = 0;
        for (let m = 0; m < fe.length; m++) {
          const eIdx = fe[m];
          if (edgeSeen.has(eIdx)) continue;
          edgeSeen.add(eIdx);
          uniqueEdges.push(eIdx);
          const c = edgeCounts[eIdx];
          gain += edgeDefect(c) - edgeDefect(c - 1);
        }
        if (gain > 0.05) {
          candidates.push({
            fi,
            uniqueEdges,
            gain,
            wasTouched: faceOrigins?.[fi]?.wasTouched ? 1 : 0,
            areaSq: computeFaceAreaSq3D(editableMesh.faces[fi], verts),
          });
        }
      }
    }

    if (!candidates.length) break;
    candidates.sort((a, b) => {
      const dg = Math.round(b.gain * 100) - Math.round(a.gain * 100);
      if (dg !== 0) return dg;
      if (b.wasTouched !== a.wasTouched) return b.wasTouched - a.wasTouched;
      return a.areaSq - b.areaSq;
    });

    const removed = new Uint8Array(F);
    let removedHere = 0;
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      let touchesNM = false;
      let curGain = 0;
      for (let m = 0; m < cand.uniqueEdges.length; m++) {
        const eIdx = cand.uniqueEdges[m];
        const c = edgeCounts[eIdx];
        if (c >= 3) touchesNM = true;
        curGain += edgeDefect(c) - edgeDefect(c - 1);
      }
      if (!touchesNM || curGain <= 0.05) continue;
      removed[cand.fi] = 1;
      removedHere++;
      for (let m = 0; m < cand.uniqueEdges.length; m++) {
        edgeCounts[cand.uniqueEdges[m]]--;
      }
    }

    if (!removedHere) break;
    removedTotal += removedHere;

    const nextFaces = [];
    const nextUvs = [];
    const nextOrigins = faceOrigins ? [] : null;
    for (let fi = 0; fi < F; fi++) {
      if (removed[fi]) continue;
      nextFaces.push(editableMesh.faces[fi]);
      nextUvs.push(editableMesh.faceUvs[fi] || editableMesh.faces[fi].map(() => [0, 0]));
      if (nextOrigins) nextOrigins.push(faceOrigins[fi]);
    }
    editableMesh.faces = nextFaces;
    editableMesh.faceUvs = nextUvs;
    if (faceOrigins && nextOrigins) faceOrigins.splice(0, faceOrigins.length, ...nextOrigins);
    editableMesh.invalidateTopology();
  }

  // 3. Sellar poros aislados de exactamente 3 aristas de borde (1 triángulo faltante)
  if (sealPinholes && editableMesh.faces.length >= 6) {
    const topo = editableMesh.getTopology();
    const bAdj = new Map();
    const addAdj = (u, v, fi) => {
      let arr = bAdj.get(u);
      if (!arr) { arr = []; bAdj.set(u, arr); }
      arr.push({ other: v, fi });
    };
    for (let ei = 0; ei < topo.edges.length; ei++) {
      const e = topo.edges[ei];
      if (e.faces.length !== 1) continue;
      addAdj(e.a, e.b, e.faces[0]);
      addAdj(e.b, e.a, e.faces[0]);
    }

    if (bAdj.size >= 3) {
      const existingTriSigs = new Set();
      for (let fi = 0; fi < editableMesh.faces.length; fi++) {
        const f = editableMesh.faces[fi];
        if (f.length === 3) {
          existingTriSigs.add(f.slice().sort((x, y) => x - y).join(','));
        }
      }
      const visitedLoop = new Set();
      let added = 0;
      const sealLoopWithFace = (loopVerts, refEdgeInfo) => {
        const L = loopVerts.length;
        if (L < 3 || L > 12) return false;
        const uniq = new Set(loopVerts);
        if (uniq.size !== L) return false;
        const sig = loopVerts.slice().sort((x, y) => x - y).join(',');
        if (existingTriSigs.has(sig)) return false;

        // Orientar el bucle opuesto a la cara adyacente sobre (loopVerts[0], loopVerts[1])
        const a = loopVerts[0];
        const b = loopVerts[1];
        const adjFace = editableMesh.faces[refEdgeInfo.fi];
        const idxA = adjFace.indexOf(a);
        const nextV = adjFace[(idxA + 1) % adjFace.length];
        const oriented = nextV === b ? loopVerts.slice().reverse() : loopVerts.slice();
        if (computeFaceAreaSq3D(oriented, verts) <= 1e-16) return false;

        const shellId = faceOrigins?.[refEdgeInfo.fi]?.shell ?? -1;
        // Para triángulos o polígonos pequeños planos, insertar la cara; si es >= 4, triangular limpiamente
        if (L === 3) {
          editableMesh.faces.push(oriented);
          editableMesh.faceUvs.push([[0, 0], [0, 0], [0, 0]]);
          if (faceOrigins) faceOrigins.push({ origFaceId: -1, shell: shellId, wasTouched: true });
          existingTriSigs.add(sig);
          added++;
          sealedTotal++;
          return true;
        }
        // Polígono pequeño (4..12 aristas): verificar que sea aproximadamente coplanar antes de sellar
        const nRef = computeFaceUnitNormal(oriented, verts);
        if (!nRef) return false;
        const p0 = verts[oriented[0]];
        let maxEdgeLen = 0;
        let maxPlaneErr = 0;
        for (let i = 0; i < L; i++) {
          const pa = verts[oriented[i]];
          const pb = verts[oriented[(i + 1) % L]];
          const el = Math.hypot(pb.x - pa.x, pb.y - pa.y, pb.z - pa.z);
          if (el > maxEdgeLen) maxEdgeLen = el;
          const err = Math.abs((pa.x - p0.x) * nRef.x + (pa.y - p0.y) * nRef.y + (pa.z - p0.z) * nRef.z);
          if (err > maxPlaneErr) maxPlaneErr = err;
        }
        if (maxPlaneErr > Math.max(1e-3, maxEdgeLen * 0.25)) return false;

        editableMesh.faces.push(oriented);
        editableMesh.faceUvs.push(oriented.map(() => [0, 0]));
        if (faceOrigins) faceOrigins.push({ origFaceId: -1, shell: shellId, wasTouched: true });
        existingTriSigs.add(sig);
        added++;
        sealedTotal++;
        return true;
      };

      for (const [startV, listStart] of bAdj.entries()) {
        if (listStart.length !== 2 || visitedLoop.has(startV)) continue;
        // Recorrer el componente conectado de borde y aceptar solo bucles simples cerrados (grado 2)
        const loop = [startV];
        let prev = startV;
        let cur = listStart[0].other;
        const refEdgeInfo = listStart[0];
        let simple = true;
        let guard = 0;
        while (cur !== startV && guard++ < 16) {
          const inc = bAdj.get(cur);
          if (!inc || inc.length !== 2) { simple = false; break; }
          loop.push(cur);
          const nxt = inc[0].other === prev ? inc[1].other : inc[0].other;
          prev = cur;
          cur = nxt;
        }
        for (let i = 0; i < loop.length; i++) visitedLoop.add(loop[i]);
        if (!simple || cur !== startV || loop.length < 3 || loop.length > 12) continue;
        sealLoopWithFace(loop, refEdgeInfo);
      }
      if (added > 0) editableMesh.invalidateTopology();
    }
  }

  return { removed: removedTotal, sealed: sealedTotal };
}

function computeFaceAreaVec3D(face, verts) {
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

/**
 * Fusiona parches coplanares conectados del mismo shell tocados por la booleana
 * en un único polígono limpio (incluso si es cóncavo por la curva de intersección),
 * eliminando los cortes innecesarios que se iban a las esquinas de caras planas.
 */
export function dissolveCoplanarPatches(editableMesh, faceOrigins = null, {
  droppedFaces = null,
  protectedFaces = null,
  compact = true,
  normalDotMin = 0.9992,
  planeTolScale = 1e-4,
  requireTouched = true,
  skipAllQuadPatches = false,
  maxPassCount = 1,
} = {}) {
  if (!editableMesh || !editableMesh.faces || editableMesh.faces.length < 2) {
    return { dissolvedPatches: 0, removedFaces: 0 };
  }

  const faces = editableMesh.faces;
  const verts = editableMesh.verts;
  const dropped = droppedFaces || new Set();
  const initialDroppedSize = dropped.size;
  let dissolvedPatches = 0;

  for (let pass = 0; pass < maxPassCount; pass++) {
    const initialFaceCount = faces.length;
    if (initialFaceCount < 2) break;

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let vi = 0; vi < verts.length; vi++) {
      const p = verts[vi];
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
      if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
    }
    const diag = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) || 1;
    const planeTol = Math.max(1e-5, diag * planeTolScale);

    const eligible = new Uint8Array(initialFaceCount);
    const curNormals = new Array(initialFaceCount);
    const edgeToFaces = new Map();

    for (let fi = 0; fi < initialFaceCount; fi++) {
      if (dropped.has(fi)) continue;
      if (protectedFaces && protectedFaces.has(fi)) continue;
      if (faceOrigins && faceOrigins[fi]?.isFillet) continue;
      const f = faces[fi];
      if (!f || f.length < 3) continue;
      const av = computeFaceAreaVec3D(f, verts);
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

    let mergedThisPass = 0;
    const visited = new Uint8Array(initialFaceCount);
    for (let seed = 0; seed < initialFaceCount; seed++) {
      if (visited[seed] || !eligible[seed]) continue;
      const refN = curNormals[seed];
      const refP = verts[faces[seed][0]];
      const refD = refN.x * refP.x + refN.y * refP.y + refN.z * refP.z;
      const seedShell = faceOrigins ? (faceOrigins[seed]?.shell ?? -1) : -1;

      const patch = [seed];
      visited[seed] = 1;
      let hasTouched = !requireTouched || !faceOrigins || Boolean(faceOrigins[seed]?.wasTouched);

      for (let qi = 0; qi < patch.length; qi++) {
        const curFi = patch[qi];
        const f = faces[curFi];
        for (let i = 0; i < f.length; i++) {
          const k = edgeKey(f[i], f[(i + 1) % f.length]);
          const adj = edgeToFaces.get(k);
          if (!adj || adj.length !== 2) continue;
          const nbFi = adj[0] === curFi ? adj[1] : adj[0];
          if (visited[nbFi] || !eligible[nbFi]) continue;
          const nbShell = faceOrigins ? (faceOrigins[nbFi]?.shell ?? -1) : -1;
          if (seedShell >= 0 && nbShell >= 0 && nbShell !== seedShell) continue;
          const nbN = curNormals[nbFi];
          if (nbN.x * refN.x + nbN.y * refN.y + nbN.z * refN.z < normalDotMin) continue;
          const nf = faces[nbFi];
          let coplanar = true;
          for (let j = 0; j < nf.length; j++) {
            const p = verts[nf[j]];
            if (Math.abs(refN.x * p.x + refN.y * p.y + refN.z * p.z - refD) > planeTol) {
              coplanar = false;
              break;
            }
          }
          if (!coplanar) continue;
          visited[nbFi] = 1;
          patch.push(nbFi);
          if (faceOrigins && faceOrigins[nbFi]?.wasTouched) hasTouched = true;
        }
      }

      if (patch.length < 2 || !hasTouched) continue;
      if (skipAllQuadPatches && patch.every((fi) => faces[fi].length === 4)) continue;

      // Extraer frontera dirigida cancelando pares interiores opuestos
      const halfEdges = new Map();
      const interiorEdgeKeys = new Set();
      let origAreaSum = 0;
      let valid = true;

      for (let pi = 0; pi < patch.length && valid; pi++) {
        const fi = patch[pi];
        const f = faces[fi];
        const fuv = editableMesh.faceUvs[fi] || [];
        origAreaSum += computeFaceAreaVec3D(f, verts).len * 0.5;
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
      const mergedAv = computeFaceAreaVec3D(loop, verts);
      if (mergedAv.len < 1e-12) continue;
      const mergedDot = (mergedAv.x * refN.x + mergedAv.y * refN.y + mergedAv.z * refN.z) / mergedAv.len;
      if (mergedDot < 0.9995) continue;
      if (Math.abs(mergedAv.len * 0.5 - origAreaSum) > Math.max(1e-5, origAreaSum * 0.05)) continue;

      // Rotar el bucle para iniciar en la esquina convexa más limpia (evita normales invertidas si alguien usa solo los 3 primeros vértices)
      let bestStart = 0;
      let bestSin = -Infinity;
      const ln = loop.length;
      for (let i = 0; i < ln; i++) {
        const p0 = verts[loop[i]];
        const p1 = verts[loop[(i + 1) % ln]];
        const p2 = verts[loop[(i + 2) % ln]];
        const e1x = p1.x - p0.x, e1y = p1.y - p0.y, e1z = p1.z - p0.z;
        const e2x = p2.x - p1.x, e2y = p2.y - p1.y, e2z = p2.z - p1.z;
        const l1 = Math.hypot(e1x, e1y, e1z);
        const l2 = Math.hypot(e2x, e2y, e2z);
        if (l1 < 1e-10 || l2 < 1e-10) continue;
        const crx = e1y * e2z - e1z * e2y;
        const cry = e1z * e2x - e1x * e2z;
        const crz = e1x * e2y - e1y * e2x;
        const sVal = (crx * refN.x + cry * refN.y + crz * refN.z) / (l1 * l2);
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

      for (let pi = 0; pi < patch.length; pi++) dropped.add(patch[pi]);
      faces.push(loop);
      editableMesh.faceUvs.push(loopUvs);
      if (faceOrigins) {
        faceOrigins.push({ origFaceId: -1, shell: seedShell, wasTouched: true });
      }
      if (editableMesh.creases && editableMesh.creases.size > 0) {
        for (const ek of interiorEdgeKeys) editableMesh.creases.delete(ek);
      }
      dissolvedPatches++;
      mergedThisPass++;
    }

    if (!mergedThisPass) break;
  }

  const removedFaces = Math.max(0, dropped.size - initialDroppedSize);
  if (compact && dropped.size > 0) {
    const nextFaces = [];
    const nextUvs = [];
    const nextOrigins = faceOrigins ? [] : null;
    for (let fi = 0; fi < faces.length; fi++) {
      if (dropped.has(fi)) continue;
      nextFaces.push(faces[fi]);
      nextUvs.push(editableMesh.faceUvs[fi] || faces[fi].map(() => [0, 0]));
      if (nextOrigins) nextOrigins.push(faceOrigins[fi]);
    }
    editableMesh.faces = nextFaces;
    editableMesh.faceUvs = nextUvs;
    if (faceOrigins && nextOrigins) {
      faceOrigins.splice(0, faceOrigins.length, ...nextOrigins);
    }
    editableMesh.invalidateTopology();
  }

  return { dissolvedPatches, removedFaces };
}


