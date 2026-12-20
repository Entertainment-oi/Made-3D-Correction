import { edgeKey, directedKey } from './mathHelpers.js';
import { fillOrBridgeImpl } from './bevelBridgeOps.js';

function buildExistingEdgeDirs(mesh) {
  const dirs = new Set();
  for (let fi = 0; fi < mesh.faces.length; fi++) {
    const f = mesh.faces[fi];
    for (let i = 0; i < f.length; i++) {
      dirs.add(directedKey(f[i], f[(i + 1) % f.length]));
    }
  }
  return dirs;
}

function buildExistingFaceSigs(mesh) {
  const sigs = new Set();
  for (let fi = 0; fi < mesh.faces.length; fi++) {
    sigs.add(mesh.faces[fi].slice().sort((a, b) => a - b).join(','));
  }
  return sigs;
}

function alignLoopWindingWithDirs(loop, existingEdgeDirs) {
  let agree = 0;
  let oppose = 0;
  for (let i = 0; i < loop.length; i++) {
    const u = loop[i];
    const v = loop[(i + 1) % loop.length];
    if (existingEdgeDirs.has(directedKey(v, u))) agree++;
    if (existingEdgeDirs.has(directedKey(u, v))) oppose++;
  }
  return oppose > agree ? loop.slice().reverse() : loop.slice();
}

function removeLooseEdgeIfPresent(mesh, a, b) {
  if (!mesh.looseEdges.length) return;
  const k = edgeKey(a, b);
  mesh.looseEdges = mesh.looseEdges.filter(([u, v]) => edgeKey(u, v) !== k);
}

/**
 * Solda los vértices seleccionados al punto medio (sin importar la distancia entre ellos).
 */
export function mergeSelectedToCenterImpl(mesh, mode, selection) {
  if (!selection || !selection.size) {
    return { changed: false, mergedCount: 0, error: 'Selecciona al menos 2 vértices para unir al centro.' };
  }
  const selVerts = mesh.getSelectedVertexIndices(mode, selection);
  if (selVerts.size < 2) {
    return { changed: false, mergedCount: 0, error: 'Selecciona al menos 2 vértices para unir.' };
  }

  const list = [...selVerts].filter((vi) => vi >= 0 && vi < mesh.verts.length).sort((a, b) => a - b);
  if (list.length < 2) {
    return { changed: false, mergedCount: 0, error: 'Selecciona al menos 2 vértices válidos.' };
  }

  const V = mesh.verts.length;
  const rep = list[0];
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (let i = 0; i < list.length; i++) {
    const p = mesh.verts[list[i]];
    sx += p.x;
    sy += p.y;
    sz += p.z;
  }
  const inv = 1 / list.length;
  const repObj = { x: sx * inv, y: sy * inv, z: sz * inv };
  mesh.verts[rep] = repObj;

  const remap = new Int32Array(V);
  for (let i = 0; i < V; i++) remap[i] = i;
  for (let i = 1; i < list.length; i++) {
    remap[list[i]] = rep;
  }

  const nextFaces = [];
  const nextUvs = [];
  const seenFaces = new Set();
  for (let fi = 0; fi < mesh.faces.length; fi++) {
    const f = mesh.faces[fi];
    const fUv = mesh.faceUvs[fi] || [];
    const ring = [];
    const ringUv = [];
    for (let i = 0; i < f.length; i++) {
      const nv = remap[f[i]];
      if (!ring.length || ring[ring.length - 1] !== nv) {
        ring.push(nv);
        ringUv.push((fUv[i] || [0, 0]).slice());
      }
    }
    if (ring.length > 1 && ring[ring.length - 1] === ring[0]) {
      ring.pop();
      ringUv.pop();
    }
    if (ring.length < 3 || new Set(ring).size < 3) continue;
    const sig = ring.slice().sort((a, b) => a - b).join(',');
    if (seenFaces.has(sig)) continue;
    seenFaces.add(sig);
    nextFaces.push(ring);
    nextUvs.push(ringUv);
  }

  const looseSet = new Set();
  const nextLoose = [];
  for (let li = 0; li < mesh.looseEdges.length; li++) {
    const a = remap[mesh.looseEdges[li][0]];
    const b = remap[mesh.looseEdges[li][1]];
    if (a === b) continue;
    const k = edgeKey(a, b);
    if (!looseSet.has(k)) {
      looseSet.add(k);
      nextLoose.push([a, b]);
    }
  }

  mesh.faces = nextFaces;
  mesh.faceUvs = nextUvs;
  mesh.looseEdges = nextLoose;
  mesh._remapCreases(remap);
  mesh.pruneUnusedVertices();

  const newIdx = mesh.verts.indexOf(repObj);
  return {
    changed: true,
    op: 'merge_center',
    mergedCount: list.length - 1,
    selected: newIdx >= 0 ? new Set([newIdx]) : new Set(),
  };
}

/**
 * Une inteligentemente:
 * - Modo Vértice (≥2): soldar vértices al centro.
 * - Modo Arista (2 aristas): crea una cara (quad si son separadas, triángulo si comparten vértice) sin retorcer.
 * - Modo Arista (>2) / Cara: delega a fillOrBridge.
 */
export function joinSelectionImpl(mesh, mode, selection) {
  if (!selection || !selection.size) {
    return {
      changed: false,
      error: 'Selecciona 2+ vértices para soldar, o 2 aristas/caras para unirlas.',
    };
  }

  if (mode === 'vertex') {
    if (selection.size >= 2) {
      return mergeSelectedToCenterImpl(mesh, mode, selection);
    }
    return { changed: false, error: 'Selecciona al menos 2 vértices para unir.' };
  }

  if (mode === 'edge' && selection.size === 2) {
    const topo = mesh.getTopology();
    const selList = [...selection];
    const e0 = topo.edges[selList[0]];
    const e1 = topo.edges[selList[1]];
    if (!e0 || !e1) {
      return { changed: false, error: 'Las aristas seleccionadas no son válidas.' };
    }

    const existingDirs = buildExistingEdgeDirs(mesh);
    const existingSigs = buildExistingFaceSigs(mesh);
    const verts0 = [e0.a, e0.b];
    const verts1 = [e1.a, e1.b];
    const shared = verts0.find((v) => v === verts1[0] || v === verts1[1]);

    if (shared !== undefined) {
      // 2 aristas que comparten vértice -> triángulo
      const o0 = e0.a === shared ? e0.b : e0.a;
      const o1 = e1.a === shared ? e1.b : e1.a;
      if (o0 === o1) {
        return { changed: false, error: 'Selecciona 2 aristas distintas.' };
      }
      const tri = alignLoopWindingWithDirs([o0, shared, o1], existingDirs);
      const sig = tri.slice().sort((a, b) => a - b).join(',');
      if (existingSigs.has(sig)) {
        return { changed: false, error: 'Ya existe una cara entre esas 2 aristas.' };
      }
      mesh.faces.push(tri);
      mesh.faceUvs.push([[0, 0], [0.5, 1], [1, 0]]);
      removeLooseEdgeIfPresent(mesh, e0.a, e0.b);
      removeLooseEdgeIfPresent(mesh, e1.a, e1.b);
      mesh.invalidateTopology();
      return { changed: true, op: 'join_edges', createdFaces: 1, selected: new Set(selection) };
    }

    // 2 aristas separadas -> quad sin retorcer
    const distSq = (ia, ib) => {
      const a = mesh.verts[ia];
      const b = mesh.verts[ib];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dz = a.z - b.z;
      return dx * dx + dy * dy + dz * dz;
    };
    const dDirect = distSq(e0.a, e1.a) + distSq(e0.b, e1.b);
    const dCross = distSq(e0.a, e1.b) + distSq(e0.b, e1.a);
    const rawQuad = dCross < dDirect ? [e0.a, e0.b, e1.a, e1.b] : [e0.a, e0.b, e1.b, e1.a];
    const quad = alignLoopWindingWithDirs(rawQuad, existingDirs);
    const sig = quad.slice().sort((a, b) => a - b).join(',');
    if (existingSigs.has(sig)) {
      return { changed: false, error: 'Ya existe una cara conectando esas 2 aristas.' };
    }
    mesh.faces.push(quad);
    mesh.faceUvs.push([[0, 0], [1, 0], [1, 1], [0, 1]]);
    removeLooseEdgeIfPresent(mesh, e0.a, e0.b);
    removeLooseEdgeIfPresent(mesh, e1.a, e1.b);
    mesh.invalidateTopology();
    return { changed: true, op: 'join_edges', createdFaces: 1, selected: new Set(selection) };
  }

  return fillOrBridgeImpl(mesh, mode, selection);
}

/**
 * Separa (desacopla/rasga) caras, aristas o vértices seleccionados dentro de la malla
 * para poder moverlos o editarlos de forma independiente.
 */
export function separateSelectionImpl(mesh, mode, selection) {
  if (!selection || !selection.size) {
    return { changed: false, error: 'Selecciona caras, aristas o vértices para separar.' };
  }

  const topo = mesh.getTopology();
  const { edges, edgeMap, vertFaces } = topo;

  if (mode === 'face') {
    const selFaces = new Set();
    for (const fi of selection) {
      if (fi >= 0 && fi < mesh.faces.length) selFaces.add(fi);
    }
    if (!selFaces.size) return { changed: false, error: 'Selecciona caras válidas para separar.' };
    if (selFaces.size >= mesh.faces.length) {
      return { changed: false, error: 'Selecciona solo una parte de las caras para separarlas del resto.' };
    }

    const usedBySel = new Set();
    const usedByOther = new Set();
    for (let fi = 0; fi < mesh.faces.length; fi++) {
      const f = mesh.faces[fi];
      const bucket = selFaces.has(fi) ? usedBySel : usedByOther;
      for (let i = 0; i < f.length; i++) bucket.add(f[i]);
    }

    const cloneMap = new Map(); // origVi -> newVi
    for (const vi of usedBySel) {
      if (!usedByOther.has(vi)) continue;
      const p = mesh.verts[vi];
      const nv = mesh.verts.length;
      mesh.verts.push({ x: p.x, y: p.y, z: p.z });
      cloneMap.set(vi, nv);
    }

    if (!cloneMap.size) {
      return { changed: false, error: 'Las caras seleccionadas ya están separadas del resto.' };
    }

    // Copiar creases internas del fragmento separado
    const extraCreases = [];
    for (const fi of selFaces) {
      const f = mesh.faces[fi];
      for (let i = 0; i < f.length; i++) {
        const a = f[i];
        const b = f[(i + 1) % f.length];
        const cr = mesh.getEdgeCrease(a, b);
        if (cr > 1e-4 && (cloneMap.has(a) || cloneMap.has(b))) {
          const na = cloneMap.get(a) ?? a;
          const nb = cloneMap.get(b) ?? b;
          extraCreases.push([na, nb, cr]);
        }
      }
      for (let i = 0; i < f.length; i++) {
        const nv = cloneMap.get(f[i]);
        if (nv !== undefined) f[i] = nv;
      }
    }
    for (const [na, nb, cr] of extraCreases) {
      mesh.setEdgeCrease(na, nb, cr);
    }

    mesh.invalidateTopology();
    return {
      changed: true,
      op: 'separate_faces',
      detachedVerts: cloneMap.size,
      selected: new Set(selFaces),
    };
  }

  if (mode === 'edge') {
    const ripEdgeSet = new Set();
    const touchedVerts = new Set();
    for (const ei of selection) {
      const e = edges[ei];
      if (!e || e.faces.length < 2) continue;
      ripEdgeSet.add(ei);
      touchedVerts.add(e.a);
      touchedVerts.add(e.b);
    }
    if (!ripEdgeSet.size) {
      return { changed: false, error: 'Selecciona aristas compartidas por 2 caras para abrir/separar.' };
    }

    let detached = 0;
    const trackEdgeKeys = [];
    for (const ei of ripEdgeSet) {
      trackEdgeKeys.push([edges[ei].a, edges[ei].b]);
    }

    for (const vi of touchedVerts) {
      const incFaces = vertFaces[vi] || [];
      if (incFaces.length < 2) continue;

      // Construir adyacencia entre caras incidentes a `vi` a través de aristas NO rasgadas
      const faceAdj = new Map();
      for (const fi of incFaces) faceAdj.set(fi, []);
      for (let i = 0; i < incFaces.length; i++) {
        const fa = incFaces[i];
        const fA = mesh.faces[fa];
        for (let k = 0; k < fA.length; k++) {
          if (fA[k] !== vi) continue;
          const neighbors = [fA[(k - 1 + fA.length) % fA.length], fA[(k + 1) % fA.length]];
          for (const nb of neighbors) {
            const ei = edgeMap.get(edgeKey(vi, nb));
            if (ei === undefined || ripEdgeSet.has(ei)) continue;
            const e = edges[ei];
            for (const fb of e.faces) {
              if (fb !== fa && faceAdj.has(fb)) {
                faceAdj.get(fa).push(fb);
              }
            }
          }
        }
      }

      // Componentes conexas de caras alrededor de vi
      const seen = new Set();
      const comps = [];
      for (const fi of incFaces) {
        if (seen.has(fi)) continue;
        const comp = [];
        const stack = [fi];
        seen.add(fi);
        while (stack.length) {
          const cur = stack.pop();
          comp.push(cur);
          for (const nb of faceAdj.get(cur) || []) {
            if (!seen.has(nb)) {
              seen.add(nb);
              stack.push(nb);
            }
          }
        }
        comps.push(comp);
      }

      if (comps.length <= 1) continue;
      // Mantener comps[0] con `vi`, clonar para cada componente extra
      for (let c = 1; c < comps.length; c++) {
        const p = mesh.verts[vi];
        const nv = mesh.verts.length;
        mesh.verts.push({ x: p.x, y: p.y, z: p.z });
        detached++;
        for (const fi of comps[c]) {
          const f = mesh.faces[fi];
          for (let j = 0; j < f.length; j++) {
            if (f[j] === vi) f[j] = nv;
          }
        }
      }
    }

    if (!detached) {
      return {
        changed: false,
        error: 'Para abrir un corte, selecciona una cadena de aristas que cruce o llegue a un borde.',
      };
    }

    mesh.invalidateTopology();
    const nextTopo = mesh.getTopology();
    const nextEdgeSel = new Set();
    for (const [a, b] of trackEdgeKeys) {
      const ei = nextTopo.edgeMap.get(edgeKey(a, b));
      if (ei !== undefined) nextEdgeSel.add(ei);
    }
    return {
      changed: true,
      op: 'separate_edges',
      detachedVerts: detached,
      selected: nextEdgeSel,
    };
  }

  // mode === 'vertex': rasga cada vértice seleccionado dando un clon a cada cara incidente
  let detached = 0;
  const newSel = new Set();
  for (const vi of selection) {
    if (vi < 0 || vi >= mesh.verts.length) continue;
    const incFaces = vertFaces[vi] || [];
    if (incFaces.length < 2) continue;
    newSel.add(vi);
    const p = mesh.verts[vi];
    for (let i = 1; i < incFaces.length; i++) {
      const nv = mesh.verts.length;
      mesh.verts.push({ x: p.x, y: p.y, z: p.z });
      newSel.add(nv);
      detached++;
      const f = mesh.faces[incFaces[i]];
      for (let j = 0; j < f.length; j++) {
        if (f[j] === vi) f[j] = nv;
      }
    }
  }

  if (!detached) {
    return { changed: false, error: 'Selecciona vértices compartidos por 2+ caras para separarlos.' };
  }

  mesh.invalidateTopology();
  return {
    changed: true,
    op: 'separate_vertices',
    detachedVerts: detached,
    selected: newSel,
  };
}

/**
 * Rellena huecos:
 * - Con selección: rellena el borde/vértices seleccionados (o hace puente si hay 2 aristas/bucles).
 * - Sin selección: detecta todos los bucles de borde cerrados (agujeros abiertos) y los tapa automáticamente.
 */
export function fillHolesImpl(mesh, mode, selection) {
  if (selection && selection.size > 0) {
    if (mode === 'edge' && selection.size === 2) {
      return joinSelectionImpl(mesh, mode, selection);
    }
    return fillOrBridgeImpl(mesh, mode, selection);
  }

  const topo = mesh.getTopology();
  const existingDirs = buildExistingEdgeDirs(mesh);
  const existingSigs = buildExistingFaceSigs(mesh);

  // Aristas de borde dirigidas en sentido OPUESTO a la cara existente para que el parche mire afuera
  const outAdj = new Map();
  const boundaryPairs = [];
  for (let ei = 0; ei < topo.edges.length; ei++) {
    const e = topo.edges[ei];
    if (e.faces.length !== 1) continue;
    const f = mesh.faces[e.faces[0]];
    let u = e.a;
    let v = e.b;
    for (let i = 0; i < f.length; i++) {
      if (f[i] === e.a && f[(i + 1) % f.length] === e.b) {
        u = e.b;
        v = e.a;
        break;
      }
      if (f[i] === e.b && f[(i + 1) % f.length] === e.a) {
        u = e.a;
        v = e.b;
        break;
      }
    }
    boundaryPairs.push([u, v]);
    let arr = outAdj.get(u);
    if (!arr) { arr = []; outAdj.set(u, arr); }
    arr.push(v);
  }

  if (!boundaryPairs.length) {
    return { changed: false, error: 'No hay huecos abiertos en la malla.' };
  }

  const usedEdges = new Set();
  const createdFaceIndices = new Set();

  for (const [startU, startV] of boundaryPairs) {
    const startKey = directedKey(startU, startV);
    if (usedEdges.has(startKey)) continue;

    const loop = [startU];
    usedEdges.add(startKey);
    let cur = startV;
    let closed = false;
    let guard = boundaryPairs.length + 2;

    while (guard-- > 0) {
      if (cur === startU) {
        closed = true;
        break;
      }
      loop.push(cur);
      const nexts = outAdj.get(cur) || [];
      let picked = null;
      for (const nb of nexts) {
        const dk = directedKey(cur, nb);
        if (!usedEdges.has(dk)) {
          picked = nb;
          usedEdges.add(dk);
          break;
        }
      }
      if (picked === null) break;
      cur = picked;
    }

    if (!closed || loop.length < 3) continue;
    const sig = loop.slice().sort((a, b) => a - b).join(',');
    if (existingSigs.has(sig)) continue;
    existingSigs.add(sig);

    const aligned = alignLoopWindingWithDirs(loop, existingDirs);
    const n = aligned.length;
    const fi = mesh.faces.length;
    mesh.faces.push(aligned);
    mesh.faceUvs.push(
      aligned.map((_, i) => [
        0.5 + 0.5 * Math.cos((i / n) * Math.PI * 2),
        0.5 + 0.5 * Math.sin((i / n) * Math.PI * 2),
      ])
    );
    createdFaceIndices.add(fi);
  }

  if (!createdFaceIndices.size) {
    return { changed: false, error: 'No se encontraron contornos cerrados para rellenar.' };
  }

  mesh.invalidateTopology();
  return {
    changed: true,
    op: 'fill_holes',
    createdFaces: createdFaceIndices.size,
    selected: mode === 'face' ? createdFaceIndices : new Set(),
  };
}

function splitEdgeAtVertex(mesh, a, b, newVi, t) {
  const k = edgeKey(a, b);
  const crease = mesh.creases.get(k) || 0;
  for (let fi = 0; fi < mesh.faces.length; fi++) {
    const f = mesh.faces[fi];
    const fUv = mesh.faceUvs[fi] || f.map(() => [0, 0]);
    for (let i = 0; i < f.length; i++) {
      const u = f[i];
      const v = f[(i + 1) % f.length];
      if (edgeKey(u, v) !== k) continue;
      if (f.includes(newVi)) break;
      const frac = u === a ? t : 1 - t;
      const uvU = fUv[i] || [0, 0];
      const uvV = fUv[(i + 1) % f.length] || [0, 0];
      const uvNew = [
        uvU[0] + (uvV[0] - uvU[0]) * frac,
        uvU[1] + (uvV[1] - uvU[1]) * frac,
      ];
      f.splice(i + 1, 0, newVi);
      fUv.splice(i + 1, 0, uvNew);
      mesh.faceUvs[fi] = fUv;
      break;
    }
  }
  if (crease > 1e-4) {
    mesh.creases.delete(k);
    mesh.setEdgeCrease(a, newVi, crease);
    mesh.setEdgeCrease(newVi, b, crease);
  }
  mesh.invalidateTopology();
}

function splitFaceAlongPair(mesh, fi, vA, vB) {
  const f = mesh.faces[fi];
  if (!f || f.length < 4) return null;
  const fUv = mesh.faceUvs[fi] || f.map(() => [0, 0]);
  const iA = f.indexOf(vA);
  const iB = f.indexOf(vB);
  if (iA < 0 || iB < 0 || iA === iB) return null;
  const n = f.length;
  const diff = (iB - iA + n) % n;
  if (diff === 1 || diff === n - 1) return null; // Ya son adyacentes en esta cara

  const f1 = [];
  const uv1 = [];
  for (let i = iA; ; i = (i + 1) % n) {
    f1.push(f[i]);
    uv1.push((fUv[i] || [0, 0]).slice());
    if (i === iB) break;
  }

  const f2 = [];
  const uv2 = [];
  for (let i = iB; ; i = (i + 1) % n) {
    f2.push(f[i]);
    uv2.push((fUv[i] || [0, 0]).slice());
    if (i === iA) break;
  }

  if (f1.length < 3 || f2.length < 3) return null;
  mesh.faces[fi] = f1;
  mesh.faceUvs[fi] = uv1;
  const newFi = mesh.faces.length;
  mesh.faces.push(f2);
  mesh.faceUvs.push(uv2);
  mesh.invalidateTopology();
  return [edgeKey(vA, vB), newFi];
}

function closestTBetweenSegments(p0, p1, q0, q1) {
  const d1x = p1.x - p0.x, d1y = p1.y - p0.y, d1z = p1.z - p0.z;
  const d2x = q1.x - q0.x, d2y = q1.y - q0.y, d2z = q1.z - q0.z;
  const rx = p0.x - q0.x, ry = p0.y - q0.y, rz = p0.z - q0.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;
  let t = 0.5;
  if (a > 1e-10 && e > 1e-10) {
    const c = d1x * rx + d1y * ry + d1z * rz;
    const b = d1x * d2x + d1y * d2y + d1z * d2z;
    const denom = a * e - b * b;
    if (Math.abs(denom) > 1e-10) {
      t = (a * f - b * c) / denom;
    } else {
      t = 0.5;
    }
  }
  return Math.max(0.0, Math.min(1.0, t));
}

/**
 * Conecta/corta entre 2 vértices seleccionados (estilo J en Blender):
 * - Si están en la misma cara: divide esa cara con la diagonal vA-vB.
 * - Si están en caras distintas conectadas: busca el camino más corto por caras adyacentes y corta cada cara.
 * - Si están separados sin camino de caras: crea una arista suelta entre vA y vB.
 * - En modo Arista con 2 aristas: divide ambas en el punto medio y conecta esos dos nuevos vértices.
 */
export function connectVerticesCutImpl(mesh, mode, selection) {
  if (!selection || selection.size !== 2) {
    return {
      changed: false,
      error: mode === 'edge'
        ? 'Selecciona exactamente 2 aristas para cortarlas y conectarlas.'
        : 'Selecciona exactamente 2 vértices para crear un corte entre ellos.',
    };
  }

  let vA;
  let vB;
  const createdEdgeKeys = [];

  if (mode === 'edge') {
    const topo = mesh.getTopology();
    const selList = [...selection];
    const e0 = topo.edges[selList[0]];
    const e1 = topo.edges[selList[1]];
    if (!e0 || !e1) {
      return { changed: false, error: 'Las aristas seleccionadas no son válidas.' };
    }
    const pA0 = mesh.verts[e0.a], pB0 = mesh.verts[e0.b];
    const pA1 = mesh.verts[e1.a], pB1 = mesh.verts[e1.b];
    vA = mesh.verts.length;
    mesh.verts.push({ x: (pA0.x + pB0.x) * 0.5, y: (pA0.y + pB0.y) * 0.5, z: (pA0.z + pB0.z) * 0.5 });
    vB = mesh.verts.length;
    mesh.verts.push({ x: (pA1.x + pB1.x) * 0.5, y: (pA1.y + pB1.y) * 0.5, z: (pA1.z + pB1.z) * 0.5 });
    splitEdgeAtVertex(mesh, e0.a, e0.b, vA, 0.5);
    splitEdgeAtVertex(mesh, e1.a, e1.b, vB, 0.5);
  } else if (mode === 'vertex') {
    const pair = [...selection];
    vA = pair[0];
    vB = pair[1];
    if (vA === vB || vA < 0 || vB < 0 || vA >= mesh.verts.length || vB >= mesh.verts.length) {
      return { changed: false, error: 'Selecciona 2 vértices válidos distintos.' };
    }
  } else {
    return { changed: false, error: 'Cambia a modo Vértice o Arista y selecciona 2 elementos.' };
  }

  const topo = mesh.getTopology();
  const existingKey = edgeKey(vA, vB);
  if (topo.edgeMap.has(existingKey) && mode !== 'edge') {
    return { changed: false, error: 'Esos 2 vértices ya están unidos por una arista.' };
  }

  // Caso 1: Comparten al menos una cara
  const facesA = topo.vertFaces[vA] || [];
  const facesBSet = new Set(topo.vertFaces[vB] || []);
  const sharedFace = facesA.find((fi) => facesBSet.has(fi));
  if (sharedFace !== undefined) {
    const res = splitFaceAlongPair(mesh, sharedFace, vA, vB);
    if (res) {
      createdEdgeKeys.push(res[0]);
      const nextTopo = mesh.getTopology();
      const nextSel = mode === 'edge'
        ? new Set(createdEdgeKeys.map((k) => nextTopo.edgeMap.get(k)).filter((x) => x !== undefined))
        : new Set([vA, vB]);
      return { changed: true, op: 'connect_cut', cuts: 1, selected: nextSel };
    }
    return { changed: false, error: 'No se pudo dividir la cara entre esos dos vértices.' };
  }

  // Caso 2: Buscar camino más corto de caras adyacentes entre vA y vB (BFS)
  if (facesA.length && facesBSet.size) {
    const prevFace = new Map();
    const prevEdge = new Map();
    const queue = [];
    for (const fi of facesA) {
      prevFace.set(fi, -1);
      queue.push(fi);
    }
    let goalFace = -1;
    while (queue.length && goalFace < 0) {
      const curF = queue.shift();
      const fe = topo.faceEdges[curF] || [];
      for (let i = 0; i < fe.length; i++) {
        const e = topo.edges[fe[i]];
        for (let j = 0; j < e.faces.length; j++) {
          const nb = e.faces[j];
          if (nb === curF || prevFace.has(nb)) continue;
          prevFace.set(nb, curF);
          prevEdge.set(nb, fe[i]);
          if (facesBSet.has(nb)) {
            goalFace = nb;
            break;
          }
          queue.push(nb);
        }
        if (goalFace >= 0) break;
      }
    }

    if (goalFace >= 0) {
      const facePath = [];
      const edgePath = [];
      let cur = goalFace;
      while (cur >= 0) {
        facePath.push(cur);
        const pe = prevEdge.get(cur);
        if (pe !== undefined) edgePath.push(pe);
        cur = prevFace.get(cur);
      }
      facePath.reverse();
      edgePath.reverse();

      const pStart = mesh.verts[vA];
      const pEnd = mesh.verts[vB];
      const waypointVerts = [vA];
      const edgesToSplit = [];

      for (let i = 0; i < edgePath.length; i++) {
        const e = topo.edges[edgePath[i]];
        const q0 = mesh.verts[e.a];
        const q1 = mesh.verts[e.b];
        const t = closestTBetweenSegments(pStart, pEnd, q0, q1);
        if (t <= 0.1) {
          waypointVerts.push(e.a);
        } else if (t >= 0.9) {
          waypointVerts.push(e.b);
        } else {
          const nv = mesh.verts.length;
          mesh.verts.push({
            x: q0.x + (q1.x - q0.x) * t,
            y: q0.y + (q1.y - q0.y) * t,
            z: q0.z + (q1.z - q0.z) * t,
          });
          waypointVerts.push(nv);
          edgesToSplit.push({ a: e.a, b: e.b, nv, t });
        }
      }
      waypointVerts.push(vB);

      for (const sp of edgesToSplit) {
        splitEdgeAtVertex(mesh, sp.a, sp.b, sp.nv, sp.t);
      }

      let cuts = 0;
      for (let i = 0; i < facePath.length; i++) {
        const u = waypointVerts[i];
        const v = waypointVerts[i + 1];
        if (u === v) continue;
        // Buscar cara actual que contenga ambos u y v (por si índices cambiaron)
        const fIdx = mesh.faces.findIndex((f) => f.includes(u) && f.includes(v));
        if (fIdx >= 0) {
          const r = splitFaceAlongPair(mesh, fIdx, u, v);
          if (r) {
            createdEdgeKeys.push(r[0]);
            cuts++;
          }
        }
      }

      if (cuts > 0) {
        const nextTopo = mesh.getTopology();
        const nextSel = mode === 'edge'
          ? new Set(createdEdgeKeys.map((k) => nextTopo.edgeMap.get(k)).filter((x) => x !== undefined))
          : new Set([vA, vB]);
        return { changed: true, op: 'connect_cut', cuts, selected: nextSel };
      }
    }
  }

  // Caso 3: Vértices desconectados -> crear arista suelta visible entre ambos
  mesh.looseEdges.push([vA, vB]);
  createdEdgeKeys.push(existingKey);
  mesh.invalidateTopology();
  const nextTopo = mesh.getTopology();
  const nextSel = mode === 'edge'
    ? new Set(createdEdgeKeys.map((k) => nextTopo.edgeMap.get(k)).filter((x) => x !== undefined))
    : new Set([vA, vB]);
  return { changed: true, op: 'connect_loose', cuts: 1, selected: nextSel };
}
