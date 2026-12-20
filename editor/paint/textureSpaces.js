import { Painter } from '../../src/modules/paint.js';

let _spaceSeq = 0;

export function resolveTextureSpaceOwner(mesh, { scene = null, findOwningUserRoot = null } = {}) {
  if (!mesh) return null;
  let cur = mesh.parent;
  let folderOwner = null;
  while (cur && cur !== scene) {
    if (cur.isFolder) {
      folderOwner = cur;
      break;
    }
    cur = cur.parent;
  }
  if (folderOwner) return folderOwner;

  if (typeof findOwningUserRoot === 'function') {
    const userRoot = findOwningUserRoot(mesh);
    if (userRoot && userRoot !== mesh && Painter.collectTargets(userRoot).length >= 2) {
      return userRoot;
    }
  }
  return mesh;
}

export function getOrCreatePaintSpaceId(owner) {
  if (!owner) return 'spc_none';
  if (!owner.userData) owner.userData = {};
  if (!owner.userData.paintSpaceId) {
    _spaceSeq += 1;
    const raw = owner.uuid || owner.id || `${Date.now().toString(36)}_${_spaceSeq}`;
    owner.userData.paintSpaceId = `spc_${String(raw)}`;
  }
  return String(owner.userData.paintSpaceId);
}

export function ensureTextureSpaceState(sceneStore, spaceId) {
  if (!sceneStore) return { folderCounter: 0, folders: [] };
  if (!sceneStore.textureSpaces || typeof sceneStore.textureSpaces !== 'object') {
    sceneStore.textureSpaces = {};
  }
  const key = String(spaceId || 'spc_none');
  let entry = sceneStore.textureSpaces[key];
  if (!entry || typeof entry !== 'object') {
    entry = { folderCounter: 0, folders: [] };
    sceneStore.textureSpaces[key] = entry;
  }
  if (!Array.isArray(entry.folders)) entry.folders = [];
  if (!Number.isFinite(entry.folderCounter)) entry.folderCounter = entry.folders.length;
  return entry;
}

export function createTextureFolder(sceneStore, spaceId, name) {
  const space = ensureTextureSpaceState(sceneStore, spaceId);
  space.folderCounter += 1;
  const clean = String(name || '').trim() || `Carpeta ${space.folderCounter}`;
  const folder = {
    id: `tfol_${space.folderCounter}_${Date.now().toString(36)}`,
    name: clean,
    collapsed: false,
  };
  space.folders.push(folder);
  return folder;
}

export function renameTextureFolder(sceneStore, spaceId, folderId, nextName) {
  const space = ensureTextureSpaceState(sceneStore, spaceId);
  const folder = space.folders.find((f) => f.id === folderId);
  const clean = String(nextName || '').trim();
  if (!folder || !clean) return null;
  folder.name = clean;
  return folder;
}

export function toggleTextureFolderCollapsed(sceneStore, spaceId, folderId, forceState = null) {
  const space = ensureTextureSpaceState(sceneStore, spaceId);
  const folder = space.folders.find((f) => f.id === folderId);
  if (!folder) return null;
  folder.collapsed = forceState === null ? !folder.collapsed : Boolean(forceState);
  return folder;
}

export function moveTextureToFolder(tex, spaceId, folderId = null) {
  if (!tex) return false;
  if (!tex.userData) tex.userData = {};
  if (spaceId) tex.userData.paintSpaceId = String(spaceId);
  tex.userData.paintFolderId = folderId ? String(folderId) : null;
  return true;
}

export function deleteTextureFolder(sceneStore, spaceId, folderId, spaceTextures = []) {
  const space = ensureTextureSpaceState(sceneStore, spaceId);
  const target = space.folders.find((f) => f.id === folderId);
  if (!target) return null;
  for (const tex of spaceTextures || []) {
    if (tex?.userData?.paintFolderId === folderId) {
      tex.userData.paintFolderId = null;
    }
  }
  for (const tex of sceneStore?.paintTextures || []) {
    if (tex?.userData?.paintSpaceId === spaceId && tex?.userData?.paintFolderId === folderId) {
      tex.userData.paintFolderId = null;
    }
  }
  space.folders = space.folders.filter((f) => f.id !== folderId);
  return target;
}

export function collectSpaceTextures(spaceOwner, { sceneStore } = {}) {
  if (!spaceOwner) return { spaceId: null, space: null, textures: [] };
  const spaceId = getOrCreatePaintSpaceId(spaceOwner);
  const space = ensureTextureSpaceState(sceneStore, spaceId);
  const validFolderIds = new Set(space.folders.map((f) => f.id));

  const seen = new Set();
  const list = [];
  const pushTex = (tex, fallbackLabel, adoptUnscoped = false) => {
    if (!tex || !tex.isTexture || seen.has(tex)) return;
    if (!tex.userData) tex.userData = {};
    if (!tex.userData.paintSpaceId && adoptUnscoped) {
      tex.userData.paintSpaceId = spaceId;
    }
    if (tex.userData.paintSpaceId !== spaceId) return;
    seen.add(tex);
    if (tex.userData.paintFolderId && !validFolderIds.has(tex.userData.paintFolderId)) {
      tex.userData.paintFolderId = null;
    }
    if (!tex.userData.customName && !tex.name && fallbackLabel) {
      tex.userData.customName = fallbackLabel;
    }
    list.push(tex);
  };

  const targets = Painter.collectTargets(spaceOwner);
  const nodes = targets.length ? targets : [spaceOwner];
  for (const node of nodes) {
    if (!node || !node.isMesh) continue;
    const mats = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    for (const m of mats) {
      if (m?.map) pushTex(m.map, node.name || 'Textura', true);
    }
  }

  if (Array.isArray(sceneStore?.paintTextures)) {
    for (const tex of sceneStore.paintTextures) {
      pushTex(tex, 'Textura', false);
    }
  }

  return { spaceId, space, textures: list };
}

export function collectOwnedPaintSpaceIds(roots = []) {
  const ids = new Set();
  const visit = (node) => {
    if (!node) return;
    if (node.userData?.paintSpaceId) {
      ids.add(String(node.userData.paintSpaceId));
    }
    const mats = node.isMesh
      ? (Array.isArray(node.material) ? node.material : node.material ? [node.material] : [])
      : [];
    for (const m of mats) {
      const sid = m?.map?.userData?.paintSpaceId;
      if (sid) ids.add(String(sid));
    }
    if (typeof node.traverse === 'function') {
      // avoid recursing twice if traverse includes self
      for (const ch of node.children || []) visit(ch);
    } else if (Array.isArray(node.children)) {
      for (const ch of node.children) visit(ch);
    }
  };
  for (const r of roots || []) visit(r);
  return ids;
}

export function collectDirectPaintTextures(roots = []) {
  const texSet = new Set();
  const visit = (node) => {
    if (!node) return;
    if (node.isMesh) {
      const mats = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
      for (const m of mats) {
        if (m?.map?.userData?.isPaintTexture) texSet.add(m.map);
      }
    }
    for (const ch of node.children || []) visit(ch);
  };
  for (const r of roots || []) visit(r);
  return texSet;
}

export function detachTextureSpacesForRemoval(sceneStore, removedRoots = [], survivingRoots = []) {
  if (!sceneStore) return null;
  const removedSpaceIds = collectOwnedPaintSpaceIds(removedRoots);
  const survivingSpaceIds = collectOwnedPaintSpaceIds(survivingRoots);
  const survivingDirectTex = collectDirectPaintTextures(survivingRoots);
  const removedDirectTex = collectDirectPaintTextures(removedRoots);

  const orphanSpaceIds = [];
  for (const sid of removedSpaceIds) {
    if (!survivingSpaceIds.has(sid)) orphanSpaceIds.push(sid);
  }
  const orphanSet = new Set(orphanSpaceIds);

  const removedSpaces = {};
  if (sceneStore.textureSpaces && typeof sceneStore.textureSpaces === 'object') {
    for (const sid of orphanSpaceIds) {
      if (sid in sceneStore.textureSpaces) {
        removedSpaces[sid] = sceneStore.textureSpaces[sid];
        delete sceneStore.textureSpaces[sid];
      }
    }
  }

  const removedTextures = [];
  if (Array.isArray(sceneStore.paintTextures) && sceneStore.paintTextures.length) {
    const kept = [];
    for (const tex of sceneStore.paintTextures) {
      if (!tex) continue;
      const sid = tex.userData?.paintSpaceId ? String(tex.userData.paintSpaceId) : '';
      const ownedByRemovedSpace = sid && orphanSet.has(sid);
      const orphanDirectPaint = removedDirectTex.has(tex) && !survivingDirectTex.has(tex);
      if (ownedByRemovedSpace || orphanDirectPaint) {
        removedTextures.push(tex);
      } else {
        kept.push(tex);
      }
    }
    sceneStore.paintTextures = kept;
  }

  const removedImported = [];
  if (Array.isArray(sceneStore.importedTextures) && sceneStore.importedTextures.length) {
    const keptImp = [];
    for (const tex of sceneStore.importedTextures) {
      if (!tex) continue;
      const sid = tex.userData?.paintSpaceId ? String(tex.userData.paintSpaceId) : '';
      const isPaintOwned = Boolean(tex.userData?.isPaintTexture && ((sid && orphanSet.has(sid)) || (removedDirectTex.has(tex) && !survivingDirectTex.has(tex))));
      if (isPaintOwned) {
        removedImported.push(tex);
      } else {
        keptImp.push(tex);
      }
    }
    sceneStore.importedTextures = keptImp;
  }

  if (!Object.keys(removedSpaces).length && !removedTextures.length && !removedImported.length) {
    return null;
  }
  return {
    spaceIds: orphanSpaceIds,
    spaces: removedSpaces,
    paintTextures: removedTextures,
    importedTextures: removedImported,
  };
}

export function restoreTextureSpaces(sceneStore, patch) {
  if (!sceneStore || !patch) return;
  if (patch.spaces && typeof patch.spaces === 'object') {
    if (!sceneStore.textureSpaces || typeof sceneStore.textureSpaces !== 'object') {
      sceneStore.textureSpaces = {};
    }
    for (const [sid, entry] of Object.entries(patch.spaces)) {
      sceneStore.textureSpaces[sid] = entry;
    }
  }
  if (Array.isArray(patch.paintTextures) && patch.paintTextures.length) {
    if (!Array.isArray(sceneStore.paintTextures)) sceneStore.paintTextures = [];
    for (const tex of patch.paintTextures) {
      if (tex && !sceneStore.paintTextures.includes(tex)) {
        sceneStore.paintTextures.push(tex);
      }
    }
  }
  if (Array.isArray(patch.importedTextures) && patch.importedTextures.length) {
    if (!Array.isArray(sceneStore.importedTextures)) sceneStore.importedTextures = [];
    for (const tex of patch.importedTextures) {
      if (tex && !sceneStore.importedTextures.includes(tex)) {
        sceneStore.importedTextures.push(tex);
      }
    }
  }
}

export function reapplyTextureSpacesRemoval(sceneStore, patch) {
  if (!sceneStore || !patch) return;
  if (Array.isArray(patch.spaceIds) && sceneStore.textureSpaces) {
    for (const sid of patch.spaceIds) {
      delete sceneStore.textureSpaces[sid];
    }
  }
  if (Array.isArray(patch.paintTextures) && Array.isArray(sceneStore.paintTextures)) {
    const drop = new Set(patch.paintTextures);
    sceneStore.paintTextures = sceneStore.paintTextures.filter((t) => !drop.has(t));
  }
  if (Array.isArray(patch.importedTextures) && Array.isArray(sceneStore.importedTextures)) {
    const dropImp = new Set(patch.importedTextures);
    sceneStore.importedTextures = sceneStore.importedTextures.filter((t) => !dropImp.has(t));
  }
}

export function clonePaintTextureData(tex) {
  if (!tex || !tex.isTexture || !tex.mipmaps?.[0]?.data || typeof tex.constructor !== 'function') {
    return null;
  }
  const mip = tex.mipmaps[0];
  const nextData = new Uint8Array(mip.data);
  const nextBase = tex.userData?.basePixels ? new Uint8Array(tex.userData.basePixels) : new Uint8Array(nextData);
  const nextUserData = {
    ...(tex.userData || {}),
    basePixels: nextBase,
  };
  delete nextUserData.paintSpaceId;
  delete nextUserData.paintFolderId;
  const TexCtor = tex.constructor;
  const cloned = new TexCtor(null, {
    mipmaps: [{ data: nextData, width: mip.width, height: mip.height }],
    width: tex.width || mip.width,
    height: tex.height || mip.height,
    wrapS: tex.wrapS || 'clamp',
    wrapT: tex.wrapT || 'clamp',
    texCoord: tex.texCoord ?? 0,
    repeat: tex.repeat ? { x: tex.repeat.x, y: tex.repeat.y } : undefined,
    offset: tex.offset ? { x: tex.offset.x, y: tex.offset.y } : undefined,
    center: tex.center ? { x: tex.center.x, y: tex.center.y } : undefined,
    rotation: tex.rotation ?? 0,
    minFilter: tex.minFilter || 'linear-mipmap',
    magFilter: tex.magFilter || 'linear',
    flipY: tex.flipY === true,
    colorSpace: tex.colorSpace || 'srgb',
    userData: nextUserData,
  });
  if (tex.name) cloned.name = tex.name;
  cloned.needsUpdate = true;
  return cloned;
}
