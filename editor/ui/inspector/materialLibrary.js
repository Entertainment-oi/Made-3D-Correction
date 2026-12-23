import { StandardMaterial, Texture } from '../../../made3d.module.js';
import { convertMaterial } from '../../../src/modules/stylized.js';
import { sceneStore } from '../../store.js';
import { isInternalHelperNode } from '../../project/serializer/buffers.js';
import { getDirectImageDataUrl, textureToCanvas, mip0ToCanvas } from '../../project/serializer/textures.js';

const TEXTURE_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'metallicRoughnessMap', 'aoMap', 'emissiveMap', 'matcap'];
const _texThumbCache = new WeakMap();

export function isDefaultMaterial(mat) {
  return Boolean(mat && mat.isMaterial && mat.userData?.isDefaultMaterial === true);
}

export function getOrCreateDefaultMaterial() {
  if (sceneStore.defaultMaterial && sceneStore.defaultMaterial.isMaterial) {
    if (!Array.isArray(sceneStore.materials)) sceneStore.materials = [];
    if (!sceneStore.materials.includes(sceneStore.defaultMaterial)) {
      sceneStore.materials.unshift(sceneStore.defaultMaterial);
    }
    return sceneStore.defaultMaterial;
  }
  const def = new StandardMaterial({
    name: 'Por defecto',
    color: 0xe2e8f0,
    shininess: 36,
    side: 'double',
  });
  def.userData = { isDefaultMaterial: true, matId: 'mat_default' };
  sceneStore.defaultMaterial = def;
  if (!Array.isArray(sceneStore.materials)) sceneStore.materials = [];
  if (!sceneStore.materials.includes(def)) {
    sceneStore.materials.unshift(def);
  }
  return def;
}

export function getTextureDisplayName(tex) {
  if (!tex) return 'Sin textura';
  const raw = tex.userData?.customName || tex.name || '';
  if (raw && String(raw).trim()) return String(raw).trim();
  const imgSrc = typeof tex.image?.src === 'string' ? tex.image.src : '';
  if (imgSrc && !imgSrc.startsWith('data:') && !imgSrc.startsWith('blob:')) {
    const base = imgSrc.split('/').pop()?.split('?')[0];
    if (base) return base;
  }
  return 'Textura';
}

export function getTexturePreviewUrl(tex) {
  if (!tex || !tex.isTexture) return null;
  const cached = _texThumbCache.get(tex);
  if (cached && cached.version === tex.version) return cached.url;

  const direct = getDirectImageDataUrl(tex);
  if (direct) {
    _texThumbCache.set(tex, { version: tex.version, url: direct });
    return direct;
  }

  const img = tex.image;
  if (img && typeof img.src === 'string' && img.src && (img.src.startsWith('blob:') || img.src.startsWith('http'))) {
    _texThumbCache.set(tex, { version: tex.version, url: img.src });
    return img.src;
  }

  if (typeof document === 'undefined') return null;

  let srcCv = textureToCanvas(tex);
  if (!srcCv && tex.mipmaps?.[0] && !tex.compressed) {
    srcCv = mip0ToCanvas(tex.mipmaps[0], tex.flipY === true);
  }
  if (!srcCv) return null;

  try {
    const w = srcCv.width || 64;
    const h = srcCv.height || 64;
    const maxDim = 96;
    let outCv = srcCv;
    if (w > maxDim || h > maxDim) {
      const scale = Math.min(maxDim / w, maxDim / h);
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));
      const thumb = document.createElement('canvas');
      thumb.width = tw;
      thumb.height = th;
      const ctx = thumb.getContext?.('2d');
      if (ctx) {
        ctx.drawImage(srcCv, 0, 0, tw, th);
        outCv = thumb;
      }
    }
    const url = typeof outCv.toDataURL === 'function' ? outCv.toDataURL('image/png') : null;
    if (url) {
      _texThumbCache.set(tex, { version: tex.version, url });
    }
    return url;
  } catch (_) {
    return null;
  }
}

// Las texturas no tienen `id` propio: se identifican por el objeto de imagen que comparten.
const _identityIds = new WeakMap();
let _identityCounter = 0;
function identityOf(obj) {
  if (!obj || (typeof obj !== 'object' && typeof obj !== 'function')) return 0;
  let id = _identityIds.get(obj);
  if (!id) {
    id = ++_identityCounter;
    _identityIds.set(obj, id);
  }
  return id;
}

function textureTransformKey(tex) {
  const n = (v, d = 0) => (Number.isFinite(v) ? Math.round(v * 1e5) / 1e5 : d);
  return [
    tex.texCoord === 1 ? 1 : 0,
    n(tex.repeat?.x, 1), n(tex.repeat?.y, 1),
    n(tex.offset?.x), n(tex.offset?.y),
    n(tex.center?.x), n(tex.center?.y),
    n(tex.rotation),
    tex.wrapS || 'repeat', tex.wrapT || 'repeat',
  ].join(',');
}

function getTextureDedupKey(tex) {
  if (!tex || !tex.isTexture) return '';
  if (tex.userData?.presetId) return `preset:${tex.userData.presetId}`;
  if (tex.userData?.isPaintTexture) return `paint:${identityOf(tex)}`;
  const cs = tex.colorSpace || 'srgb';
  const fy = tex.flipY !== false ? '1' : '0';
  const tail = `${cs}|${fy}|${textureTransformKey(tex)}`;
  const img = tex.image;
  const src = typeof img?.src === 'string' && img.src ? img.src : '';
  if (src) return `src:${src}|${tail}`;
  // Misma imagen en memoria (ImageBitmap, canvas, mipmaps KTX2) con los mismos parámetros.
  const imgId = identityOf(img) || identityOf(tex.mipmaps?.[0]?.data);
  if (imgId) return `img:${imgId}|${tail}`;
  // Nunca se unifica solo por nombre: varias texturas distintas pueden llamarse igual.
  return '';
}

export function registerImportedTexture(tex, { name = '' } = {}) {
  if (!tex || !tex.isTexture) return null;
  if (tex.userData?.presetId) return tex;
  if (name) {
    if (!tex.name) tex.name = name;
    if (!tex.userData) tex.userData = {};
    if (!tex.userData.customName) tex.userData.customName = name;
  }
  if (!Array.isArray(sceneStore.importedTextures)) {
    sceneStore.importedTextures = [];
  }
  if (!sceneStore.importedTextures.includes(tex)) {
    sceneStore.importedTextures.push(tex);
  }
  return tex;
}

export function listAvailableImportedTextures({ ownerSpaceId = null } = {}) {
  const out = [];
  const seen = new Set();
  const survivingSpaceIds = new Set();
  for (const root of Array.isArray(sceneStore.userObjects) ? sceneStore.userObjects : []) {
    root?.traverse?.((node) => {
      if (node?.userData?.paintSpaceId) {
        survivingSpaceIds.add(String(node.userData.paintSpaceId));
      }
      if (node?.isMesh && node.material) {
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const m of mats) {
          const sid = m?.map?.userData?.paintSpaceId;
          if (sid) survivingSpaceIds.add(String(sid));
        }
      }
    });
  }
  const addTex = (tex) => {
    if (!tex || !tex.isTexture || seen.has(tex)) return;
    if (tex.userData?.presetId) return;
    if (tex.userData?.isPaintTexture) {
      const sid = tex.userData?.paintSpaceId ? String(tex.userData.paintSpaceId) : '';
      if (sid && !survivingSpaceIds.has(sid)) return;
      if (ownerSpaceId && sid && sid !== String(ownerSpaceId)) return;
      if (!ownerSpaceId && sid) return;
    }
    seen.add(tex);
    out.push(tex);
  };

  for (const tex of Array.isArray(sceneStore.importedTextures) ? sceneStore.importedTextures : []) {
    addTex(tex);
  }
  for (const tex of Array.isArray(sceneStore.paintTextures) ? sceneStore.paintTextures : []) {
    addTex(tex);
  }
  for (const mat of Array.isArray(sceneStore.materials) ? sceneStore.materials : []) {
    if (!mat) continue;
    for (const slot of TEXTURE_SLOTS) {
      if (mat[slot]) addTex(mat[slot]);
    }
  }
  for (const root of Array.isArray(sceneStore.userObjects) ? sceneStore.userObjects : []) {
    if (!root || isInternalHelperNode(root)) continue;
    root.traverse?.((node) => {
      if (!node || isInternalHelperNode(node) || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (!m) continue;
        for (const slot of TEXTURE_SLOTS) {
          if (m[slot]) addTex(m[slot]);
        }
      }
    });
  }
  return out;
}

export function registerSharedMaterial(mat, { name = '' } = {}) {
  if (!mat || !mat.isMaterial) return null;
  if (!Array.isArray(sceneStore.materials)) sceneStore.materials = [];

  if (isDefaultMaterial(mat)) {
    sceneStore.defaultMaterial = mat;
    if (!sceneStore.materials.includes(mat)) {
      sceneStore.materials.unshift(mat);
    }
    return mat;
  }

  // Mantener siempre el material Por defecto en la posición 0
  getOrCreateDefaultMaterial();

  for (const slot of TEXTURE_SLOTS) {
    if (mat[slot]) registerImportedTexture(mat[slot]);
  }

  if (!sceneStore.materials.includes(mat)) {
    if (!mat.name || !String(mat.name).trim()) {
      sceneStore.materialCounter = (sceneStore.materialCounter || 0) + 1;
      mat.name = name || `Material ${sceneStore.materialCounter}`;
    }
    sceneStore.materials.push(mat);
  }
  return mat;
}

export function syncMaterialLibraryFromScene() {
  getOrCreateDefaultMaterial();
  for (const root of Array.isArray(sceneStore.userObjects) ? sceneStore.userObjects : []) {
    if (!root || isInternalHelperNode(root)) continue;
    root.traverse?.((node) => {
      if (!node || isInternalHelperNode(node) || !node.isMesh || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (!m) continue;
        if (isDefaultMaterial(m) && sceneStore.defaultMaterial && m !== sceneStore.defaultMaterial) {
          // Unificar referencias a la instancia única de Por defecto
          if (Array.isArray(node.material)) {
            node.material = node.material.map((item) => (item === m ? sceneStore.defaultMaterial : item));
          } else {
            node.material = sceneStore.defaultMaterial;
          }
        } else {
          registerSharedMaterial(m);
        }
      }
    });
  }
  return sceneStore.materials;
}

export function createEditableMaterialClone(sourceMat, { name = '' } = {}) {
  const cloned = convertMaterial(sourceMat || getOrCreateDefaultMaterial(), null, {});
  if (cloned.userData) {
    const clean = { ...cloned.userData };
    delete clean.isDefaultMaterial;
    delete clean.matId;
    delete clean.isLoaderDefault;
    cloned.userData = clean;
  }
  sceneStore.materialCounter = (sceneStore.materialCounter || 0) + 1;
  cloned.name = name || `Material ${sceneStore.materialCounter}`;
  registerSharedMaterial(cloned);
  return cloned;
}

export function createNewSharedMaterial({ color = 0xffffff, name = '', side = 'double' } = {}) {
  sceneStore.materialCounter = (sceneStore.materialCounter || 0) + 1;
  const mat = new StandardMaterial({
    name: name || `Material ${sceneStore.materialCounter}`,
    color,
    shininess: 36,
    side,
  });
  registerSharedMaterial(mat);
  return mat;
}

export function deleteSharedMaterial(mat) {
  if (!mat || !mat.isMaterial || isDefaultMaterial(mat)) {
    return { deleted: false, fallbackMaterial: getOrCreateDefaultMaterial(), replacedCount: 0 };
  }
  const defMat = getOrCreateDefaultMaterial();
  if (Array.isArray(sceneStore.materials)) {
    const idx = sceneStore.materials.indexOf(mat);
    if (idx >= 0) {
      sceneStore.materials.splice(idx, 1);
    }
  }
  let replacedCount = 0;
  for (const root of Array.isArray(sceneStore.userObjects) ? sceneStore.userObjects : []) {
    if (!root || isInternalHelperNode(root)) continue;
    replacedCount += replaceMaterialInObjectSubtree(root, mat, defMat);
  }
  return { deleted: true, fallbackMaterial: defMat, replacedCount };
}

function replaceMaterialInObjectSubtree(root, oldMat, newMat) {
  if (!root || !oldMat || !newMat || oldMat === newMat) return 0;
  let replaced = 0;
  root.traverse?.((node) => {
    if (!node || !node.isMesh || !node.material) return;
    if (Array.isArray(node.material)) {
      let changed = false;
      const next = node.material.map((m) => {
        if (m === oldMat) {
          changed = true;
          return newMat;
        }
        return m;
      });
      if (changed) {
        node.material = next;
        replaced++;
      }
    } else if (node.material === oldMat) {
      node.material = newMat;
      replaced++;
    }
  });
  return replaced;
}

export function assignMaterialToObject(target, mat, { onlyReplaceMaterial = null } = {}) {
  if (!target || !mat || !mat.isMaterial) return 0;
  registerSharedMaterial(mat);
  let count = 0;
  target.traverse?.((node) => {
    if (!node || isInternalHelperNode(node) || !node.isMesh) return;
    if (Array.isArray(node.material)) {
      let changed = false;
      const next = node.material.map((m) => {
        if (!onlyReplaceMaterial || m === onlyReplaceMaterial) {
          changed = true;
          return mat;
        }
        return m;
      });
      if (changed) {
        node.material = next;
        count++;
      }
    } else if (!onlyReplaceMaterial || node.material === onlyReplaceMaterial) {
      node.material = mat;
      count++;
    }
  });
  return count;
}

/**
 * Si el material activo es "Por defecto" (no editable), clona un material nuevo
 * para el objeto seleccionado antes de aplicar cualquier edición.
 */
export function ensureEditableMaterialForTarget(target, activeMat) {
  const mat = activeMat || target?.getPrimaryMaterial?.() || null;
  if (!mat) return { material: null, clonedFromDefault: false };
  if (!isDefaultMaterial(mat)) {
    registerSharedMaterial(mat);
    return { material: mat, clonedFromDefault: false };
  }
  const cloned = createEditableMaterialClone(mat);
  if (target) {
    replaceMaterialInObjectSubtree(target, mat, cloned);
  }
  return { material: cloned, clonedFromDefault: true };
}

export function isMaterialUsedElsewhere(mat, excludeRoot) {
  if (!mat) return false;
  let used = false;
  for (const root of Array.isArray(sceneStore.userObjects) ? sceneStore.userObjects : []) {
    if (!root || isInternalHelperNode(root)) continue;
    root.traverse?.((node) => {
      if (used || !node || !node.isMesh || !node.material) return;
      if (excludeRoot) {
        let cur = node;
        let inside = false;
        while (cur) {
          if (cur === excludeRoot) { inside = true; break; }
          cur = cur.parent;
        }
        if (inside) return;
      }
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      if (mats.includes(mat)) used = true;
    });
    if (used) break;
  }
  return used;
}

export function swapMaterialInLibrary(oldMat, newMat) {
  if (!oldMat || !newMat || oldMat === newMat) return;
  if (!Array.isArray(sceneStore.materials)) sceneStore.materials = [];
  if (isDefaultMaterial(oldMat)) {
    registerSharedMaterial(newMat);
    return;
  }
  const idx = sceneStore.materials.indexOf(oldMat);
  if (idx > 0) {
    if (!newMat.name) newMat.name = oldMat.name;
    sceneStore.materials[idx] = newMat;
    for (const slot of TEXTURE_SLOTS) {
      if (newMat[slot]) registerImportedTexture(newMat[slot]);
    }
  } else {
    registerSharedMaterial(newMat);
  }
}

function getMaterialSignature(mat) {
  if (!mat) return '';
  const colorHex = mat.color ? mat.color.getHexString() : 'ffffff';
  const emHex = mat.emissive ? mat.emissive.getHexString() : '000000';
  const mapIds = TEXTURE_SLOTS.map((s) => (mat[s] ? String(identityOf(mat[s])) : '0')).join(',');
  const name = String(mat.name || '').trim();
  return [
    mat.type || 'standard',
    // Los materiales con nombre propio del archivo se conservan por separado.
    name ? `n:${name}` : '',
    colorHex,
    emHex,
    mat.hasPbr ? 'pbr' : 'phong',
    (mat.roughness ?? 1).toFixed(3),
    (mat.metalness ?? 0).toFixed(3),
    Math.round(mat.shininess ?? 36),
    (mat.opacity ?? 1).toFixed(3),
    (mat.alphaTest ?? 0).toFixed(3),
    mat.softCutout ? 'sc' : '',
    mat.transparent ? 'tr' : '',
    mat.side || 'front',
    mat.vertexColors ? 'vc' : '',
    mat.wireframe ? 'wf' : '',
    mat.normalScale ? `${mat.normalScale.x.toFixed(3)},${mat.normalScale.y.toFixed(3)}` : '',
    (mat.aoMapIntensity ?? 1).toFixed(3),
    (mat.envMapIntensity ?? 1).toFixed(3),
    mapIds,
  ].join('|');
}

function loadImageFileAsTexture(file, colorSpace = 'srgb', flipY = true) {
  return new Promise((resolve) => {
    if (!file || typeof FileReader === 'undefined' || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const tex = new Texture(img, {
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
          colorSpace,
          flipY,
          name: file.name,
          userData: { customName: file.name },
        });
        tex.name = file.name;
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.onerror = () => resolve(null);
      img.src = reader.result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}


const PBR_SLOTS = ['normalMap', 'aoMap', 'roughnessMap', 'metalnessMap', 'metallicRoughnessMap'];

/**
 * Si un material estándar trae mapa de normales (u otros mapas PBR) pero está en modo clásico,
 * activa la sección PBR conservando el brillo que tenía (brillo -> rugosidad).
 */
export function enablePbrForMappedMaterial(mat) {
  if (!mat || mat.type !== 'standard' || mat.hasPbr || typeof mat.setHasPbr !== 'function') return false;
  if (!PBR_SLOTS.some((slot) => Boolean(mat[slot]))) return false;
  const previousShininess = Number(mat._shininess) || 0;
  mat.setHasPbr(true);
  if (previousShininess > 0) mat.shininess = previousShininess;   // en modo PBR el setter lo convierte a rugosidad
  else mat.roughness = 1;                                          // sin brillo = superficie mate
  return true;
}

// Clasificación de imágenes sueltas por su nombre (Substance, Blender, Maya...).
const LOOSE_SKIP_RE = /(height|bump|displace|disp(?![a-z])|specular|gloss|opacity|alpha|mask|transmission|sheen|ior)/i;
const LOOSE_SLOT_RULES = [
  { slot: 'normalMap', cs: 'linear', re: /(normal|nrm|(^|[^a-z])nor([^a-z]|$)|[_.\-\s]n$)/i },
  { slot: 'roughnessMap', cs: 'linear', re: /rough/i },
  { slot: 'metalnessMap', cs: 'linear', re: /metal/i },
  { slot: 'aoMap', cs: 'linear', re: /(occlusion|(^|[^a-z])ao([^a-z]|$))/i },
  { slot: 'emissiveMap', cs: 'srgb', re: /(emissi|emit|glow)/i },
];
const LOOSE_STRIP_RE = /(base[_\s-]?colou?r|colou?r|albedo|diffuse|diff|normal|nrm|nor|rough(ness)?|metal(lic|ness)?|occlusion|ambient|ao|emissive|emission|emit|glow|opengl|directx|gl|dx|map|tex(ture)?|[_.\-\s]n$|[_.\-\s]d$)/gi;

function normalizeKey(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function classifyLooseImage(fileName) {
  const stem = String(fileName || '').replace(/\.[^.]+$/, '');
  const rule = LOOSE_SLOT_RULES.find((r) => r.re.test(stem));
  if (rule) return { slot: rule.slot, cs: rule.cs, stem };
  if (LOOSE_SKIP_RE.test(stem)) return null;
  return { slot: 'map', cs: 'srgb', stem };
}

function looseGroupKey(stem) {
  return normalizeKey(String(stem || '').replace(LOOSE_STRIP_RE, ' ').replace(/\d{4}$/, ''));
}

/**
 * Coloca imágenes sueltas (que venían junto al modelo) en los mapas vacíos de los materiales
 * según su nombre: Cuerpo_BaseColor.png -> mapa de color de "Cuerpo", Cuerpo_Normal.png -> Mapa Normal.
 */
async function autoAssignLooseTextures(materials, imageFiles, { flipY = true, unifyTexture = (t) => t } = {}) {
  let candidates = materials.filter(
    (m) => m && m.type === 'standard' && !m.userData?.isLoaderDefault && !m.userData?.isDefaultMaterial
  );
  const usingFallbackDefault = !candidates.length;
  if (usingFallbackDefault) {
    candidates = materials.filter((m) => m && m.type === 'standard' && m.userData?.isLoaderDefault);
  }
  if (!candidates.length || !imageFiles.length) return 0;

  const classified = [];
  for (const f of imageFiles) {
    const info = classifyLooseImage(f?.name);
    if (info) classified.push({ file: f, ...info, group: looseGroupKey(info.stem) });
  }
  if (!classified.length) return 0;

  const loaded = new Map();
  const getTexture = async (entry) => {
    const key = `${entry.file.name}|${entry.cs}`;
    if (!loaded.has(key)) {
      const tex = await loadImageFileAsTexture(entry.file, entry.cs, flipY);
      loaded.set(key, tex ? unifyTexture(tex) : null);
    }
    return loaded.get(key);
  };

  let assigned = 0;
  for (const mat of candidates) {
    const matKey = normalizeKey(mat.name);
    let entries = !usingFallbackDefault && matKey.length >= 2
      ? classified.filter((e) => e.group && (e.group.includes(matKey) || matKey.includes(e.group)))
      : [];
    if (!entries.length && candidates.length === 1) {
      const groups = new Set(classified.map((e) => e.group));
      if (groups.size <= 1 || usingFallbackDefault) entries = classified;
    }
    for (const entry of entries) {
      if (mat[entry.slot]) continue;
      const tex = await getTexture(entry);
      if (!tex) continue;
      mat[entry.slot] = tex;
      if (usingFallbackDefault && entry.slot === 'map' && mat.userData?.isLoaderDefault) {
        delete mat.userData.isLoaderDefault;
        if (mat.color && mat.color.getHex() !== 0xffffff) mat.color.setHex(0xffffff);
      }
      registerImportedTexture(tex, { name: entry.file.name });
      assigned++;
    }
  }
  return assigned;
}

/**
 * Registra materiales y texturas de un modelo 3D importado y vincula partes que comparten
 * la misma textura o un único mapa de textura para todo el modelo.
 */
export async function indexImportedModelMaterialsAndTextures(
  root,
  { extraFiles = [], loaderTextures = [], loaderMaterials = [], modelName = '' } = {}
) {
  if (!root) return { materials: [], textures: [] };

  const meshes = [];
  root.traverse?.((node) => {
    if (node && !isInternalHelperNode(node) && node.isMesh) {
      meshes.push(node);
    }
  });

  // 1. Unificar texturas duplicadas dentro del modelo (mismo archivo/src/nombre)
  const canonicalTexByKey = new Map();
  const unifyTexture = (tex) => {
    if (!tex || !tex.isTexture) return tex;
    const key = getTextureDedupKey(tex);
    if (key) {
      const existing = canonicalTexByKey.get(key);
      if (existing) return existing;
      canonicalTexByKey.set(key, tex);
    }
    return tex;
  };

  const allModelMaterials = new Set();
  for (const m of loaderMaterials || []) {
    if (m && m.isMaterial) allModelMaterials.add(m);
  }
  for (const mesh of meshes) {
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      if (m && m.isMaterial) allModelMaterials.add(m);
    }
  }

  for (const m of allModelMaterials) {
    for (const slot of TEXTURE_SLOTS) {
      if (m[slot]) {
        m[slot] = unifyTexture(m[slot]);
      }
    }
  }

  const boundTextures = new Set();
  const boundColorTextures = new Set();   // solo mapas de color (un normal map nunca es "la textura del modelo")
  for (const m of allModelMaterials) {
    for (const slot of TEXTURE_SLOTS) {
      if (m[slot] && m[slot].isTexture) {
        boundTextures.add(m[slot]);
        if (slot === 'map') boundColorTextures.add(m[slot]);
      }
    }
  }
  const isGltfModel = /\.(glb|gltf)$/i.test(String(modelName || ''));

  // 2. Registrar imágenes sueltas que venían junto al modelo (p. ej. en un .zip o selección múltiple)
  const extraImageFiles = (extraFiles || []).filter((f) => /\.(png|jpe?g|webp|gif|bmp)$/i.test(f?.name || ''));
  const loadedExtraTextures = [];
  if (boundTextures.size === 0 && extraImageFiles.length > 0) {
    for (const imgFile of extraImageFiles) {
      const tex = await loadImageFileAsTexture(imgFile, 'srgb');
      if (tex) {
        const unified = unifyTexture(tex);
        registerImportedTexture(unified, { name: imgFile.name });
        loadedExtraTextures.push(unified);
      }
    }
  }

  // 3. Si el modelo no quedó con ninguna textura en sus mallas pero trae exactamente 1 textura
  //    (del loader o de los archivos adjuntos), vincularla a las partes del modelo.
  const unboundLoaderTex = (loaderTextures || [])
    .filter((t) => t && t.isTexture)
    .map((t) => unifyTexture(t));
  for (const t of unboundLoaderTex) {
    registerImportedTexture(t);
  }

  let singleModelTexture = null;
  if (boundTextures.size === 1 && boundColorTextures.size === 1) {
    singleModelTexture = Array.from(boundColorTextures)[0];
  } else if (boundTextures.size === 0 && unboundLoaderTex.length === 1) {
    singleModelTexture = unboundLoaderTex[0];
  } else if (boundTextures.size === 0 && loadedExtraTextures.length === 1) {
    singleModelTexture = loadedExtraTextures[0];
  }

  if (singleModelTexture) {
    for (const mesh of meshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const m of mats) {
        if (!m || !('map' in m) || m.map) continue;
        // Si el material no tenía textura propia (p.ej. fallback por defecto o material sin mapa cuando el modelo usa 1 sola textura)
        const isFallback = Boolean(m.userData?.isLoaderDefault);
        if (boundTextures.size === 0 || isFallback) {
          m.map = singleModelTexture;
          if (m.userData?.isLoaderDefault) {
            delete m.userData.isLoaderDefault;
            if (m.color && m.color.getHex() !== 0xffffff) {
              m.color.setHex(0xffffff);
            }
          }
          boundTextures.add(singleModelTexture);
        }
      }
    }
  }

  // 3b. Imágenes sueltas con nombre reconocible (Base_Color / Normal / Roughness / Metallic / AO / Emissive)
  //     se colocan en los mapas vacíos del material que corresponda.
  if (extraImageFiles.length > 0) {
    await autoAssignLooseTextures(Array.from(allModelMaterials), extraImageFiles, {
      flipY: !isGltfModel,
      unifyTexture,
    });
  }

  // 3c. Mapa de normales (o cualquier mapa PBR) => el material pasa a la sección PBR.
  for (const m of allModelMaterials) {
    enablePbrForMappedMaterial(m);
  }
  for (const m of allModelMaterials) {
    for (const slot of TEXTURE_SLOTS) {
      if (m[slot] && m[slot].isTexture) boundTextures.add(m[slot]);
    }
  }

  // 4. Si todos los meshes usaban únicamente material de respaldo del loader (sin materiales ni texturas reales),
  //    vincularlos al material Por defecto compartido del editor; de lo contrario deduplicar materiales idénticos
  //    de partes divididas y registrarlos en la librería compartida.
  const nonDefaultMats = [];
  const onlyLoaderDefaults =
    allModelMaterials.size > 0 &&
    Array.from(allModelMaterials).every((m) => Boolean(m.userData?.isLoaderDefault) && !m.map);

  if (onlyLoaderDefaults) {
    const defMat = getOrCreateDefaultMaterial();
    for (const mesh of meshes) {
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(() => defMat);
      } else {
        mesh.material = defMat;
      }
    }
  } else {
    const matBySignature = new Map();
    const remapMat = (m) => {
      if (!m || !m.isMaterial) return m;
      if (m.userData?.isLoaderDefault) {
        if (!m.map) {
          return getOrCreateDefaultMaterial();
        }
        delete m.userData.isLoaderDefault;
      }
      const sig = getMaterialSignature(m);
      const existing = matBySignature.get(sig);
      if (existing) return existing;
      matBySignature.set(sig, m);
      return m;
    };

    const baseLabel = String(modelName || root.name || 'Modelo').replace(/\.[^.]+$/, '').trim();
    let idx = 1;
    for (const mesh of meshes) {
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => remapMat(m));
      } else if (mesh.material) {
        mesh.material = remapMat(mesh.material);
      }
    }
    for (const m of matBySignature.values()) {
      if (isDefaultMaterial(m)) continue;
      if (!m.name || !String(m.name).trim() || m.name === 'Default') {
        m.name = matBySignature.size === 1 && baseLabel ? baseLabel : `${baseLabel || 'Material'} ${idx}`;
      }
      idx++;
      registerSharedMaterial(m);
      nonDefaultMats.push(m);
    }
  }

  for (const t of boundTextures) {
    registerImportedTexture(t);
  }

  return {
    materials: nonDefaultMats,
    textures: listAvailableImportedTextures(),
  };
}
