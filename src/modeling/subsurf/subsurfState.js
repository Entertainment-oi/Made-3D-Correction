import { BufferAttribute } from '../../geometry/BufferAttribute.js';
import { EditableMesh } from '../EditableMesh.js';
import {
  MAX_SUBSURF_FACES,
  catmullClark,
  estimateCatmullClarkFaces,
  getMaxAllowedSubsurfLevel,
} from './catmullClark.js';
import {
  createModifier,
  cloneModifiersArray,
  getModifiersSignature,
  evaluateModifierStack,
  hasAnimatedModifiers,
  hasObjectDependentModifiers,
  getMirrorRefFrame,
  cutEditableMeshHalf,
} from '../modifiers.js';
import { applyWeightedNormalsToGeometry } from '../modifierOps.js';

let _modifierObjectResolver = null;
let _modifierTimelineTime = 0;

export function registerModifierObjectResolver(fn) {
  _modifierObjectResolver = typeof fn === 'function' ? fn : null;
}

export function resolveModifierObjectRef(targetId) {
  if (!targetId || !_modifierObjectResolver) return null;
  try {
    return _modifierObjectResolver(targetId) || null;
  } catch {
    return null;
  }
}

export function setModifierTimelineTime(timeSec) {
  if (Number.isFinite(timeSec)) _modifierTimelineTime = timeSec;
}

export function getModifierTimelineTime() {
  return _modifierTimelineTime;
}

function hasRenderDifference(modifiers) {
  if (!Array.isArray(modifiers)) return false;
  return modifiers.some((m) => {
    if (!m) return false;
    if ((m.renderEnabled !== false) !== (m.enabled !== false)) return true;
    if ((m.type === 'subsurf' || m.type === 'multires') && m.renderEnabled !== false) {
      const p = m.params || {};
      return (p.renderLevel ?? p.level ?? 1) !== (p.level ?? 1);
    }
    return false;
  });
}

export function syncAnimatedModifiers(scene, timeSec) {
  if (Number.isFinite(timeSec)) _modifierTimelineTime = timeSec;
  if (!scene || typeof scene.traverse !== 'function') return 0;
  let updated = 0;
  scene.traverse((obj) => {
    if (!obj?.isMesh || !obj._subsurf?.baseMesh) return;
    if (!hasAnimatedModifiers(obj._modifiers)) return;
    syncMeshSubsurf(obj, { time: _modifierTimelineTime });
    updated++;
  });
  return updated;
}

function getTransformSig(obj) {
  if (!obj) return '';
  const p = obj.position || { x: 0, y: 0, z: 0 };
  const r = obj.rotation || { x: 0, y: 0, z: 0 };
  const s = obj.scale || { x: 1, y: 1, z: 1 };
  return `${(Number(p.x) || 0).toFixed(4)},${(Number(p.y) || 0).toFixed(4)},${(Number(p.z) || 0).toFixed(4)}|${(Number(r.x) || 0).toFixed(4)},${(Number(r.y) || 0).toFixed(4)},${(Number(r.z) || 0).toFixed(4)}|${(Number(s.x) || 0).toFixed(4)},${(Number(s.y) || 0).toFixed(4)},${(Number(s.z) || 0).toFixed(4)}`;
}

function getObjectDepsSignature(hostMesh) {
  const mods = hostMesh?._modifiers;
  if (!Array.isArray(mods)) return '';
  const parts = [getTransformSig(hostMesh)];
  for (let i = 0; i < mods.length; i++) {
    const m = mods[i];
    if (!m || m.enabled === false) continue;
    const p = m.params || {};
    const refs = [
      p.mirrorObject,
      p.objectOffset,
      p.originObject,
      p.axisObject,
      p.controlObject,
      p.targetObject,
    ];
    let hasRef = false;
    for (let r = 0; r < refs.length; r++) {
      const refId = refs[r];
      if (!refId) continue;
      hasRef = true;
      parts.push(`${m.id}:${refId}:${getTransformSig(resolveModifierObjectRef(refId))}`);
    }
    if (!hasRef && m.type === 'mirror' && p.useWorldOrigin) {
      parts.push(`${m.id}:world`);
    }
  }
  return parts.join(';');
}

export function syncObjectDependentModifiers(scene, { isEditMode = false } = {}) {
  if (!scene || typeof scene.traverse !== 'function') return 0;
  let updated = 0;
  scene.traverse((obj) => {
    if (!obj?.isMesh || !obj._subsurf?.baseMesh) return;
    if (!hasObjectDependentModifiers(obj._modifiers)) return;
    const sig = getObjectDepsSignature(obj);
    if (obj._modifierObjDepsSig === sig) return;
    obj._modifierObjDepsSig = sig;
    syncMeshSubsurf(obj, { isEditMode });
    updated++;
  });
  return updated;
}

export function evaluateSceneModifiersForRender(scene) {
  const saved = [];
  if (!scene || typeof scene.traverse !== 'function') return saved;
  scene.traverse((obj) => {
    if (!obj?.isMesh || !obj._subsurf?.baseMesh || !Array.isArray(obj._modifiers) || !obj._modifiers.length) return;
    if (!hasRenderDifference(obj._modifiers)) return;
    const prevGeo = obj.geometry;
    const prevWarnings = Array.isArray(obj._modifierWarnings) ? obj._modifierWarnings.slice() : [];
    const sub = obj._subsurf;
    const res = evaluateModifierStack(sub.baseMesh, obj._modifiers, {
      flatShadingDefault: !sub.smoothShading,
      isRender: true,
      time: _modifierTimelineTime,
      resolveObject: _modifierObjectResolver,
      hostObject: obj,
    });
    const renderGeo = res.mesh.toGeometry({ flatShading: res.flatShading });
    if (res.weightedNormalParams) applyWeightedNormalsToGeometry(renderGeo, res.weightedNormalParams);
    preserveMorphAttributes(prevGeo, renderGeo);
    renderGeo._isGeneratedSubsurf = true;
    if (typeof obj.setGeometry === 'function') obj.setGeometry(renderGeo);
    else obj.geometry = renderGeo;
    saved.push({ mesh: obj, prevGeo, renderGeo, prevWarnings });
  });
  return saved;
}

export function restoreSceneModifiersAfterRender(saved) {
  if (!Array.isArray(saved) || !saved.length) return;
  for (const item of saved) {
    const { mesh, prevGeo, renderGeo, prevWarnings } = item;
    if (!mesh) continue;
    if (typeof mesh.setGeometry === 'function') mesh.setGeometry(prevGeo);
    else mesh.geometry = prevGeo;
    mesh._modifierWarnings = prevWarnings;
    if (renderGeo && renderGeo !== prevGeo && typeof renderGeo.dispose === 'function') {
      renderGeo.dispose();
    }
  }
}

export function canIncrementSubsurf(mesh) {
  if (!isSubsurfSupported(mesh)) return false;
  const mod = mesh._subsurf;
  if (!mod || !mod.baseMesh) {
    const geo = mesh.geometry;
    const triCount = geo?.index
      ? Math.floor(geo.index.count / 3)
      : Math.floor((geo?.attributes?.position?.count || 0) / 3);
    if (triCount <= 0) return false;
    if (triCount * 2 > MAX_SUBSURF_FACES) return false;
    if (triCount * 3 <= MAX_SUBSURF_FACES) return true;
    if (geo?._modifiedBySculpt && triCount > 24000) return false;
    const est = EditableMesh.fromGeometry(geo, { reconstructQuads: triCount <= 24000 });
    return estimateCatmullClarkFaces(est, 1) <= MAX_SUBSURF_FACES;
  }
  const nextLevel = (mod.level | 0) + 1;
  return estimateCatmullClarkFaces(mod.baseMesh, nextLevel) <= MAX_SUBSURF_FACES;
}

export function getMeshSubsurf(mesh) {
  return mesh && mesh._subsurf ? mesh._subsurf : null;
}

export function isSubsurfSupported(mesh) {
  return Boolean(
    mesh &&
    mesh.isMesh &&
    !mesh.isInstancedMesh &&
    !mesh.isSkinnedMesh &&
    !(mesh.isHelper?.() || mesh.isGridHelper || mesh.isCameraHelper || mesh.isSkeletonHelper) &&
    (typeof mesh.isPickable === 'function' ? mesh.isPickable() : true) &&
    mesh.geometry?.attributes?.position
  );
}

export function isUntouchedDefaultSubsurf(mesh) {
  if (Array.isArray(mesh?._modifiers) && mesh._modifiers.length > 0) return false;
  const mod = mesh?._subsurf;
  if (!mod || !mod._untouched) return false;
  return (
    (mod.level | 0) === 0 &&
    Math.abs((mod.smoothness ?? 1) - 1) <= 1e-6 &&
    mod.smoothShading === true &&
    mod.showCage === true &&
    !mod.alwaysShowCage &&
    !mesh.geometry?._isGeneratedSubsurf
  );
}

export function markSubsurfTouched(mesh) {
  if (mesh?._subsurf && mesh._subsurf._untouched) {
    mesh._subsurf._untouched = false;
  }
}

export function syncEditableBaseFromGeometry(mesh) {
  if (!isSubsurfSupported(mesh)) return null;
  const geo = mesh.geometry;
  const triCount = geo?.index
    ? Math.floor(geo.index.count / 3)
    : Math.floor((geo?.attributes?.position?.count || 0) / 3);
  const skipQuadMerge = triCount > 24000;
  const nextBase = EditableMesh.fromGeometry(geo, { reconstructQuads: !skipQuadMerge });
  if (!mesh._subsurf) {
    mesh._subsurf = {
      level: 0,
      smoothness: 1,
      smoothShading: true,
      showCage: true,
      alwaysShowCage: false,
      baseMesh: nextBase,
      _untouched: false,
    };
  } else {
    mesh._subsurf.baseMesh = nextBase;
    mesh._subsurf.level = 0;
    mesh._subsurf._untouched = false;
    if (mesh._subsurf.alwaysShowCage === undefined) mesh._subsurf.alwaysShowCage = false;
    if (mesh._subsurf.smoothness === undefined) mesh._subsurf.smoothness = 1;
  }
  mesh._subsurfDirtyFromGeometry = false;
  if (mesh.geometry) {
    mesh.geometry._modifiedBySculpt = false;
    mesh.geometry._isGeneratedSubsurf = false;
  }
  return mesh._subsurf;
}

export function ensureEditableBase(mesh) {
  if (!isSubsurfSupported(mesh)) return null;
  const geo = mesh.geometry;
  const triCount = geo?.index
    ? Math.floor(geo.index.count / 3)
    : Math.floor((geo?.attributes?.position?.count || 0) / 3);
  const reconstructQuads = triCount <= 24000;
  if (!mesh._subsurf) {
    const baseMesh = EditableMesh.fromGeometry(geo, { reconstructQuads });
    mesh._subsurf = {
      level: 0,
      smoothness: 1,
      smoothShading: true,
      showCage: true,
      alwaysShowCage: false,
      baseMesh,
      _untouched: true,
    };
    mesh._subsurfDirtyFromGeometry = false;
    if (mesh.geometry) mesh.geometry._modifiedBySculpt = false;
  } else if (
    mesh._subsurfDirtyFromGeometry ||
    (mesh.geometry && mesh.geometry._modifiedBySculpt && !mesh.geometry._isGeneratedSubsurf)
  ) {
    return syncEditableBaseFromGeometry(mesh);
  } else {
    if (!mesh._subsurf.baseMesh) {
      mesh._subsurf.baseMesh = EditableMesh.fromGeometry(geo, { reconstructQuads });
    }
    if (mesh._subsurf.alwaysShowCage === undefined) {
      mesh._subsurf.alwaysShowCage = false;
    }
    if (mesh._subsurf.smoothness === undefined) {
      mesh._subsurf.smoothness = 1;
    }
  }
  return mesh._subsurf;
}

function preserveMorphAttributes(prevGeo, nextGeo) {
  if (!prevGeo || !nextGeo || prevGeo === nextGeo) return;
  const prevMorphPos = prevGeo.morphAttributes?.position;
  if (!Array.isArray(prevMorphPos) || !prevMorphPos.length) return;
  if (Array.isArray(nextGeo.morphAttributes?.position) && nextGeo.morphAttributes.position.length > 0) return;

  const prevPos = prevGeo.attributes?.position?.array;
  const nextPos = nextGeo.attributes?.position?.array;
  if (!prevPos || !nextPos || !nextPos.length) return;

  const prevMorphNor = Array.isArray(prevGeo.morphAttributes?.normal) ? prevGeo.morphAttributes.normal : [];
  nextGeo.morphTargetsRelative = prevGeo.morphTargetsRelative !== false;

  // Camino rápido: misma longitud y correspondencia directa por índice (subsurf→subsurf o undo/redo de movimiento)
  const sameLength = prevPos.length === nextPos.length;
  let directCopy = false;
  if (sameLength && prevGeo._isGeneratedSubsurf && nextGeo._isGeneratedSubsurf) {
    directCopy = true;
  } else if (sameLength) {
    const prevCount = Math.floor(prevPos.length / 3);
    const step = Math.max(1, Math.floor(prevCount / 48));
    let exactHits = 0;
    let totalChecks = 0;
    for (let i = 0; i < prevCount; i += step) {
      const i3 = i * 3;
      const dx = prevPos[i3] - nextPos[i3];
      const dy = prevPos[i3 + 1] - nextPos[i3 + 1];
      const dz = prevPos[i3 + 2] - nextPos[i3 + 2];
      if (dx * dx + dy * dy + dz * dz < 1e-6) exactHits++;
      totalChecks++;
    }
    directCopy = totalChecks > 0 && exactHits / totalChecks >= 0.75;
  }

  if (directCopy) {
    nextGeo.morphAttributes = {
      position: prevMorphPos.map((a) => new BufferAttribute(a.array.slice(), a.itemSize || 3)),
      normal: prevMorphNor.map((a) => new BufferAttribute(a.array.slice(), a.itemSize || 3)),
    };
    return;
  }

  // Remapeo espacial O(N) cuando cambia el orden o la cantidad de vértices
  const prevCount = Math.floor(prevPos.length / 3);
  const nextCount = Math.floor(nextPos.length / 3);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < prevCount; i++) {
    const o = i * 3;
    const x = prevPos[o], y = prevPos[o + 1], z = prevPos[o + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const span = Math.max(1e-3, maxX - minX, maxY - minY, maxZ - minZ);
  const cellSize = Math.max(1e-4, span * 0.08);
  const invCell = 1 / cellSize;
  const maxDistSq = Math.pow(span * 0.08, 2);

  const grid = new Map();
  for (let i = 0; i < prevCount; i++) {
    const o = i * 3;
    const key = `${Math.floor(prevPos[o] * invCell)},${Math.floor(prevPos[o + 1] * invCell)},${Math.floor(prevPos[o + 2] * invCell)}`;
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = [];
      grid.set(key, bucket);
    }
    bucket.push(i);
  }

  const mapped = new Int32Array(nextCount);
  mapped.fill(-1);
  for (let j = 0; j < nextCount; j++) {
    const j3 = j * 3;
    const x = nextPos[j3], y = nextPos[j3 + 1], z = nextPos[j3 + 2];
    const cx = Math.floor(x * invCell);
    const cy = Math.floor(y * invCell);
    const cz = Math.floor(z * invCell);
    let best = -1;
    let bestD2 = maxDistSq;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!bucket) continue;
          for (let b = 0; b < bucket.length; b++) {
            const idx = bucket[b];
            const o = idx * 3;
            const ex = prevPos[o] - x;
            const ey = prevPos[o + 1] - y;
            const ez = prevPos[o + 2] - z;
            const d2 = ex * ex + ey * ey + ez * ez;
            if (d2 < bestD2) {
              bestD2 = d2;
              best = idx;
            }
          }
        }
      }
    }
    if (best < 0 && sameLength) {
      best = j;
    }
    mapped[j] = best;
  }

  const nextMorphPos = prevMorphPos.map((attr) => {
    const src = attr.array;
    const dst = new Float32Array(nextCount * 3);
    for (let j = 0; j < nextCount; j++) {
      const m = mapped[j];
      if (m < 0 || m * 3 + 2 >= src.length) continue;
      const d3 = j * 3;
      const s3 = m * 3;
      dst[d3] = src[s3];
      dst[d3 + 1] = src[s3 + 1];
      dst[d3 + 2] = src[s3 + 2];
    }
    return new BufferAttribute(dst, attr.itemSize || 3);
  });

  const nextMorphNor = prevMorphNor.map((attr) => {
    const src = attr.array;
    const dst = new Float32Array(nextCount * 3);
    for (let j = 0; j < nextCount; j++) {
      const m = mapped[j];
      if (m < 0 || m * 3 + 2 >= src.length) continue;
      const d3 = j * 3;
      const s3 = m * 3;
      dst[d3] = src[s3];
      dst[d3 + 1] = src[s3 + 1];
      dst[d3 + 2] = src[s3 + 2];
    }
    return new BufferAttribute(dst, attr.itemSize || 3);
  });

  nextGeo.morphAttributes = {
    position: nextMorphPos,
    normal: nextMorphNor,
  };
}

function assignMeshGeometry(mesh, nextGeo) {
  const prevGeo = mesh.geometry;
  preserveMorphAttributes(prevGeo, nextGeo);
  nextGeo._isGeneratedSubsurf = true;
  if (typeof mesh.setGeometry === 'function') mesh.setGeometry(nextGeo);
  else mesh.geometry = nextGeo;
  if (prevGeo && prevGeo !== nextGeo && prevGeo._isGeneratedSubsurf && typeof prevGeo.dispose === 'function') {
    prevGeo.dispose();
  }
}

/**
 * Reconstruye la geometría visible a partir de la jaula base `baseMesh` y la pila de modificadores.
 */
export function syncMeshSubsurf(mesh, opts = {}) {
  const mod = mesh?._subsurf;
  if (!mod || !mod.baseMesh) return null;
  mod._untouched = false;
  const stack = Array.isArray(mesh._modifiers) ? mesh._modifiers : null;
  if (stack && stack.length > 0) {
    const res = evaluateModifierStack(mod.baseMesh, stack, {
      flatShadingDefault: !mod.smoothShading,
      isRender: Boolean(opts.isRender),
      isEditMode: Boolean(opts.isEditMode),
      time: opts.time !== undefined ? opts.time : _modifierTimelineTime,
      resolveObject: opts.resolveObject !== undefined ? opts.resolveObject : _modifierObjectResolver,
      hostObject: mesh,
    });
    const nextGeo = res.mesh.toGeometry({ flatShading: res.flatShading });
    if (res.weightedNormalParams) {
      applyWeightedNormalsToGeometry(nextGeo, res.weightedNormalParams);
    }
    mesh._modifierWarnings = res.warnings;
    assignMeshGeometry(mesh, nextGeo);
    return nextGeo;
  }
  mesh._modifierWarnings = [];
  const smoothness = mod.smoothness !== undefined ? Math.max(0, Math.min(1, Number(mod.smoothness))) : 1;
  const subdiv = mod.level > 0 ? catmullClark(mod.baseMesh, mod.level, MAX_SUBSURF_FACES, smoothness) : mod.baseMesh;
  const flatShading = !mod.smoothShading;
  const nextGeo = subdiv.toGeometry({ flatShading });
  assignMeshGeometry(mesh, nextGeo);
  return nextGeo;
}

export function getMeshModifiers(mesh) {
  return Array.isArray(mesh?._modifiers) ? mesh._modifiers : [];
}

function ensureModifierBase(mesh) {
  const mod = ensureEditableBase(mesh);
  if (!mod) return null;
  mod._untouched = false;
  if (!Array.isArray(mesh._modifiers)) {
    mesh._modifiers = [];
  }
  return mod;
}

export function addMeshModifier(mesh, type, overrides = {}) {
  if (!isSubsurfSupported(mesh)) return null;
  const sub = ensureModifierBase(mesh);
  if (!sub) return null;
  let mergedOverrides = overrides || {};
  if (type === 'subsurf' && !Object.keys(mergedOverrides).length && (sub.level | 0) > 0) {
    mergedOverrides = {
      level: sub.level | 0,
      smoothness: sub.smoothness ?? 1,
      smoothShading: sub.smoothShading !== false,
    };
    sub.level = 0;
  }
  const entry = createModifier(type, mergedOverrides);
  mesh._modifiers.push(entry);
  syncMeshSubsurf(mesh);
  return entry;
}

export function removeMeshModifier(mesh, modId) {
  if (!mesh || !Array.isArray(mesh._modifiers)) return false;
  const idx = mesh._modifiers.findIndex((m) => m.id === modId);
  if (idx < 0) return false;
  mesh._modifiers.splice(idx, 1);
  if (mesh._subsurf?.baseMesh) syncMeshSubsurf(mesh);
  return true;
}

export function moveMeshModifier(mesh, modId, delta) {
  if (!mesh || !Array.isArray(mesh._modifiers)) return false;
  const idx = mesh._modifiers.findIndex((m) => m.id === modId);
  if (idx < 0) return false;
  const target = idx + (delta > 0 ? 1 : -1);
  if (target < 0 || target >= mesh._modifiers.length) return false;
  const [item] = mesh._modifiers.splice(idx, 1);
  mesh._modifiers.splice(target, 0, item);
  if (mesh._subsurf?.baseMesh) syncMeshSubsurf(mesh);
  return true;
}

export function moveMeshModifierTo(mesh, modId, targetIndex) {
  if (!mesh || !Array.isArray(mesh._modifiers)) return false;
  const idx = mesh._modifiers.findIndex((m) => m.id === modId);
  if (idx < 0) return false;
  const clamped = Math.max(0, Math.min(mesh._modifiers.length - 1, targetIndex | 0));
  if (clamped === idx) return false;
  const [item] = mesh._modifiers.splice(idx, 1);
  mesh._modifiers.splice(clamped, 0, item);
  if (mesh._subsurf?.baseMesh) syncMeshSubsurf(mesh);
  return true;
}

export function renameMeshModifier(mesh, modId, name) {
  if (!mesh || !Array.isArray(mesh._modifiers)) return false;
  const entry = mesh._modifiers.find((m) => m.id === modId);
  if (!entry) return false;
  const trimmed = String(name || '').trim();
  if (!trimmed) return false;
  entry.name = trimmed;
  return true;
}

export function resetMeshModifier(mesh, modId) {
  if (!mesh || !Array.isArray(mesh._modifiers)) return false;
  const idx = mesh._modifiers.findIndex((m) => m.id === modId);
  if (idx < 0) return false;
  const src = mesh._modifiers[idx];
  const fresh = createModifier(src.type, {
    id: src.id,
    name: src.name,
    enabled: src.enabled !== false,
    renderEnabled: src.renderEnabled !== false,
    showInEdit: src.showInEdit !== false,
    showOnCage: Boolean(src.showOnCage),
    collapsed: Boolean(src.collapsed),
  });
  mesh._modifiers[idx] = fresh;
  if (mesh._subsurf?.baseMesh) syncMeshSubsurf(mesh);
  return true;
}

export function setMeshModifierFlag(mesh, modId, flag, value) {
  if (!mesh || !Array.isArray(mesh._modifiers)) return false;
  const entry = mesh._modifiers.find((m) => m.id === modId);
  if (!entry) return false;
  if (!['enabled', 'renderEnabled', 'showInEdit', 'showOnCage', 'collapsed'].includes(flag)) return false;
  entry[flag] = Boolean(value);
  if ((flag === 'enabled' || flag === 'renderEnabled') && mesh._subsurf?.baseMesh) {
    syncMeshSubsurf(mesh);
  }
  return entry[flag];
}

export function duplicateMeshModifier(mesh, modId) {
  if (!mesh || !Array.isArray(mesh._modifiers)) return null;
  const idx = mesh._modifiers.findIndex((m) => m.id === modId);
  if (idx < 0) return null;
  const src = mesh._modifiers[idx];
  const copy = createModifier(src.type, {
    name: `${src.name} (Copia)`,
    enabled: src.enabled !== false,
    renderEnabled: src.renderEnabled !== false,
    showInEdit: src.showInEdit !== false,
    showOnCage: Boolean(src.showOnCage),
    collapsed: Boolean(src.collapsed),
    ...(src.params || {}),
  });
  mesh._modifiers.splice(idx + 1, 0, copy);
  if (mesh._subsurf?.baseMesh) syncMeshSubsurf(mesh);
  return copy;
}

export function updateMeshModifier(mesh, modId, paramPatch = {}, { sync = true } = {}) {
  if (!mesh || !Array.isArray(mesh._modifiers)) return null;
  const entry = mesh._modifiers.find((m) => m.id === modId);
  if (!entry) return null;
  Object.assign(entry.params, paramPatch);
  if (sync && mesh._subsurf?.baseMesh) syncMeshSubsurf(mesh);
  return entry;
}

export function toggleMeshModifier(mesh, modId, enabled) {
  if (!mesh || !Array.isArray(mesh._modifiers)) return false;
  const entry = mesh._modifiers.find((m) => m.id === modId);
  if (!entry) return false;
  entry.enabled = enabled !== undefined ? Boolean(enabled) : !entry.enabled;
  if (mesh._subsurf?.baseMesh) syncMeshSubsurf(mesh);
  return entry.enabled;
}

export function cutMeshHalfForMirror(mesh, modId, axis = 'x', keepNegative = false) {
  if (!mesh || !Array.isArray(mesh._modifiers) || !mesh._subsurf?.baseMesh) return false;
  const entry = mesh._modifiers.find((m) => m.id === modId && m.type === 'mirror');
  if (!entry) return false;
  const p = entry.params || {};
  const refFrame = getMirrorRefFrame(p, mesh, _modifierObjectResolver);
  const thresh = Math.max(0.005, Number(p.mergeDistance ?? 0.01));
  const halved = cutEditableMeshHalf(mesh._subsurf.baseMesh, axis, keepNegative, thresh, refFrame);
  if (!halved.faces.length) return false;
  mesh._subsurf.baseMesh = halved;
  mesh._subsurf._untouched = false;
  const upper = axis.toUpperCase();
  p[`axis${upper}`] = true;
  p[`bisect${upper}`] = false;
  p.merge = true;
  mesh._modifierObjDepsSig = getObjectDepsSignature(mesh);
  syncMeshSubsurf(mesh);
  return true;
}

export function applyMeshModifier(mesh, modId) {
  if (!mesh || !Array.isArray(mesh._modifiers) || !mesh._subsurf?.baseMesh) return false;
  const idx = mesh._modifiers.findIndex((m) => m.id === modId);
  if (idx < 0) return false;
  const sub = mesh._subsurf;
  sub._untouched = false;
  const res = evaluateModifierStack(sub.baseMesh, mesh._modifiers, {
    upToIndex: idx,
    flatShadingDefault: !sub.smoothShading,
    time: _modifierTimelineTime,
    resolveObject: _modifierObjectResolver,
    hostObject: mesh,
  });
  sub.baseMesh = res.mesh;
  mesh._modifiers.splice(0, idx + 1);
  if (mesh._modifiers.length === 0) sub.level = 0;
  syncMeshSubsurf(mesh);
  return true;
}

export function applyAllMeshModifiers(mesh) {
  if (!mesh || !Array.isArray(mesh._modifiers) || !mesh._modifiers.length || !mesh._subsurf?.baseMesh) {
    return false;
  }
  const sub = mesh._subsurf;
  sub._untouched = false;
  const res = evaluateModifierStack(sub.baseMesh, mesh._modifiers, {
    flatShadingDefault: !sub.smoothShading,
    time: _modifierTimelineTime,
    resolveObject: _modifierObjectResolver,
    hostObject: mesh,
  });
  sub.baseMesh = res.mesh;
  sub.level = 0;
  mesh._modifiers = [];
  syncMeshSubsurf(mesh);
  return true;
}

/**
 * Configura el modificador de Subdivisión Suave (alisado no destructivo) en un Mesh.
 */
export function setMeshSubsurf(mesh, options = {}) {
  if (!isSubsurfSupported(mesh)) return null;
  const mod = ensureEditableBase(mesh);
  if (!mod) return null;
  mod._untouched = false;

  if (options.baseMesh) {
    mod.baseMesh = options.baseMesh;
    mesh._subsurfDirtyFromGeometry = false;
    if (mesh.geometry) mesh.geometry._modifiedBySculpt = false;
  }
  if (options.level !== undefined) {
    const maxLv = Math.max(mod.level | 0, getMaxAllowedSubsurfLevel(mod.baseMesh));
    mod.level = Math.max(0, Math.min(maxLv, options.level | 0));
  }
  if (options.smoothness !== undefined) {
    const raw = Number(options.smoothness);
    if (Number.isFinite(raw)) {
      mod.smoothness = Math.max(0, Math.min(1, raw));
    }
  }
  if (options.smoothShading !== undefined) {
    mod.smoothShading = Boolean(options.smoothShading);
  }
  if (options.showCage !== undefined) {
    mod.showCage = Boolean(options.showCage);
  }
  if (options.alwaysShowCage !== undefined) {
    mod.alwaysShowCage = Boolean(options.alwaysShowCage);
  }

  syncMeshSubsurf(mesh);
  return mod;
}

/**
 * Hornea ("Aplica") la subdivisión actual dentro de la malla base editable y reinicia el nivel a 0.
 */
export function applyMeshSubsurf(mesh) {
  const mod = ensureEditableBase(mesh);
  if (!mod || !mod.baseMesh || mod.level <= 0) return false;
  mod._untouched = false;
  const smoothness = mod.smoothness !== undefined ? Math.max(0, Math.min(1, Number(mod.smoothness))) : 1;
  mod.baseMesh = catmullClark(mod.baseMesh, mod.level, MAX_SUBSURF_FACES, smoothness);
  mod.level = 0;
  syncMeshSubsurf(mesh);
  return true;
}

export function snapshotMeshModelingState(mesh) {
  if (!isSubsurfSupported(mesh)) return null;
  const mod = ensureEditableBase(mesh);
  const snap = {
    baseMesh: mod.baseMesh.clone(),
    level: mod.level,
    smoothness: mod.smoothness !== undefined ? mod.smoothness : 1,
    smoothShading: mod.smoothShading,
    showCage: mod.showCage,
    alwaysShowCage: Boolean(mod.alwaysShowCage),
    _untouched: Boolean(mod._untouched),
  };
  if (Array.isArray(mesh._modifiers) && mesh._modifiers.length > 0) {
    snap.modifiers = cloneModifiersArray(mesh._modifiers);
  }
  return snap;
}

export function restoreMeshModelingState(mesh, state, options = null) {
  if (!mesh || !state || !state.baseMesh) return false;
  const untouched = Boolean(state._untouched);
  mesh._subsurf = {
    baseMesh: state.baseMesh.clone(),
    level: state.level | 0,
    smoothness: state.smoothness !== undefined ? Math.max(0, Math.min(1, Number(state.smoothness))) : 1,
    smoothShading: Boolean(state.smoothShading),
    showCage: Boolean(state.showCage),
    alwaysShowCage: Boolean(state.alwaysShowCage),
    _untouched: untouched,
  };
  mesh._modifiers = Array.isArray(state.modifiers) ? cloneModifiersArray(state.modifiers) : [];
  mesh._subsurfDirtyFromGeometry = false;
  if (options?.forceSync || !untouched || mesh._modifiers.length > 0 || mesh.geometry?._isGeneratedSubsurf) {
    syncMeshSubsurf(mesh);
  }
  return true;
}

export function cloneSubsurfState(srcMesh, dstMesh) {
  if (!srcMesh || !dstMesh) return;
  const hasMods = Array.isArray(srcMesh._modifiers) && srcMesh._modifiers.length > 0;
  if (!srcMesh._subsurf && !hasMods) return;
  if (srcMesh._subsurf) {
    if (
      srcMesh._subsurfDirtyFromGeometry ||
      (srcMesh.geometry && srcMesh.geometry._modifiedBySculpt && !srcMesh.geometry._isGeneratedSubsurf)
    ) {
      syncEditableBaseFromGeometry(srcMesh);
    }
    dstMesh._subsurf = {
      level: srcMesh._subsurf.level | 0,
      smoothness: srcMesh._subsurf.smoothness !== undefined ? Math.max(0, Math.min(1, Number(srcMesh._subsurf.smoothness))) : 1,
      smoothShading: Boolean(srcMesh._subsurf.smoothShading),
      showCage: Boolean(srcMesh._subsurf.showCage),
      alwaysShowCage: Boolean(srcMesh._subsurf.alwaysShowCage),
      baseMesh: srcMesh._subsurf.baseMesh ? srcMesh._subsurf.baseMesh.clone() : null,
      _untouched: Boolean(srcMesh._subsurf._untouched),
    };
  }
  dstMesh._modifiers = hasMods ? cloneModifiersArray(srcMesh._modifiers) : [];
  dstMesh._subsurfDirtyFromGeometry = false;
  if (dstMesh._subsurf?.baseMesh && (dstMesh._subsurf.level > 0 || hasMods)) {
    syncMeshSubsurf(dstMesh);
  }
}

export function hasModelingStateChanged(beforeState, afterState, eps = 1e-4) {
  if (!beforeState || !afterState) return false;
  const modsChanged =
    getModifiersSignature(beforeState.modifiers) !== getModifiersSignature(afterState.modifiers);
  if (
    modsChanged ||
    beforeState.level !== afterState.level ||
    Math.abs((beforeState.smoothness ?? 1) - (afterState.smoothness ?? 1)) > eps ||
    beforeState.smoothShading !== afterState.smoothShading ||
    beforeState.showCage !== afterState.showCage ||
    Boolean(beforeState.alwaysShowCage) !== Boolean(afterState.alwaysShowCage)
  ) {
    return true;
  }
  const bmA = beforeState.baseMesh;
  const bmB = afterState.baseMesh;
  if (bmA && bmB) {
    if (bmA.verts.length !== bmB.verts.length || bmA.faces.length !== bmB.faces.length) {
      return true;
    }
    for (let i = 0; i < bmA.verts.length; i++) {
      const va = bmA.verts[i];
      const vb = bmB.verts[i];
      if (
        Math.abs(va.x - vb.x) > eps ||
        Math.abs(va.y - vb.y) > eps ||
        Math.abs(va.z - vb.z) > eps
      ) {
        return true;
      }
    }
  }
  return false;
}
