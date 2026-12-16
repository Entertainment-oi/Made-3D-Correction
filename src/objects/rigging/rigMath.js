import { Vec3 } from '../../math/Vec3.js';
import { Quat } from '../../math/Quat.js';
import { Mat4 } from '../../math/Mat4.js';
import { Raycaster } from '../../core/Raycaster.js';

export const _raycaster = new Raycaster();
export const _vA = new Vec3();
export const _vB = new Vec3();
export const _vC = new Vec3();
export const _vD = new Vec3();
export const _upY = new Vec3(0, 1, 0);
export const _invMat = new Mat4();
export const _qA = new Quat();
export const _qB = new Quat();

export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export function quatFromUnitVectors(from, to, out = new Quat()) {
  let r = from.x * to.x + from.y * to.y + from.z * to.z + 1;
  if (r < 1e-6) {
    r = 0;
    if (Math.abs(from.x) > Math.abs(from.z)) {
      out.set(-from.y, from.x, 0, r);
    } else {
      out.set(0, -from.z, from.y, r);
    }
  } else {
    out.set(
      from.y * to.z - from.z * to.y,
      from.z * to.x - from.x * to.z,
      from.x * to.y - from.y * to.x,
      r
    );
  }
  return out.normalize();
}

export function projectPoint(p, camera, W, H, out) {
  const e = camera.matrixWorldInverse.elements;
  const f = camera.projectionMatrix.elements;
  const x = e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12];
  const y = e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13];
  const z = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14];
  const cx = f[0] * x + f[4] * y + f[8] * z + f[12];
  const cy = f[1] * x + f[5] * y + f[9] * z + f[13];
  const cw = f[3] * x + f[7] * y + f[11] * z + f[15];
  const w = cw > 1e-6 ? cw : 1e-6;
  out.x = ((cx / w) * 0.5 + 0.5) * W;
  out.y = (1 - ((cy / w) * 0.5 + 0.5)) * H;
  out.w = cw;
  return out;
}

export function projectSegment(ax, ay, az, bx, by, bz, camera, W, H, outA, outB) {
  if (camera.fov !== undefined) {
    const ve = camera.matrixWorldInverse.elements;
    const z1 = -(ve[2] * ax + ve[6] * ay + ve[10] * az + ve[14]);
    const z2 = -(ve[2] * bx + ve[6] * by + ve[10] * bz + ve[14]);
    if (z1 <= 0.01 && z2 <= 0.01) return false;
    if (z1 <= 0.01) {
      const k = (0.01 - z1) / (z2 - z1);
      ax += (bx - ax) * k;
      ay += (by - ay) * k;
      az += (bz - az) * k;
    } else if (z2 <= 0.01) {
      const k = (0.01 - z2) / (z1 - z2);
      bx += (ax - bx) * k;
      by += (ay - by) * k;
      bz += (az - bz) * k;
    }
  }
  projectPoint(_vA.set(ax, ay, az), camera, W, H, outA);
  projectPoint(_vB.set(bx, by, bz), camera, W, H, outB);
  return true;
}

export function pointSegmentDistanceSq3D(px, py, pz, ax, ay, az, bx, by, bz) {
  const vx = bx - ax;
  const vy = by - ay;
  const vz = bz - az;
  const wx = px - ax;
  const wy = py - ay;
  const wz = pz - az;
  const lenSq = vx * vx + vy * vy + vz * vz;
  let t = lenSq > 1e-10 ? (wx * vx + wy * vy + wz * vz) / lenSq : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + vx * t - px;
  const cy = ay + vy * t - py;
  const cz = az + vz * t - pz;
  return cx * cx + cy * cy + cz * cz;
}

export function replaceObjectInHierarchy(oldObj, newObj, onReplaceMesh = null) {
  const parent = oldObj.parent;
  if (parent) {
    const idx = parent.children.indexOf(oldObj);
    if (idx >= 0) parent.children.splice(idx, 1, newObj);
    else parent.children.push(newObj);
    newObj.parent = parent;
    oldObj.parent = null;
  }
  for (const ch of oldObj.children.slice()) {
    newObj.add(ch);
  }
  newObj.updateMatrixWorld(true, true);
  if (typeof onReplaceMesh === 'function') {
    onReplaceMesh(oldObj, newObj);
  }
}

export function isRigMesh(m) {
  return Boolean(
    m &&
      m.isMesh &&
      m.geometry?.attributes?.position &&
      !m.isFloor &&
      !m.isInstancedMesh &&
      !(m.isHelper?.() || m.isGridHelper || m.isCameraHelper || m.isSkeletonHelper)
  );
}

export function isSkinnedWithWeights(mesh) {
  return Boolean(
    mesh &&
      mesh.isSkinnedMesh &&
      mesh.skeleton &&
      mesh.skeleton.bones &&
      mesh.skeleton.bones.length > 0 &&
      mesh.geometry?.attributes?.skinIndex &&
      mesh.geometry?.attributes?.skinWeight
  );
}

export function isNodeChainVisible(node, stopRoot = null) {
  let cur = node;
  while (cur && cur !== stopRoot) {
    if (cur.visible === false) return false;
    cur = cur.parent;
  }
  return true;
}

export function hasChildBone(bone) {
  return Boolean(bone && bone.children && bone.children.some((c) => c.isBone && c.visible !== false));
}

export function collectRigMeshes(root) {
  const out = [];
  const seen = new Set();
  if (!root || !root.traverse) return out;
  root.traverse((n) => {
    if (seen.has(n)) return;
    if (isRigMesh(n)) {
      seen.add(n);
      out.push(n);
    }
  });
  return out;
}

export function collectRigBones(root, extraMeshes = []) {
  const out = [];
  const seen = new Set();
  const walk = (n) => {
    if (!n || seen.has(n)) return;
    if (n.isBone) {
      seen.add(n);
      out.push(n);
    }
    if (n.children) {
      for (let i = 0; i < n.children.length; i++) walk(n.children[i]);
    }
  };
  if (root) walk(root);
  if (Array.isArray(extraMeshes)) {
    for (const sm of extraMeshes) {
      if (!sm?.skeleton?.bones) continue;
      for (const b of sm.skeleton.bones) {
        if (b && b.isBone && !seen.has(b)) {
          seen.add(b);
          out.push(b);
        }
      }
    }
  }
  return out;
}

export function collectRigContext(root, selected = null, isNodeValid = null) {
  if (!root) {
    return {
      root: null,
      mesh: null,
      meshes: [],
      skinnedMeshes: [],
      allBones: [],
      hasSkinnedWeights: false,
    };
  }
  const meshes = collectRigMeshes(root);
  const skinnedMeshes = meshes.filter(isSkinnedWithWeights);
  let primaryMesh = null;
  if (selected && isRigMesh(selected) && meshes.includes(selected)) {
    primaryMesh = selected;
  } else if (skinnedMeshes.length) {
    primaryMesh = skinnedMeshes[0];
  } else if (meshes.length) {
    primaryMesh = meshes[0];
  }

  let allBones = collectRigBones(root, skinnedMeshes);
  if (typeof isNodeValid === 'function') {
    allBones = allBones.filter(isNodeValid);
  }

  return {
    root,
    mesh: primaryMesh,
    meshes,
    skinnedMeshes,
    allBones,
    hasSkinnedWeights: skinnedMeshes.length > 0,
  };
}

export function worldToRootLocal(root, worldPt, out = new Vec3()) {
  root.updateWorldMatrix(true, false);
  _invMat.copyInverse(root.matrixWorld);
  return out.copy(worldPt).applyMatrix4(_invMat);
}

export function rootLocalToWorld(root, localPt, out = new Vec3()) {
  root.updateWorldMatrix(true, false);
  return out.copy(localPt).applyMatrix4(root.matrixWorld);
}

const _vSymCenter = new Vec3();
const _mMeshToRoot = new Mat4();

export function computeModelSymmetryCenter(root, primaryMesh = null, out = new Vec3()) {
  const meshes = [];
  if (primaryMesh && isRigMesh(primaryMesh)) {
    meshes.push(primaryMesh);
  } else if (root) {
    if (isRigMesh(root)) meshes.push(root);
    else {
      const collected = collectRigMeshes(root);
      for (const m of collected) meshes.push(m);
    }
  }
  if (!meshes.length || !root) return out.set(0, 0, 0);

  root.updateWorldMatrix?.(true, false);
  _invMat.copyInverse(root.matrixWorld);

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const pt = new Vec3();

  for (const m of meshes) {
    const bb = m.geometry?.getBoundingBox?.();
    if (!bb || !bb.min || !bb.max || !Number.isFinite(bb.min.x)) continue;
    m.updateWorldMatrix?.(true, false);
    _mMeshToRoot.multiplyMatrices(_invMat, m.matrixWorld);
    for (let ix = 0; ix < 2; ix++) {
      const x = ix ? bb.max.x : bb.min.x;
      for (let iy = 0; iy < 2; iy++) {
        const y = iy ? bb.max.y : bb.min.y;
        for (let iz = 0; iz < 2; iz++) {
          const z = iz ? bb.max.z : bb.min.z;
          pt.set(x, y, z).applyMatrix4(_mMeshToRoot);
          if (pt.x < minX) minX = pt.x;
          if (pt.y < minY) minY = pt.y;
          if (pt.z < minZ) minZ = pt.z;
          if (pt.x > maxX) maxX = pt.x;
          if (pt.y > maxY) maxY = pt.y;
          if (pt.z > maxZ) maxZ = pt.z;
        }
      }
    }
  }

  if (!Number.isFinite(minX)) return out.set(0, 0, 0);
  return out.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
}

export function computeModelAxisSpan(root, primaryMesh = null, axis = 'x') {
  const meshes = [];
  if (primaryMesh && isRigMesh(primaryMesh)) {
    meshes.push(primaryMesh);
  } else if (root) {
    if (isRigMesh(root)) meshes.push(root);
    else {
      const collected = collectRigMeshes(root);
      for (const m of collected) meshes.push(m);
    }
  }
  if (!meshes.length || !root) return 0;

  root.updateWorldMatrix?.(true, false);
  _invMat.copyInverse(root.matrixWorld);

  let minV = Infinity;
  let maxV = -Infinity;
  const pt = new Vec3();
  const ax = axis === 'y' || axis === 'z' ? axis : 'x';

  for (const m of meshes) {
    const bb = m.geometry?.getBoundingBox?.();
    if (!bb || !bb.min || !bb.max || !Number.isFinite(bb.min.x)) continue;
    m.updateWorldMatrix?.(true, false);
    _mMeshToRoot.multiplyMatrices(_invMat, m.matrixWorld);
    for (let ix = 0; ix < 2; ix++) {
      const x = ix ? bb.max.x : bb.min.x;
      for (let iy = 0; iy < 2; iy++) {
        const y = iy ? bb.max.y : bb.min.y;
        for (let iz = 0; iz < 2; iz++) {
          const z = iz ? bb.max.z : bb.min.z;
          pt.set(x, y, z).applyMatrix4(_mMeshToRoot);
          const v = pt[ax];
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
      }
    }
  }
  return Number.isFinite(minV) ? Math.abs(maxV - minV) : 0;
}

export function mirrorWorldPoint(root, worldPt, out = new Vec3(), opts = {}) {
  const axis = opts.axis === 'y' || opts.axis === 'z' ? opts.axis : 'x';
  const center = opts.center || (opts.useOrigin ? null : computeModelSymmetryCenter(root, opts.primaryMesh || null, _vSymCenter));
  const pivot = center ? center[axis] : 0;
  const local = worldToRootLocal(root, worldPt, _vC);
  local[axis] = 2 * pivot - local[axis];
  return rootLocalToWorld(root, local, out);
}

export function getMirrorCenterThreshold(root, primaryMesh = null, opts = {}) {
  const axis = opts.axis === 'y' || opts.axis === 'z' ? opts.axis : 'x';
  const span = computeModelAxisSpan(root, primaryMesh, axis);
  if (span > 0) {
    return Math.max(0.015, span * 0.028);
  }
  const m = primaryMesh || root;
  if (!m) return 0.025;
  const geo = primaryMesh?.geometry;
  if (geo) {
    const bb = geo.getBoundingBox?.();
    if (bb) {
      const spanA = Math.abs(bb.max[axis] - bb.min[axis]);
      return Math.max(0.015, spanA * 0.028);
    }
  }
  return 0.025;
}

export function isPointOnMirrorCenter(root, worldPt, primaryMesh = null, opts = {}) {
  if (!root) return true;
  const axis = opts.axis === 'y' || opts.axis === 'z' ? opts.axis : 'x';
  const center = opts.center || (opts.useOrigin ? null : computeModelSymmetryCenter(root, primaryMesh, _vSymCenter));
  const pivot = center ? center[axis] : 0;
  const local = worldToRootLocal(root, worldPt, _vC);
  return Math.abs(local[axis] - pivot) <= getMirrorCenterThreshold(root, primaryMesh, opts);
}

export function orientBoneWorld(bone, worldHead, worldTail) {
  const parent = bone.parent;
  if (parent) parent.updateWorldMatrix(true, false);
  const invParent = parent ? _invMat.copyInverse(parent.matrixWorld) : _invMat.identity();

  const lh = _vC.copy(worldHead).applyMatrix4(invParent);
  const lt = _vD.copy(worldTail).applyMatrix4(invParent);
  bone.position.copy(lh);

  const dx = lt.x - lh.x;
  const dy = lt.y - lh.y;
  const dz = lt.z - lh.z;
  const len = Math.hypot(dx, dy, dz);

  if (len > 1e-5) {
    _vA.set(dx / len, dy / len, dz / len);
    quatFromUnitVectors(_upY, _vA, bone.quaternion);
    bone.length = len;
  } else {
    bone.quaternion.identity();
    bone.length = 0;
  }
  bone.updateMatrixWorld(true, false);
  return bone;
}

export function setBoneWorldPosition(bone, worldPt, keepWorldRotation = false) {
  if (!bone || !worldPt) return bone;
  const parent = bone.parent;
  if (parent) parent.updateWorldMatrix(true, false);
  if (keepWorldRotation) {
    bone.updateWorldMatrix(true, false);
    bone.getWorldQuaternion(_qB);
  }
  const invParent = parent ? _invMat.copyInverse(parent.matrixWorld) : _invMat.identity();
  bone.position.copy(worldPt).applyMatrix4(invParent);
  if (keepWorldRotation) {
    if (parent) {
      parent.getWorldQuaternion(_qA);
      _qA.invert();
      bone.quaternion.copy(_qB).premultiply(_qA);
    } else {
      bone.quaternion.copy(_qB);
    }
  }
  bone.updateMatrixWorld(true, true);
  return bone;
}

export function getBoneTipWorld(bone, attach = 'tail', out = new Vec3()) {
  if (!bone) return out.set(0, 0, 0);
  bone.updateWorldMatrix(true, false);
  if (attach === 'head') return out.setFromMatrixPosition(bone.matrixWorld);
  if (bone.length > 1e-6) {
    return out.set(0, bone.length, 0).applyMatrix4(bone.matrixWorld);
  }
  return bone.getWorldTail(out);
}

export function pickRigSurface(camera, ndcX, ndcY, meshes, { magnet = false, occluders = null } = {}) {
  if (!camera || !meshes || !meshes.length) return null;
  const targets = [];
  const targetSet = new Set();
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i];
    if (!m || m.visible === false || !isNodeChainVisible(m) || targetSet.has(m)) continue;
    targetSet.add(m);
    targets.push(m);
  }
  if (!targets.length) return null;

  const pickList = targets.slice();
  if (occluders && occluders.length) {
    const seenOcc = new Set(targetSet);
    for (let i = 0; i < occluders.length; i++) {
      const m = occluders[i];
      if (!m || m.visible === false || seenOcc.has(m) || !isNodeChainVisible(m)) continue;
      seenOcc.add(m);
      pickList.push(m);
    }
  }

  _raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
  const hits = _raycaster.intersectObjects(pickList, false);
  if (!hits.length) return null;

  const first = hits[0];
  const hitMesh = first.object;
  if (!targetSet.has(hitMesh)) return null;
  const finalPoint = first.point.clone();

  if (magnet && hitMesh) {
    const mats = Array.isArray(hitMesh.material) ? hitMesh.material : [hitMesh.material];
    const prevSides = mats.map((m) => (m ? m.side : 'front'));
    const doubleHits = [];
    try {
      for (const m of mats) if (m) m.side = 'double';
      _raycaster.intersectObject(hitMesh, false, doubleHits);
    } finally {
      mats.forEach((m, i) => {
        if (m) m.side = prevSides[i];
      });
    }

    if (doubleHits.length >= 2) {
      const entry = doubleHits[0];
      let exit = null;
      for (let i = 1; i < doubleHits.length; i++) {
        if (doubleHits[i].distance > entry.distance + 1e-4) {
          exit = doubleHits[i];
          break;
        }
      }
      if (exit) {
        finalPoint.copy(entry.point).add(exit.point).multiplyScalar(0.5);
      }
    } else if (first.normal) {
      const n = first.normal;
      const inwardOrigin = first.point.clone().addScaledVector(n, -1e-3);
      const inwardDir = n.clone().multiplyScalar(-1);
      const prevRayOrigin = _raycaster.ray.origin.clone();
      const prevRayDir = _raycaster.ray.direction.clone();
      _raycaster.set(inwardOrigin, inwardDir);
      const backHits = [];
      const prevSides2 = mats.map((m) => (m ? m.side : 'front'));
      try {
        for (const m of mats) if (m) m.side = 'double';
        _raycaster.intersectObject(hitMesh, false, backHits);
      } finally {
        mats.forEach((m, i) => {
          if (m) m.side = prevSides2[i];
        });
        _raycaster.set(prevRayOrigin, prevRayDir);
      }
      if (backHits.length) {
        const bs = hitMesh.geometry?.getBoundingSphere?.();
        const maxThick = bs ? bs.radius * 2.2 * hitMesh.matrixWorld.getMaxScale() : 50;
        const exit = backHits.find((h) => h.distance > 1e-4 && h.distance <= maxThick);
        if (exit) {
          finalPoint.copy(first.point).add(exit.point).multiplyScalar(0.5);
        }
      }
    }
  }

  return {
    point: finalPoint,
    surfacePoint: first.point.clone(),
    normal: first.normal ? first.normal.clone() : new Vec3(0, 1, 0),
    mesh: hitMesh,
  };
}

export function projectScreenToWorldPlane(camera, ndcX, ndcY, planeOrigin, out = new Vec3()) {
  if (!camera || !planeOrigin) return out;
  camera.updateMatrixWorld(true, false);
  _raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
  const ce = camera.matrixWorld.elements;
  _vD.set(-ce[8], -ce[9], -ce[10]);
  const nLen = _vD.length();
  if (nLen > 1e-6) _vD.multiplyScalar(1 / nLen);
  else _vD.set(0, 0, -1);

  const rayDir = _raycaster.ray.direction;
  const rayOrig = _raycaster.ray.origin;
  const denom = rayDir.dot(_vD);
  if (Math.abs(denom) <= 1e-6) {
    return out.copy(planeOrigin);
  }
  const t = _vC.subVectors(planeOrigin, rayOrig).dot(_vD) / denom;
  if (!Number.isFinite(t) || (camera.fov !== undefined && t < 0)) {
    return out.copy(planeOrigin);
  }
  return out.copy(rayOrig).addScaledVector(rayDir, t);
}
