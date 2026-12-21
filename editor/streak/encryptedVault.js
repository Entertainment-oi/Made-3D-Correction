import {
  STREAK_STORAGE_KEY,
  createDefaultStreakState,
  normalizeStreakState,
  loadStreakState,
  saveStreakState,
  registerStreakBackupScheduler,
  registerStreakSignatureHook,
} from './streakState.js';

export const VAULT_FOLDER_NAME = 'Made3D No borrar';
export const VAULT_FILE_NAME = 'profile.m3dvault';
export const STREAK_VAULT_STORAGE_KEY = 'made3d_streak_vault_v1';
export const STREAK_SIG_STORAGE_KEY = 'made3d_streak_sig_v1';
export const PROFILES_META_STORAGE_KEY = 'made3d_profiles_meta_v1';

export const PROFILE_AVATARS = Object.freeze([
  '😊', '🦊', '🐱', '🐼', '🐉', '⭐', '🎄', '🎨', '🚀', '🔥',
]);
export const PROFILE_COLORS = Object.freeze([
  '#5b78bd', '#f59e0b', '#10b981', '#ef4444', '#a855f7', '#06b6d4', '#ec4899', '#84cc16',
]);

const VAULT_MAGIC = 'M3DV1';
const PBKDF2_ITERATIONS = 30000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const SAVE_DEBOUNCE_MS = 350;
const MAX_PROFILES = 8;

// Built-in client passphrase assembled from segments so plain string grep won't spot it directly.
// Note: client-side encryption stops casual viewing/editing and detects tampering;
// for full anti-cheat guarantees against binary reverse engineering, combine with a server/cloud backend.
const _K_PARTS = ['M3d', '::Vlt', '-2026', '#NoB', 'orrar', '!9xQ'];

// In-memory cache of decrypted v2 profile states so switching profiles stays fast and safe.
let _cachedProfilesMap = null; // Map<profileId, { meta, state }>
let _activeProfileId = 'default';

function getBaseSecret(overrideSecret) {
  const nativeSecret = getNativeVaultKey();
  const base = _K_PARTS.join('');
  if (typeof overrideSecret === 'string' && overrideSecret.length > 0) {
    return `${base}|${overrideSecret}`;
  }
  return nativeSecret ? `${base}|${nativeSecret}` : base;
}

function getDefaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

function getNativeBridge(overrideBridge) {
  if (overrideBridge !== undefined) return overrideBridge;
  try {
    return typeof window !== 'undefined' ? window.Made3DNative || null : null;
  } catch (_) {
    return null;
  }
}

function getNativeVaultKey() {
  try {
    const bridge = getNativeBridge();
    if (bridge && typeof bridge.getVaultKey === 'function') {
      const k = bridge.getVaultKey();
      return typeof k === 'string' && k.length > 0 ? k : '';
    }
  } catch (_) {
    /* ignore */
  }
  return '';
}

export function isNativeVaultAvailable(nativeBridge) {
  const bridge = getNativeBridge(nativeBridge);
  return Boolean(
    bridge &&
      typeof bridge.vaultSave === 'function' &&
      typeof bridge.vaultLoad === 'function'
  );
}

export function isNativeVaultAccessGranted(nativeBridge) {
  const bridge = getNativeBridge(nativeBridge);
  if (!isNativeVaultAvailable(bridge)) return true;
  if (typeof bridge.vaultHasAccess !== 'function') return true;
  try {
    return Boolean(bridge.vaultHasAccess());
  } catch (_) {
    return false;
  }
}

export function requestNativeVaultAccess(nativeBridge) {
  const bridge = getNativeBridge(nativeBridge);
  if (!bridge || typeof bridge.requestVaultAccess !== 'function') return false;
  try {
    bridge.requestVaultAccess();
    return true;
  } catch (_) {
    return false;
  }
}

function getSubtleCrypto() {
  try {
    return globalThis?.crypto?.subtle || null;
  } catch (_) {
    return null;
  }
}

function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < arr.length; i += chunk) {
    binary += String.fromCharCode(...arr.subarray(i, i + chunk));
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(arr).toString('base64');
}

function base64ToBytes(b64) {
  if (typeof b64 !== 'string' || !b64) {
    throw new Error('Invalid base64 payload');
  }
  if (typeof atob === 'function') {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

function getTextEncoder() {
  return new TextEncoder();
}

function getTextDecoder() {
  return new TextDecoder();
}

function sanitizeProfileName(name, fallback = 'Perfil 1') {
  const cleaned = String(name ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  return cleaned || fallback;
}

function sanitizeAvatar(avatar) {
  const s = String(avatar ?? '').trim();
  return PROFILE_AVATARS.includes(s) ? s : PROFILE_AVATARS[0];
}

function sanitizeColor(color) {
  const s = String(color ?? '').trim();
  return PROFILE_COLORS.includes(s) ? s : PROFILE_COLORS[0];
}

function buildProfileMeta(raw, state, now = Date.now(), index = 0) {
  const normState = normalizeStreakState(state || createDefaultStreakState(now), now);
  return {
    id: String(raw?.id || (index === 0 ? 'default' : `p_${now.toString(36)}_${index}`)),
    name: sanitizeProfileName(raw?.name, `Perfil ${index + 1}`),
    avatar: sanitizeAvatar(raw?.avatar),
    color: sanitizeColor(raw?.color || PROFILE_COLORS[index % PROFILE_COLORS.length]),
    createdAt: Number(raw?.createdAt) || now,
    updatedAt: Number(normState.updatedAt) || Number(raw?.updatedAt) || now,
    coins: Number(normState.coins) || 0,
    totalStreak: Number(normState.totalStreak) || 0,
    petsCount: Array.isArray(normState.ownedPets) ? normState.ownedPets.length : 1,
    accCount: Array.isArray(normState.ownedAccessories) ? normState.ownedAccessories.length : 0,
  };
}

function emitProfilesUpdated(metaList, activeId) {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent('made3d:profiles-updated', {
          detail: { activeProfileId: activeId, profiles: metaList },
        })
      );
    }
  } catch (_) {
    /* ignore */
  }
}

function readStoredProfilesMeta(storage = getDefaultStorage(), now = Date.now()) {
  if (!storage || typeof storage.getItem !== 'function') {
    return null;
  }
  try {
    const raw = storage.getItem(PROFILES_META_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) return null;
    const profiles = parsed.profiles.map((p, i) => ({
      id: String(p?.id || `p_${i}`),
      name: sanitizeProfileName(p?.name, `Perfil ${i + 1}`),
      avatar: sanitizeAvatar(p?.avatar),
      color: sanitizeColor(p?.color || PROFILE_COLORS[i % PROFILE_COLORS.length]),
      createdAt: Number(p?.createdAt) || now,
      updatedAt: Number(p?.updatedAt) || now,
      coins: Math.max(0, Number(p?.coins) || 0),
      totalStreak: Math.max(0, Number(p?.totalStreak) || 0),
      petsCount: Math.max(1, Number(p?.petsCount) || 1),
      accCount: Math.max(0, Number(p?.accCount) || 0),
    }));
    const activeProfileId = profiles.some((p) => p.id === parsed.activeProfileId)
      ? parsed.activeProfileId
      : profiles[0].id;
    return { activeProfileId, profiles };
  } catch (_) {
    return null;
  }
}

function writeStoredProfilesMeta(activeId, metaList, storage = getDefaultStorage()) {
  if (!storage || typeof storage.setItem !== 'function') return;
  try {
    storage.setItem(
      PROFILES_META_STORAGE_KEY,
      JSON.stringify({ activeProfileId: activeId, profiles: metaList })
    );
  } catch (_) {
    /* ignore */
  }
}

export function loadProfilesRegistry({ storage = getDefaultStorage(), now = Date.now() } = {}) {
  const stored = readStoredProfilesMeta(storage, now);
  const currentState = loadStreakState({ storage, now });

  if (stored && stored.profiles.length > 0) {
    const profiles = stored.profiles.map((p) =>
      p.id === stored.activeProfileId ? buildProfileMeta(p, currentState, now) : p
    );
    _activeProfileId = stored.activeProfileId;
    writeStoredProfilesMeta(_activeProfileId, profiles, storage);
    return { activeProfileId: _activeProfileId, profiles };
  }

  const starterMeta = buildProfileMeta(
    { id: 'default', name: 'Perfil 1', avatar: '😊', color: PROFILE_COLORS[0], createdAt: now },
    currentState,
    now,
    0
  );
  _activeProfileId = starterMeta.id;
  writeStoredProfilesMeta(_activeProfileId, [starterMeta], storage);
  return { activeProfileId: _activeProfileId, profiles: [starterMeta] };
}

export function getActiveProfileMeta({ storage = getDefaultStorage(), now = Date.now() } = {}) {
  const reg = loadProfilesRegistry({ storage, now });
  return reg.profiles.find((p) => p.id === reg.activeProfileId) || reg.profiles[0];
}

function ensureCachedMap(storage = getDefaultStorage(), now = Date.now()) {
  const reg = loadProfilesRegistry({ storage, now });
  const currentState = loadStreakState({ storage, now });
  if (!_cachedProfilesMap) {
    _cachedProfilesMap = new Map();
  }
  for (let i = 0; i < reg.profiles.length; i += 1) {
    const meta = reg.profiles[i];
    if (meta.id === reg.activeProfileId) {
      _cachedProfilesMap.set(meta.id, {
        meta: buildProfileMeta(meta, currentState, now, i),
        state: currentState,
      });
    } else if (!_cachedProfilesMap.has(meta.id)) {
      _cachedProfilesMap.set(meta.id, {
        meta,
        state: createDefaultStreakState(meta.createdAt || now),
      });
    }
  }
  // Remove stale IDs not in registry
  const validIds = new Set(reg.profiles.map((p) => p.id));
  for (const k of Array.from(_cachedProfilesMap.keys())) {
    if (!validIds.has(k)) _cachedProfilesMap.delete(k);
  }
  _activeProfileId = reg.activeProfileId;
  return _cachedProfilesMap;
}

/**
 * Fast synchronous keyed signature used to detect casual edits to localStorage JSON.
 */
export function computeStateSignature(rawJson, { secret } = {}) {
  const input = `${getBaseSecret(secret)}|${String(rawJson ?? '')}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + ((i * 31) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    h2 = ((h2 << 13) | (h2 >>> 19)) >>> 0;
  }
  return `s1_${h1.toString(36)}_${h2.toString(36)}_${input.length.toString(36)}`;
}

async function deriveAesKey(saltBytes, secret) {
  const subtle = getSubtleCrypto();
  if (!subtle) {
    throw new Error('Web Crypto API unavailable');
  }
  const keyMaterial = await subtle.importKey(
    'raw',
    getTextEncoder().encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts either a single streak state or a v2 multi-profile vault bundle into an
 * opaque AES-256-GCM authenticated envelope: `M3DV1.<saltB64>.<ivB64>.<cipherB64>`.
 * Modifying any single byte invalidates the GCM auth tag and fails decryption.
 */
export async function encryptVaultPayload(stateOrBundle, { secret, now = Date.now() } = {}) {
  const subtle = getSubtleCrypto();
  if (!subtle || typeof globalThis?.crypto?.getRandomValues !== 'function') {
    throw new Error('Web Crypto API unavailable');
  }
  const salt = new Uint8Array(SALT_BYTES);
  const iv = new Uint8Array(IV_BYTES);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(salt, getBaseSecret(secret));
  const payloadObj =
    stateOrBundle && typeof stateOrBundle === 'object' && Array.isArray(stateOrBundle.profiles)
      ? {
          v: 2,
          savedAt: Number(now) || Date.now(),
          activeProfileId: String(stateOrBundle.activeProfileId || stateOrBundle.profiles[0]?.id || 'default'),
          profiles: stateOrBundle.profiles,
        }
      : {
          v: 1,
          savedAt: Number(now) || Date.now(),
          state: stateOrBundle,
        };

  const encrypted = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    getTextEncoder().encode(JSON.stringify(payloadObj))
  );
  return `${VAULT_MAGIC}.${bytesToBase64(salt)}.${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(encrypted))}`;
}

/**
 * Decrypts and authenticates an `M3DV1.*` vault envelope (supports both v1 single-state
 * and v2 multi-profile bundles). Returns `{ v, activeProfileId, profiles, state, savedAt }`
 * on success, or `null` if invalid/corrupted/tampered.
 */
export async function decryptVaultPayload(envelope, { secret, now = Date.now() } = {}) {
  if (typeof envelope !== 'string') return null;
  const trimmed = envelope.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 4 || parts[0] !== VAULT_MAGIC) return null;

  const subtle = getSubtleCrypto();
  if (!subtle) return null;

  try {
    const salt = base64ToBytes(parts[1]);
    const iv = base64ToBytes(parts[2]);
    const cipherBytes = base64ToBytes(parts[3]);
    if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || cipherBytes.length < 16) {
      return null;
    }
    const key = await deriveAesKey(salt, getBaseSecret(secret));
    const plainBuf = await subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
    const parsed = JSON.parse(getTextDecoder().decode(plainBuf));
    if (!parsed || typeof parsed !== 'object') return null;

    if (parsed.v === 2 && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
      const profiles = parsed.profiles
        .filter((p) => p && typeof p === 'object' && p.state)
        .map((p, i) => {
          const normState = normalizeStreakState(p.state, now);
          const meta = buildProfileMeta(p, normState, now, i);
          return { ...meta, state: normState };
        });
      if (profiles.length === 0) return null;
      const activeId = profiles.some((p) => p.id === parsed.activeProfileId)
        ? parsed.activeProfileId
        : profiles[0].id;
      const activeProfile = profiles.find((p) => p.id === activeId) || profiles[0];
      return {
        v: 2,
        activeProfileId: activeId,
        profiles,
        state: activeProfile.state,
        savedAt: Number(parsed.savedAt) || Number(activeProfile.state.updatedAt) || 0,
      };
    }

    if (!parsed.state) return null;
    const normState = normalizeStreakState(parsed.state, now);
    const meta = buildProfileMeta({ id: 'default', name: 'Perfil 1', createdAt: now }, normState, now, 0);
    return {
      v: 1,
      activeProfileId: meta.id,
      profiles: [{ ...meta, state: normState }],
      state: normState,
      savedAt: Number(parsed.savedAt) || Number(normState.updatedAt) || 0,
    };
  } catch (_) {
    return null;
  }
}

async function hydrateCacheFromVault(storage = getDefaultStorage(), nativeBridge, secret, now = Date.now()) {
  const candidates = [];
  const bridge = getNativeBridge(nativeBridge);

  if (isNativeVaultAvailable(bridge)) {
    try {
      const nativeRaw = await Promise.resolve(bridge.vaultLoad(VAULT_FOLDER_NAME, VAULT_FILE_NAME));
      if (typeof nativeRaw === 'string' && nativeRaw.trim()) {
        const decoded = await decryptVaultPayload(nativeRaw, { secret, now });
        if (decoded) candidates.push({ source: 'native', ...decoded });
      }
    } catch (_) {
      /* ignore native IO errors */
    }
  }

  let localVaultRaw = null;
  if (storage && typeof storage.getItem === 'function') {
    try {
      localVaultRaw = storage.getItem(STREAK_VAULT_STORAGE_KEY);
    } catch (_) {
      localVaultRaw = null;
    }
  }
  if (localVaultRaw) {
    const decoded = await decryptVaultPayload(localVaultRaw, { secret, now });
    if (decoded) candidates.push({ source: 'local_vault', ...decoded });
  }

  candidates.sort((a, b) => (b.savedAt || b.state?.updatedAt || 0) - (a.savedAt || a.state?.updatedAt || 0));
  return { bestVault: candidates[0] || null, localVaultRaw };
}

/**
 * Encrypts and persists ALL profiles (with the supplied state updating the active slot)
 * both to localStorage vault mirror and, inside the Android native APK, to
 * `Made3D No borrar/profile.m3dvault`.
 */
export async function persistStreakVault(
  state,
  { storage = getDefaultStorage(), nativeBridge, secret, now = Date.now(), profilesBundle = null } = {}
) {
  try {
    let bundle = profilesBundle;
    if (!bundle) {
      const reg = loadProfilesRegistry({ storage, now });
      const map = ensureCachedMap(storage, now);
      const normState = normalizeStreakState(state, now);
      const activeId = reg.activeProfileId;
      const existingEntry = map.get(activeId);
      const nextMeta = buildProfileMeta(existingEntry?.meta || { id: activeId }, normState, now);
      map.set(activeId, { meta: nextMeta, state: normState });

      const profiles = reg.profiles.map((p) => {
        const entry = map.get(p.id);
        if (p.id === activeId) {
          return { ...nextMeta, state: normState };
        }
        return { ...(entry?.meta || p), state: normalizeStreakState(entry?.state || createDefaultStreakState(now), now) };
      });
      writeStoredProfilesMeta(
        activeId,
        profiles.map(({ state: _s, ...m }) => m),
        storage
      );
      bundle = { activeProfileId: activeId, profiles };
    }

    const envelope = await encryptVaultPayload(bundle, { secret, now });
    if (storage && typeof storage.setItem === 'function') {
      try {
        storage.setItem(STREAK_VAULT_STORAGE_KEY, envelope);
      } catch (_) {
        /* ignore quota errors */
      }
    }
    const bridge = getNativeBridge(nativeBridge);
    if (isNativeVaultAvailable(bridge)) {
      try {
        await Promise.resolve(bridge.vaultSave(VAULT_FOLDER_NAME, VAULT_FILE_NAME, envelope));
      } catch (_) {
        /* ignore native IO errors */
      }
    }
    return envelope;
  } catch (_) {
    return null;
  }
}

let _debounceTimer = null;
let _pendingState = null;

export function scheduleStreakVaultSave(state) {
  _pendingState = state;
  if (_debounceTimer) clearTimeout(_debounceTimer);
  _debounceTimer = setTimeout(() => {
    const next = _pendingState;
    _pendingState = null;
    _debounceTimer = null;
    if (next) {
      void persistStreakVault(next);
    }
  }, SAVE_DEBOUNCE_MS);
  _debounceTimer?.unref?.();
}

/**
 * Restores all profiles and the active profile state from the encrypted vault
 * (`Made3D No borrar/profile.m3dvault` on Android APK or encrypted mirror in localStorage)
 * when localStorage is wiped, tampered with, or older than the vault backup.
 */
export async function restoreStreakFromVault({
  storage = getDefaultStorage(),
  nativeBridge,
  secret,
  now = Date.now(),
} = {}) {
  // Capture localStorage synchronously BEFORE any await so boot-time default saves
  // in floatingPet/streakModal never mask a wiped or tampered localStorage.
  let localRaw = null;
  let localSig = null;
  if (storage && typeof storage.getItem === 'function') {
    try {
      localRaw = storage.getItem(STREAK_STORAGE_KEY);
      localSig = storage.getItem(STREAK_SIG_STORAGE_KEY);
    } catch (_) {
      /* ignore */
    }
  }

  const localMissing = !localRaw;
  const localTampered = Boolean(
    localRaw && localSig && localSig !== computeStateSignature(localRaw, { secret })
  );

  let localState = null;
  if (!localMissing) {
    try {
      localState = normalizeStreakState(JSON.parse(localRaw), now);
    } catch (_) {
      localState = null;
    }
  }

  const bridge = getNativeBridge(nativeBridge);
  const { bestVault, localVaultRaw } = await hydrateCacheFromVault(storage, bridge, secret, now);

  if (bestVault) {
    // Hydrate in-memory multi-profile cache from the decrypted vault.
    _cachedProfilesMap = new Map();
    for (const p of bestVault.profiles) {
      const { state: pState, ...meta } = p;
      _cachedProfilesMap.set(meta.id, { meta, state: pState });
    }
    _activeProfileId = bestVault.activeProfileId;

    const activeEntry =
      bestVault.profiles.find((p) => p.id === bestVault.activeProfileId) || bestVault.profiles[0];
    const vaultTs = Number(activeEntry.state.updatedAt || bestVault.savedAt || 0);
    const localTs = Number(localState?.updatedAt || 0);
    const shouldRestore =
      localMissing ||
      !localState ||
      localTampered ||
      vaultTs > localTs;

    const metaList = bestVault.profiles.map(({ state: _s, ...m }) => m);

    if (shouldRestore) {
      writeStoredProfilesMeta(bestVault.activeProfileId, metaList, storage);
      const restored = saveStreakState(activeEntry.state, {
        storage,
        now: vaultTs || now,
        skipBackup: true,
      });
      if (bestVault.source === 'native' && storage && typeof storage.setItem === 'function') {
        void persistStreakVault(restored, {
          storage,
          nativeBridge: null,
          secret,
          now: vaultTs || now,
          profilesBundle: { activeProfileId: bestVault.activeProfileId, profiles: bestVault.profiles },
        });
      }
      emitProfilesUpdated(metaList, bestVault.activeProfileId);
      return {
        restored: true,
        reason: localTampered ? 'tampered' : localMissing || !localState ? 'missing' : 'newer_vault',
        source: bestVault.source,
        state: restored,
        profiles: metaList,
        activeProfileId: bestVault.activeProfileId,
      };
    }

    // Keep local active profile state (it's newer & valid) and sync metadata + vault if needed.
    const nextMetaList = metaList.map((m) =>
      m.id === bestVault.activeProfileId ? buildProfileMeta(m, localState, now) : m
    );
    _cachedProfilesMap.set(bestVault.activeProfileId, {
      meta: nextMetaList.find((m) => m.id === bestVault.activeProfileId),
      state: localState,
    });
    writeStoredProfilesMeta(bestVault.activeProfileId, nextMetaList, storage);
    emitProfilesUpdated(nextMetaList, bestVault.activeProfileId);

    if (!localVaultRaw || bestVault.v === 1 || (isNativeVaultAvailable(bridge) && bestVault.source !== 'native')) {
      const bundle = {
        activeProfileId: bestVault.activeProfileId,
        profiles: bestVault.profiles.map((p) =>
          p.id === bestVault.activeProfileId
            ? { ...buildProfileMeta(p, localState, now), state: localState }
            : p
        ),
      };
      void persistStreakVault(localState, {
        storage,
        nativeBridge: bridge,
        secret,
        now: localTs || now,
        profilesBundle: bundle,
      });
    }
    return {
      restored: false,
      reason: 'local_current',
      source: 'local',
      state: localState,
      profiles: nextMetaList,
      activeProfileId: bestVault.activeProfileId,
    };
  }

  // First-time migration: no valid vault exists yet, so keep existing local data as Perfil 1!
  const current = localState || loadStreakState({ storage, now });
  if (localRaw && !localSig && storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(STREAK_SIG_STORAGE_KEY, computeStateSignature(localRaw, { secret }));
    } catch (_) {
      /* ignore */
    }
  }
  const starterMeta = buildProfileMeta(
    { id: 'default', name: 'Perfil 1', avatar: '😊', color: PROFILE_COLORS[0], createdAt: now },
    current,
    now,
    0
  );
  _activeProfileId = starterMeta.id;
  _cachedProfilesMap = new Map([[starterMeta.id, { meta: starterMeta, state: current }]]);
  writeStoredProfilesMeta(starterMeta.id, [starterMeta], storage);
  await persistStreakVault(current, {
    storage,
    nativeBridge: bridge,
    secret,
    now,
    profilesBundle: { activeProfileId: starterMeta.id, profiles: [{ ...starterMeta, state: current }] },
  });
  emitProfilesUpdated([starterMeta], starterMeta.id);
  return {
    restored: false,
    reason: 'migrated',
    source: 'local',
    state: current,
    profiles: [starterMeta],
    activeProfileId: starterMeta.id,
  };
}

/**
 * Ensures the in-memory profile cache has full states for all inactive profiles.
 */
async function ensureHydratedProfiles(storage = getDefaultStorage(), nativeBridge, secret, now = Date.now()) {
  const reg = loadProfilesRegistry({ storage, now });
  if (!_cachedProfilesMap || _cachedProfilesMap.size < reg.profiles.length) {
    const { bestVault } = await hydrateCacheFromVault(storage, nativeBridge, secret, now);
    if (bestVault) {
      if (!_cachedProfilesMap) _cachedProfilesMap = new Map();
      for (const p of bestVault.profiles) {
        if (p.id === reg.activeProfileId) continue;
        const { state: pState, ...meta } = p;
        _cachedProfilesMap.set(meta.id, { meta, state: pState });
      }
    }
  }
  return ensureCachedMap(storage, now);
}

/**
 * Creates a brand-new profile with a fresh starter pet and switches to it immediately.
 */
export async function createProfile({
  name,
  avatar,
  color,
  storage = getDefaultStorage(),
  nativeBridge,
  secret,
  now = Date.now(),
} = {}) {
  const map = await ensureHydratedProfiles(storage, nativeBridge, secret, now);
  const reg = loadProfilesRegistry({ storage, now });
  if (reg.profiles.length >= MAX_PROFILES) {
    return { ok: false, reason: 'max_profiles' };
  }

  // Save current active profile into map first
  const curState = loadStreakState({ storage, now });
  const curMeta = buildProfileMeta(
    reg.profiles.find((p) => p.id === reg.activeProfileId) || { id: reg.activeProfileId },
    curState,
    now
  );
  map.set(curMeta.id, { meta: curMeta, state: curState });

  const id = `p_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const freshState = createDefaultStreakState(now);
  const nextMeta = buildProfileMeta(
    {
      id,
      name: sanitizeProfileName(name, `Perfil ${reg.profiles.length + 1}`),
      avatar: sanitizeAvatar(avatar || PROFILE_AVATARS[reg.profiles.length % PROFILE_AVATARS.length]),
      color: sanitizeColor(color || PROFILE_COLORS[reg.profiles.length % PROFILE_COLORS.length]),
      createdAt: now,
    },
    freshState,
    now,
    reg.profiles.length
  );
  map.set(id, { meta: nextMeta, state: freshState });

  const orderedIds = [...reg.profiles.map((p) => p.id), id];
  const bundleProfiles = orderedIds.map((pid) => {
    const entry = map.get(pid);
    return { ...entry.meta, state: entry.state };
  });
  const metaList = bundleProfiles.map(({ state: _s, ...m }) => m);

  _activeProfileId = id;
  writeStoredProfilesMeta(id, metaList, storage);
  const saved = saveStreakState(freshState, { storage, now, skipBackup: true });
  await persistStreakVault(saved, {
    storage,
    nativeBridge,
    secret,
    now,
    profilesBundle: { activeProfileId: id, profiles: bundleProfiles },
  });
  emitProfilesUpdated(metaList, id);
  return { ok: true, profile: nextMeta, state: saved, profiles: metaList, activeProfileId: id };
}

/**
 * Switches to another saved profile, preserving the previous profile inside the encrypted vault.
 */
export async function switchProfile(
  targetId,
  { storage = getDefaultStorage(), nativeBridge, secret, now = Date.now() } = {}
) {
  const map = await ensureHydratedProfiles(storage, nativeBridge, secret, now);
  const reg = loadProfilesRegistry({ storage, now });
  if (!reg.profiles.some((p) => p.id === targetId)) {
    return { ok: false, reason: 'not_found' };
  }
  if (targetId === reg.activeProfileId) {
    return { ok: true, state: loadStreakState({ storage, now }), profiles: reg.profiles, activeProfileId: targetId };
  }

  // Persist current active state into its slot before switching
  const curState = loadStreakState({ storage, now });
  const curMeta = buildProfileMeta(
    reg.profiles.find((p) => p.id === reg.activeProfileId) || { id: reg.activeProfileId },
    curState,
    now
  );
  map.set(curMeta.id, { meta: curMeta, state: curState });

  const targetEntry = map.get(targetId);
  if (!targetEntry) return { ok: false, reason: 'not_found' };

  const targetState = normalizeStreakState(targetEntry.state, now);
  const targetMeta = buildProfileMeta(targetEntry.meta, targetState, now);
  map.set(targetId, { meta: targetMeta, state: targetState });

  const bundleProfiles = reg.profiles.map((p) => {
    const entry = map.get(p.id);
    return { ...entry.meta, state: entry.state };
  });
  const metaList = bundleProfiles.map(({ state: _s, ...m }) => m);

  _activeProfileId = targetId;
  writeStoredProfilesMeta(targetId, metaList, storage);
  const loaded = saveStreakState(targetState, { storage, now: Number(targetState.updatedAt) || now, skipBackup: true });
  await persistStreakVault(loaded, {
    storage,
    nativeBridge,
    secret,
    now,
    profilesBundle: { activeProfileId: targetId, profiles: bundleProfiles },
  });
  emitProfilesUpdated(metaList, targetId);
  return { ok: true, profile: targetMeta, state: loaded, profiles: metaList, activeProfileId: targetId };
}

/**
 * Renames a profile and optionally updates its avatar/color.
 */
export async function renameProfile(
  targetId,
  newName,
  { avatar, color, storage = getDefaultStorage(), nativeBridge, secret, now = Date.now() } = {}
) {
  const map = await ensureHydratedProfiles(storage, nativeBridge, secret, now);
  const reg = loadProfilesRegistry({ storage, now });
  const idx = reg.profiles.findIndex((p) => p.id === targetId);
  if (idx < 0) return { ok: false, reason: 'not_found' };

  const entry = map.get(targetId);
  const state =
    targetId === reg.activeProfileId
      ? loadStreakState({ storage, now })
      : normalizeStreakState(entry?.state || createDefaultStreakState(now), now);
  const updatedMeta = buildProfileMeta(
    {
      ...reg.profiles[idx],
      name: sanitizeProfileName(newName, reg.profiles[idx].name),
      avatar: avatar ? sanitizeAvatar(avatar) : reg.profiles[idx].avatar,
      color: color ? sanitizeColor(color) : reg.profiles[idx].color,
    },
    state,
    now,
    idx
  );
  map.set(targetId, { meta: updatedMeta, state });

  const bundleProfiles = reg.profiles.map((p) => {
    const e = map.get(p.id);
    return { ...e.meta, state: e.state };
  });
  const metaList = bundleProfiles.map(({ state: _s, ...m }) => m);

  writeStoredProfilesMeta(reg.activeProfileId, metaList, storage);
  await persistStreakVault(loadStreakState({ storage, now }), {
    storage,
    nativeBridge,
    secret,
    now,
    profilesBundle: { activeProfileId: reg.activeProfileId, profiles: bundleProfiles },
  });
  emitProfilesUpdated(metaList, reg.activeProfileId);
  return { ok: true, profile: updatedMeta, profiles: metaList, activeProfileId: reg.activeProfileId };
}

/**
 * Deletes a saved profile (keeps at least 1 profile alive).
 */
export async function deleteProfile(
  targetId,
  { storage = getDefaultStorage(), nativeBridge, secret, now = Date.now() } = {}
) {
  const map = await ensureHydratedProfiles(storage, nativeBridge, secret, now);
  const reg = loadProfilesRegistry({ storage, now });
  if (reg.profiles.length <= 1) return { ok: false, reason: 'last_profile' };
  if (!reg.profiles.some((p) => p.id === targetId)) return { ok: false, reason: 'not_found' };

  // Save current active profile before deleting if it's not the target
  if (targetId !== reg.activeProfileId) {
    const curState = loadStreakState({ storage, now });
    const curMeta = buildProfileMeta(
      reg.profiles.find((p) => p.id === reg.activeProfileId),
      curState,
      now
    );
    map.set(curMeta.id, { meta: curMeta, state: curState });
  }

  map.delete(targetId);
  const remaining = reg.profiles.filter((p) => p.id !== targetId);
  const nextActiveId = targetId === reg.activeProfileId ? remaining[0].id : reg.activeProfileId;

  const bundleProfiles = remaining.map((p) => {
    const e = map.get(p.id);
    return { ...e.meta, state: e.state };
  });
  const metaList = bundleProfiles.map(({ state: _s, ...m }) => m);

  _activeProfileId = nextActiveId;
  writeStoredProfilesMeta(nextActiveId, metaList, storage);
  const nextActiveState =
    targetId === reg.activeProfileId
      ? saveStreakState(map.get(nextActiveId).state, {
          storage,
          now: Number(map.get(nextActiveId).state.updatedAt) || now,
          skipBackup: true,
        })
      : loadStreakState({ storage, now });

  await persistStreakVault(nextActiveState, {
    storage,
    nativeBridge,
    secret,
    now,
    profilesBundle: { activeProfileId: nextActiveId, profiles: bundleProfiles },
  });
  emitProfilesUpdated(metaList, nextActiveId);
  return { ok: true, state: nextActiveState, profiles: metaList, activeProfileId: nextActiveId };
}

let _vaultInitialized = false;
let _vaultRestorePromise = null;

/**
 * Installs synchronous tamper signature + debounced encrypted vault backup hooks,
 * and triggers one-time startup recovery from `Made3D No borrar/profile.m3dvault` (or local vault).
 */
export function initStreakVaultSync() {
  if (!_vaultInitialized) {
    _vaultInitialized = true;
    registerStreakSignatureHook((rawJson, storage) => {
      if (!storage || typeof storage.setItem !== 'function') return;
      try {
        storage.setItem(STREAK_SIG_STORAGE_KEY, computeStateSignature(rawJson));
      } catch (_) {
        /* ignore */
      }
    });
    registerStreakBackupScheduler(scheduleStreakVaultSave);
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('pagehide', () => {
        if (_pendingState) {
          const next = _pendingState;
          _pendingState = null;
          if (_debounceTimer) clearTimeout(_debounceTimer);
          _debounceTimer = null;
          void persistStreakVault(next);
        }
      });
    }
  }
  if (!_vaultRestorePromise) {
    _vaultRestorePromise = restoreStreakFromVault().catch(() => ({
      restored: false,
      reason: 'error',
    }));
  }
  return _vaultRestorePromise;
}
