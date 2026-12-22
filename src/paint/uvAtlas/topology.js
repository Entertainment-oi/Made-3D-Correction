export function edgeKeyPair(a, b) {
  return a < b ? a * 4294967296 + b : b * 4294967296 + a;
}

export function buildWeldedTopology(geo, pos, vCount, idx, tris) {
  const bb = geo.getBoundingBox();
  const dx = bb ? bb.max.x - bb.min.x : 1;
  const dy = bb ? bb.max.y - bb.min.y : 1;
  const dz = bb ? bb.max.z - bb.min.z : 1;
  const diag = Math.hypot(dx, dy, dz) || 1;
  const eps = Math.max(1e-6, diag * 1e-5);
  const invEps = 1 / eps;

  const map = new Map();
  const weldOf = new Int32Array(vCount);
  const wVerts = [];

  for (let i = 0; i < vCount; i++) {
    const o = i * 3;
    const x = pos[o], y = pos[o + 1], z = pos[o + 2];
    const key = `${Math.round(x * invEps)},${Math.round(y * invEps)},${Math.round(z * invEps)}`;
    let w = map.get(key);
    if (w === undefined) {
      w = (wVerts.length / 3) | 0;
      map.set(key, w);
      wVerts.push(x, y, z);
    }
    weldOf[i] = w;
  }

  const triWeld = new Int32Array(tris * 3);
  const triNormals = new Float64Array(tris * 3);
  const triAreas = new Float64Array(tris);
  const edgeMap = new Map();
  const edges = [];
  const triEdges = new Int32Array(tris * 3);

  for (let t = 0; t < tris; t++) {
    const t3 = t * 3;
    const ia = idx ? idx[t3] : t3;
    const ib = idx ? idx[t3 + 1] : t3 + 1;
    const ic = idx ? idx[t3 + 2] : t3 + 2;
    const wa = weldOf[ia];
    const wb = weldOf[ib];
    const wc = weldOf[ic];
    triWeld[t3] = wa;
    triWeld[t3 + 1] = wb;
    triWeld[t3 + 2] = wc;

    const pa = wa * 3, pb = wb * 3, pc = wc * 3;
    const ax = wVerts[pa], ay = wVerts[pa + 1], az = wVerts[pa + 2];
    const e1x = wVerts[pb] - ax, e1y = wVerts[pb + 1] - ay, e1z = wVerts[pb + 2] - az;
    const e2x = wVerts[pc] - ax, e2y = wVerts[pc + 1] - ay, e2z = wVerts[pc + 2] - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz);
    triAreas[t] = len * 0.5;
    if (len > 1e-12) {
      triNormals[t3] = nx / len;
      triNormals[t3 + 1] = ny / len;
      triNormals[t3 + 2] = nz / len;
    } else {
      triNormals[t3] = 0;
      triNormals[t3 + 1] = 1;
      triNormals[t3 + 2] = 0;
    }

    const vs = [wa, wb, wc];
    for (let k = 0; k < 3; k++) {
      const u = vs[k];
      const v = vs[(k + 1) % 3];
      if (u === v) {
        triEdges[t3 + k] = -1;
        continue;
      }
      const ek = edgeKeyPair(u, v);
      let ei = edgeMap.get(ek);
      if (ei === undefined) {
        ei = edges.length;
        edgeMap.set(ek, ei);
        edges.push({ a: u < v ? u : v, b: u < v ? v : u, tris: [t] });
      } else {
        edges[ei].tris.push(t);
      }
      triEdges[t3 + k] = ei;
    }
  }

  return { diag, bb, weldOf, wVerts, wCount: (wVerts.length / 3) | 0, triWeld, triNormals, triAreas, edges, triEdges };
}

export function jacobiSymmetric3x3(cxx, cyy, czz, cxy, cxz, cyz) {
  const m = [
    [cxx, cxy, cxz],
    [cxy, cyy, cyz],
    [cxz, cyz, czz],
  ];
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let iter = 0; iter < 18; iter++) {
    let p = 0, q = 1;
    let best = Math.abs(m[0][1]);
    if (Math.abs(m[0][2]) > best) { best = Math.abs(m[0][2]); p = 0; q = 2; }
    if (Math.abs(m[1][2]) > best) { best = Math.abs(m[1][2]); p = 1; q = 2; }
    if (best < 1e-14) break;
    const app = m[p][p], aqq = m[q][q], apq = m[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;
    m[p][p] = app - t * apq;
    m[q][q] = aqq + t * apq;
    m[p][q] = 0;
    m[q][p] = 0;
    for (let r = 0; r < 3; r++) {
      if (r !== p && r !== q) {
        const mrp = m[r][p], mrq = m[r][q];
        m[r][p] = c * mrp - s * mrq;
        m[p][r] = m[r][p];
        m[r][q] = s * mrp + c * mrq;
        m[q][r] = m[r][q];
      }
      const vrp = v[r][p], vrq = v[r][q];
      v[r][p] = c * vrp - s * vrq;
      v[r][q] = s * vrp + c * vrq;
    }
  }
  const cols = [0, 1, 2].map((i) => ({
    val: Math.max(0, m[i][i]),
    vec: [v[0][i], v[1][i], v[2][i]],
  }));
  cols.sort((a, b) => a.val - b.val);
  return cols;
}

export function makeTangentBasis(nx, ny, nz) {
  let rx = 0, ry = 1, rz = 0;
  if (Math.abs(ny) > 0.85) { rx = 1; ry = 0; rz = 0; }
  // U = normalize(cross(ref, N)), V = cross(N, U) => U x V = N
  let ux = ry * nz - rz * ny;
  let uy = rz * nx - rx * nz;
  let uz = rx * ny - ry * nx;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  const vx = ny * uz - nz * uy;
  const vy = nz * ux - nx * uz;
  const vz = nx * uy - ny * ux;
  const vl = Math.hypot(vx, vy, vz) || 1;
  return {
    u: [ux, uy, uz],
    v: [vx / vl, vy / vl, vz / vl],
    n: [nx, ny, nz],
  };
}
