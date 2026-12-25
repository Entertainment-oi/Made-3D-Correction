import { Vec3 } from '../../../math/Vec3.js';
import { Quat } from '../../../math/Quat.js';
import { Mat4 } from '../../../math/Mat4.js';
import { DEG2RAD } from '../../../math/utils.js';
import { syncMeshSubsurf } from '../../SubdivisionSurface.js';
import { getActiveMirrorSideSteps, applyMirrorSideToPoint } from '../../modifiers.js';
import { resolveModifierObjectRef } from '../../subsurf/subsurfState.js';

const _tmpVec = new Vec3();
const _numRel = new Vec3();
const _numQx = new Quat();
const _numQy = new Quat();
const _numQz = new Quat();
const _numDq = new Quat();

export const meshEditorNumericMethods = {
  getSelectionCentroidLocal(out = new Vec3()) {
    const base = this.baseMesh;
    if (!base) return null;
    const selVerts = base.getSelectedVertexIndices(this.selectionMode, this.getActiveSelectionSet());
    if (!selVerts.size) return null;
    out.set(0, 0, 0);
    for (const vi of selVerts) {
      const v = base.verts[vi];
      if (!v) continue;
      out.x += v.x;
      out.y += v.y;
      out.z += v.z;
    }
    out.multiplyScalar(1 / selVerts.size);
    return out;
  },
  resetNumericSession() {
    this._numericSession = null;
    return this;
  },
  _getNumericSelectionSignature() {
    const base = this.baseMesh;
    if (!this.mesh || !base) return '';
    const sel = this.getActiveSelectionSet();
    if (!sel || !sel.size) return '';
    const ids = Array.from(sel).sort((a, b) => a - b);
    return `${this.mesh.id}:${this.selectionMode}:${this.space}:${ids.join(',')}`;
  },
  _ensureNumericSession(mode) {
    const sig = this._getNumericSelectionSignature();
    if (!sig) {
      this._numericSession = null;
      return null;
    }
    const existing = this._numericSession;
    if (existing && existing.sig === sig && existing.mode === mode) {
      return existing;
    }
    const base = this.baseMesh;
    const mesh = this.mesh;
    if (!base || !mesh) return null;
    const selVerts = base.getSelectedVertexIndices(this.selectionMode, this.getActiveSelectionSet());
    if (!selVerts.size) return null;

    mesh.updateWorldMatrix(true, false);
    const matWorld = mesh.matrixWorld.clone();
    const invWorld = new Mat4().copyInverse(matWorld);
    const P0 = this._getSelectionCentroidWorld(new Vec3());
    if (!P0) return null;
    const rawAx = this.getGizmoAxes();
    const ax = {
      x: rawAx.x.clone().normalize(),
      y: rawAx.y.clone().normalize(),
      z: rawAx.z.clone().normalize(),
    };
    const startWorld = new Map();
    for (const vi of selVerts) {
      const v = base.verts[vi];
      if (!v) continue;
      startWorld.set(vi, new Vec3(v.x, v.y, v.z).applyMatrix4(matWorld));
    }

    this._numericSession = {
      sig,
      mode,
      matWorld,
      invWorld,
      P0,
      ax,
      startWorld,
      rotDeg: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    };
    return this._numericSession;
  },
  getSelectionNumericRotateDeg() {
    const sig = this._getNumericSelectionSignature();
    const s = this._numericSession;
    if (s && sig && s.sig === sig && s.mode === 'rotate') {
      return { x: s.rotDeg.x, y: s.rotDeg.y, z: s.rotDeg.z };
    }
    return { x: 0, y: 0, z: 0 };
  },
  getSelectionNumericScale() {
    const sig = this._getNumericSelectionSignature();
    const s = this._numericSession;
    if (s && sig && s.sig === sig && s.mode === 'scale') {
      return { x: s.scale.x, y: s.scale.y, z: s.scale.z };
    }
    return { x: 1, y: 1, z: 1 };
  },
  setSelectionNumericRotateAxis(axis, degValue) {
    if (axis !== 'x' && axis !== 'y' && axis !== 'z') return false;
    const deg = Number(degValue);
    if (!Number.isFinite(deg)) return false;
    const s = this._ensureNumericSession('rotate');
    if (!s) return false;
    const base = this.baseMesh;
    const mesh = this.mesh;
    if (!base || !mesh) return false;
    s.rotDeg[axis] = deg;

    const qx = _numQx.setFromAxisAngle(s.ax.x, s.rotDeg.x * DEG2RAD);
    const qy = _numQy.setFromAxisAngle(s.ax.y, s.rotDeg.y * DEG2RAD);
    const qz = _numQz.setFromAxisAngle(s.ax.z, s.rotDeg.z * DEG2RAD);
    const dq = _numDq.copy(qz).multiply(qy).multiply(qx).normalize();

    for (const [vi, w0] of s.startWorld.entries()) {
      const v = base.verts[vi];
      if (!v) continue;
      _tmpVec.copy(w0).sub(s.P0).applyQuaternion(dq).add(s.P0).applyMatrix4(s.invWorld);
      v.x = _tmpVec.x;
      v.y = _tmpVec.y;
      v.z = _tmpVec.z;
    }
    base.invalidateTopology();
    syncMeshSubsurf(mesh);
    return true;
  },
  setSelectionNumericScaleAxis(axis, scaleValue) {
    if (axis !== 'x' && axis !== 'y' && axis !== 'z') return false;
    const raw = Number(scaleValue);
    if (!Number.isFinite(raw)) return false;
    const s = this._ensureNumericSession('scale');
    if (!s) return false;
    const base = this.baseMesh;
    const mesh = this.mesh;
    if (!base || !mesh) return false;
    const safe = Math.abs(raw) < 1e-4 ? (raw < 0 ? -1e-4 : 1e-4) : raw;
    s.scale[axis] = safe;

    const sx = s.scale.x;
    const sy = s.scale.y;
    const sz = s.scale.z;

    for (const [vi, w0] of s.startWorld.entries()) {
      const v = base.verts[vi];
      if (!v) continue;
      const rel = _numRel.copy(w0).sub(s.P0);
      const cx = rel.dot(s.ax.x) * sx;
      const cy = rel.dot(s.ax.y) * sy;
      const cz = rel.dot(s.ax.z) * sz;
      _tmpVec
        .copy(s.P0)
        .addScaledVector(s.ax.x, cx)
        .addScaledVector(s.ax.y, cy)
        .addScaledVector(s.ax.z, cz)
        .applyMatrix4(s.invWorld);
      v.x = _tmpVec.x;
      v.y = _tmpVec.y;
      v.z = _tmpVec.z;
    }
    base.invalidateTopology();
    syncMeshSubsurf(mesh);
    return true;
  },
  translateSelectionLocal(dx = 0, dy = 0, dz = 0) {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return false;
    const selVerts = base.getSelectedVertexIndices(this.selectionMode, this.getActiveSelectionSet());
    if (!selVerts.size) return false;
    this.resetNumericSession();
    for (const vi of selVerts) {
      const v = base.verts[vi];
      if (!v) continue;
      v.x += dx;
      v.y += dy;
      v.z += dz;
    }
    base.invalidateTopology();
    syncMeshSubsurf(mesh);
    return true;
  },
  setSelectionCentroidAxis(axis, value) {
    if (axis !== 'x' && axis !== 'y' && axis !== 'z') return false;
    const val = Number(value);
    if (!Number.isFinite(val)) return false;
    const c = this.getSelectionCentroidLocal(_tmpVec);
    if (!c) return false;
    const delta = val - c[axis];
    return this.translateSelectionLocal(
      axis === 'x' ? delta : 0,
      axis === 'y' ? delta : 0,
      axis === 'z' ? delta : 0
    );
  },
  _getSelectionCentroidWorld(out = new Vec3()) {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return null;
    const selVerts = base.getSelectedVertexIndices(this.selectionMode, this.getActiveSelectionSet());
    if (!selVerts.size) return null;
    const sideSteps = getActiveMirrorSideSteps(mesh, base, this._activeMirrorSideId, resolveModifierObjectRef);
    mesh.updateWorldMatrix(true, false);
    out.set(0, 0, 0);
    for (const vi of selVerts) {
      const v = base.verts[vi];
      if (sideSteps) {
        const rv = applyMirrorSideToPoint(v, sideSteps);
        _tmpVec.set(rv.x, rv.y, rv.z).applyMatrix4(mesh.matrixWorld);
      } else {
        _tmpVec.set(v.x, v.y, v.z).applyMatrix4(mesh.matrixWorld);
      }
      out.add(_tmpVec);
    }
    out.multiplyScalar(1 / selVerts.size);
    return out;
  },
  _localDirToWorld(lx, ly, lz, out = new Vec3()) {
    const e = this.mesh.matrixWorld.elements;
    out.set(
      e[0] * lx + e[4] * ly + e[8] * lz,
      e[1] * lx + e[5] * ly + e[9] * lz,
      e[2] * lx + e[6] * ly + e[10] * lz
    );
    const len = out.length();
    return len > 1e-8 ? out.multiplyScalar(1 / len) : null;
  },
  _localNormalToWorld(lx, ly, lz, out = new Vec3()) {
    const m = this._normalMat3;
    out.set(
      m[0] * lx + m[3] * ly + m[6] * lz,
      m[1] * lx + m[4] * ly + m[7] * lz,
      m[2] * lx + m[5] * ly + m[8] * lz
    );
    const len = out.length();
    return len > 1e-8 ? out.multiplyScalar(1 / len) : null;
  },
};
