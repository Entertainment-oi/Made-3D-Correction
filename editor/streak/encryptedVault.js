import {
  STREAK_STORAGE_KEY,
  createDefaultStreakState,
  normalizeStreakState,
  loadStreakState,
  saveStreakState,
  registerStreakBackupScheduler,
  registerStreakSignatureHook,
} from './streakState.js';
import {
  PROFILE_BANNERS,
  PROFILE_AVATAR_ITEMS,
  CHRISTMAS_PASS_BANNERS,
  CHRISTMAS_PASS_AVATARS,
  getProfileBannerDef,
  getProfileAvatarDef,
  isChristmasPassExpired,
} from './catalog.js';

export const VAULT_FOLDER_NAME = 'Made3D No borrar';
export const VAULT_FILE_NAME = 'profile.m3dvault';
export const STREAK_VAULT_STORAGE_KEY = 'made3d_streak_vault_v1';
export const STREAK_SIG_STORAGE_KEY = 'made3d_streak_sig_v1';
export const PROFILES_META_STORAGE_KEY = 'made3d_profiles_meta_v1';
export const MAX_PROFILES = 8;

const DEFAULT_FREE_BANNERS = Object.freeze(
  PROFILE_BANNERS.filter((b) => !b.passOnly && (b.price || 0) === 0).map((b) => b.id)
);
const DEFAULT_FREE_AVATARS = Object.freeze(
  PROFILE_AVATAR_ITEMS.filter((a) => !a.passOnly && (a.price || 0) === 0).map((a) => a.id)
);

export const PROFILE_AVATARS = Object.freeze(PROFILE_AVATAR_ITEMS.map((a) => a.emoji));
export const PROFILE_COLORS = Object.freeze([
  '#5b78bd', '#f59e0b', '#10b981', '#ef4444', '#a855f7', '#06b6d4', '#ec4899', '#84cc16',
]);

const VAULT_MAGIC = 'M3DV1';
const PBKDF2_ITERATIONS = 30000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const SAVE_DEBOUNCE_MS = 350;

// Built-in client passphrase assembled from segments so plain string grep won't spot it directly.
const _K_PARTS = ['M3d', '::Vlt', '-2026', '#NoB', 'orrar', '!9xQ'];

// In-memory cache of decrypted v2 profile states so switching profiles stays fast and safe.
let _cachedProfilesMap = null; // Map<profileId, { meta, state }>
let _cachedAccount = null; // { unlockedSlots, ownedBanners, ownedAvatars, passProfileBonusGranted }
let _activeProfileId = 'default';

export function getProfileSlotPrice(currentSlots = 1) {
  const n = Math.max(1, Number(currentSlots) || 1);
  if (n >= MAX_PROFILES) return 0;
  if (n === 1) return 150;
  if (n === 2) return 250;
  if (n === 3) return 350;
  return 450;
}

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

/**
 * Returns true when running inside the Android native APK (`window.Made3DNative` exists)
 * on an older build that does not yet include `vaultSave` / `vaultLoad`.
 */
export function isOutdatedNativeApk(nativeBridge) {
  const bridge = getNativeBridge(nativeBridge);
  return Boolean(bridge && !isNativeVaultAvailable(bridge));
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
    .slice(0, 25);
  return cleaned || fallback;
}

function sanitizeAvatar(avatar) {
  const s = String(avatar ?? '').trim();
  const def = PROFILE_AVATAR_ITEMS.find((a) => a.emoji === s || a.id === s);
  return def ? def.emoji : PROFILE_AVATAR_ITEMS[0].emoji;
}

function sanitizeBanner(bannerId) {
  const s = String(bannerId ?? '').trim();
  return PROFILE_BANNERS.some((b) => b.id === s) ? s : PROFILE_BANNERS[0].id;
}

function sanitizeColor(color) {
  const s = String(color ?? '').trim();
  return PROFILE_COLORS.includes(s) ? s : PROFILE_COLORS[0];
}

function normalizeAccount(raw, minSlots = 1) {
  const bannersSet = new Set(DEFAULT_FREE_BANNERS);
  if (Array.isArray(raw?.ownedBanners)) {
    for (const id of raw.ownedBanners) {
      if (PROFILE_BANNERS.some((b) => b.id === id)) bannersSet.add(id);
    }
  }
  const avatarsSet = new Set(DEFAULT_FREE_AVATARS);
  if (Array.isArray(raw?.ownedAvatars)) {
    for (const idOrEmoji of raw.ownedAvatars) {
      const def = PROFILE_AVATAR_ITEMS.find((a) => a.id === idOrEmoji || a.emoji === idOrEmoji);
      if (def) avatarsSet.add(def.id);
    }
  }
  const unlockedSlots = Math.max(
    1,
    Math.min(MAX_PROFILES, Math.max(Number(raw?.unlockedSlots) || 1, Number(minSlots) || 1))
  );
  return {
    unlockedSlots,
    ownedBanners: Array.from(bannersSet),
    ownedAvatars: Array.from(avatarsSet),
    passProfileBonusGranted: Boolean(raw?.passProfileBonusGranted),
  };
}

function buildProfileMeta(raw, state, now = Date.now(), index = 0) {
  const normState = normalizeStreakState(state || createDefaultStreakState(now), now);
  return {
    id: String(raw?.id || (index === 0 ? 'default' : `p_${now.toString(36)}_${index}`)),
    name: sanitizeProfileName(raw?.name, `Perfil ${index + 1}`),
    avatar: sanitizeAvatar(raw?.avatar),
    banner: sanitizeBanner(raw?.banner),
    color: sanitizeColor(raw?.color || PROFILE_COLORS[index % PROFILE_COLORS.length]),
    createdAt: Number(raw?.createdAt) || now,
    updatedAt: Number(normState.updatedAt) || Number(raw?.updatedAt) || now,
    coins: Number(normState.coins) || 0,
    totalStreak: Number(normState.totalStreak) || 0,
    petsCount: Array.isArray(normState.ownedPets) ? normState.ownedPets.length : 1,
    accCount: Array.isArray(normState.ownedAccessories) ? normState.ownedAccessories.length : 0,
  };
}

function emitProfilesUpdated(metaList, activeId, account) {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent('made3d:profiles-updated', {
          detail: { activeProfileId: activeId, profiles: metaList, account },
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
      banner: sanitizeBanner(p?.banner),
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
    const account = normalizeAccount(parsed.account, profiles.length);
    return { activeProfileId, profiles, account };
  } catch (_) {
    return null;
  }
}

function writeStoredProfilesMeta(activeId, metaList, account, storage = getDefaultStorage()) {
  if (!storage || typeof storage.setItem !== 'function') return;
  try {
    const normAcc = normalizeAccount(account, metaList.length);
    storage.setItem(
      PROFILES_META_STORAGE_KEY,
      JSON.stringify({ activeProfileId: activeId, profiles: metaList, account: normAcc })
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
    const account = normalizeAccount(stored.account || _cachedAccount, profiles.length);
    _activeProfileId = stored.activeProfileId;
    _cachedAccount = account;
    writeStoredProfilesMeta(_activeProfileId, profiles, account, storage);
    return { activeProfileId: _activeProfileId, profiles, account };
  }

  const starterMeta = buildProfileMeta(
    {
      id: 'default',
      name: 'Perfil 1',
      avatar: '😊',
      banner: 'banner_night',
      color: PROFILE_COLORS[0],
      createdAt: now,
    },
    currentState,
    now,
    0
  );
  const account = normalizeAccount(_cachedAccount, 1);
  _activeProfileId = starterMeta.id;
  _cachedAccount = account;
  writeStoredProfilesMeta(_activeProfileId, [starterMeta], account, storage);
  return { activeProfileId: _activeProfileId, profiles: [starterMeta], account };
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
  const validIds = new Set(reg.profiles.map((p) => p.id));
  for (const k of Array.from(_cachedProfilesMap.keys())) {
    if (!validIds.has(k)) _cachedProfilesMap.delete(k);
  }
  _activeProfileId = reg.activeProfileId;
  _cachedAccount = reg.account;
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
 * opaque authenticated envelope. Modifying any single byte fails verification.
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
          account: normalizeAccount(stateOrBundle.account, stateOrBundle.profiles.length),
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
 * Decrypts and authenticates an `M3DV1.*` vault envelope (supports v1 and v2).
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
      const account = normalizeAccount(parsed.account, profiles.length);
      return {
        v: 2,
        activeProfileId: activeId,
        account,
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
      account: normalizeAccount(null, 1),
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
      const account = normalizeAccount(reg.account || _cachedAccount, profiles.length);
      _cachedAccount = account;
      writeStoredProfilesMeta(
        activeId,
        profiles.map(({ state: _s, ...m }) => m),
        account,
        storage
      );
      bundle = { activeProfileId: activeId, account, profiles };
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

export async function restoreStreakFromVault({
  storage = getDefaultStorage(),
  nativeBridge,
  secret,
  now = Date.now(),
} = {}) {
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
    _cachedProfilesMap = new Map();
    for (const p of bestVault.profiles) {
      const { state: pState, ...meta } = p;
      _cachedProfilesMap.set(meta.id, { meta, state: pState });
    }
    _activeProfileId = bestVault.activeProfileId;
    _cachedAccount = normalizeAccount(bestVault.account, bestVault.profiles.length);

    const activeEntry =
      bestVault.profiles.find((p) => p.id === bestVault.activeProfileId) || bestVault.profiles[0];
    const vaultTs = Number(activeEntry.state.updatedAt || bestVault.savedAt || 0);
    const localTs = Number(localState?.updatedAt || 0);
    const shouldRestore = localMissing || !localState || localTampered || vaultTs > localTs;

    const metaList = bestVault.profiles.map(({ state: _s, ...m }) => m);

    if (shouldRestore) {
      writeStoredProfilesMeta(bestVault.activeProfileId, metaList, _cachedAccount, storage);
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
          profilesBundle: {
            activeProfileId: bestVault.activeProfileId,
            account: _cachedAccount,
            profiles: bestVault.profiles,
          },
        });
      }
      emitProfilesUpdated(metaList, bestVault.activeProfileId, _cachedAccount);
      return {
        restored: true,
        reason: localTampered ? 'tampered' : localMissing || !localState ? 'missing' : 'newer_vault',
        source: bestVault.source,
        state: restored,
        profiles: metaList,
        activeProfileId: bestVault.activeProfileId,
        account: _cachedAccount,
      };
    }

    const nextMetaList = metaList.map((m) =>
      m.id === bestVault.activeProfileId ? buildProfileMeta(m, localState, now) : m
    );
    _cachedProfilesMap.set(bestVault.activeProfileId, {
      meta: nextMetaList.find((m) => m.id === bestVault.activeProfileId),
      state: localState,
    });
    writeStoredProfilesMeta(bestVault.activeProfileId, nextMetaList, _cachedAccount, storage);
    emitProfilesUpdated(nextMetaList, bestVault.activeProfileId, _cachedAccount);

    if (!localVaultRaw || bestVault.v === 1 || (isNativeVaultAvailable(bridge) && bestVault.source !== 'native')) {
      const bundle = {
        activeProfileId: bestVault.activeProfileId,
        account: _cachedAccount,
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
      account: _cachedAccount,
    };
  }

  // First-time migration: preserve existing user profile as Perfil 1!
  const current = localState || loadStreakState({ storage, now });
  if (localRaw && !localSig && storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(STREAK_SIG_STORAGE_KEY, computeStateSignature(localRaw, { secret }));
    } catch (_) {
      /* ignore */
    }
  }
  const starterMeta = buildProfileMeta(
    { id: 'default', name: 'Perfil 1', avatar: '😊', banner: 'banner_night', color: PROFILE_COLORS[0], createdAt: now },
    current,
    now,
    0
  );
  const account = normalizeAccount(null, 1);
  _activeProfileId = starterMeta.id;
  _cachedAccount = account;
  _cachedProfilesMap = new Map([[starterMeta.id, { meta: starterMeta, state: current }]]);
  writeStoredProfilesMeta(starterMeta.id, [starterMeta], account, storage);
  await persistStreakVault(current, {
    storage,
    nativeBridge: bridge,
    secret,
    now,
    profilesBundle: {
      activeProfileId: starterMeta.id,
      account,
      profiles: [{ ...starterMeta, state: current }],
    },
  });
  emitProfilesUpdated([starterMeta], starterMeta.id, account);
  return {
    restored: false,
    reason: 'migrated',
    source: 'local',
    state: current,
    profiles: [starterMeta],
    activeProfileId: starterMeta.id,
    account,
  };
}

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
      _cachedAccount = normalizeAccount(bestVault.account, Math.max(reg.profiles.length, bestVault.profiles.length));
    }
  }
  return ensureCachedMap(storage, now);
}

function buildBundleFromMap(map, reg, activeId, account) {
  const orderedIds = reg.profiles.map((p) => p.id).filter((id) => map.has(id));
  for (const id of map.keys()) {
    if (!orderedIds.includes(id)) orderedIds.push(id);
  }
  const bundleProfiles = orderedIds.map((pid) => {
    const entry = map.get(pid);
    return { ...entry.meta, state: entry.state };
  });
  return {
    activeProfileId: activeId,
    account: normalizeAccount(account, bundleProfiles.length),
    profiles: bundleProfiles,
    metaList: bundleProfiles.map(({ state: _s, ...m }) => m),
  };
}

export async function buyProfileSlot({
  storage = getDefaultStorage(),
  nativeBridge,
  secret,
  now = Date.now(),
} = {}) {
  const map = await ensureHydratedProfiles(storage, nativeBridge, secret, now);
  const reg = loadProfilesRegistry({ storage, now });
  const account = normalizeAccount(reg.account, reg.profiles.length);
  if (account.unlockedSlots >= MAX_PROFILES) {
    return { ok: false, reason: 'max_slots' };
  }
  const price = getProfileSlotPrice(account.unlockedSlots);
  const curState = loadStreakState({ storage, now });
  if (curState.coins < price) {
    return { ok: false, reason: 'insufficient_coins', price };
  }

  const nextState = saveStreakState(
    { ...curState, coins: curState.coins - price },
    { storage, now, skipBackup: true }
  );
  const curMeta = buildProfileMeta(
    reg.profiles.find((p) => p.id === reg.activeProfileId) || { id: reg.activeProfileId },
    nextState,
    now
  );
  map.set(curMeta.id, { meta: curMeta, state: nextState });

  const nextAccount = normalizeAccount(
    { ...account, unlockedSlots: account.unlockedSlots + 1 },
    reg.profiles.length
  );
  _cachedAccount = nextAccount;
  const bundle = buildBundleFromMap(map, reg, reg.activeProfileId, nextAccount);
  writeStoredProfilesMeta(reg.activeProfileId, bundle.metaList, nextAccount, storage);
  await persistStreakVault(nextState, {
    storage,
    nativeBridge,
    secret,
    now,
    profilesBundle: { activeProfileId: reg.activeProfileId, account: nextAccount, profiles: bundle.profiles },
  });
  emitProfilesUpdated(bundle.metaList, reg.activeProfileId, nextAccount);
  return { ok: true, price, state: nextState, account: nextAccount, profiles: bundle.metaList };
}

export async function buyProfileBanner(
  bannerId,
  { storage = getDefaultStorage(), nativeBridge, secret, now = Date.now() } = {}
) {
  const def = PROFILE_BANNERS.find((b) => b.id === bannerId);
  if (!def) return { ok: false, reason: 'not_found' };
  if (def.passOnly) return { ok: false, reason: 'pass_only' };

  const map = await ensureHydratedProfiles(storage, nativeBridge, secret, now);
  const reg = loadProfilesRegistry({ storage, now });
  const account = normalizeAccount(reg.account, reg.profiles.length);
  if (account.ownedBanners.includes(def.id)) {
    return { ok: false, reason: 'owned' };
  }
  const curState = loadStreakState({ storage, now });
  if (curState.coins < def.price) {
    return { ok: false, reason: 'insufficient_coins', price: def.price };
  }

  const nextState = saveStreakState(
    { ...curState, coins: curState.coins - def.price },
    { storage, now, skipBackup: true }
  );
  const curMeta = buildProfileMeta(
    reg.profiles.find((p) => p.id === reg.activeProfileId) || { id: reg.activeProfileId },
    nextState,
    now
  );
  map.set(curMeta.id, { meta: curMeta, state: nextState });

  const nextAccount = normalizeAccount(
    { ...account, ownedBanners: [...account.ownedBanners, def.id] },
    reg.profiles.length
  );
  _cachedAccount = nextAccount;
  const bundle = buildBundleFromMap(map, reg, reg.activeProfileId, nextAccount);
  writeStoredProfilesMeta(reg.activeProfileId, bundle.metaList, nextAccount, storage);
  await persistStreakVault(nextState, {
    storage,
    nativeBridge,
    secret,
    now,
    profilesBundle: { activeProfileId: reg.activeProfileId, account: nextAccount, profiles: bundle.profiles },
  });
  emitProfilesUpdated(bundle.metaList, reg.activeProfileId, nextAccount);
  return { ok: true, banner: def, state: nextState, account: nextAccount, profiles: bundle.metaList };
}

export async function buyProfileAvatar(
  avatarId,
  { storage = getDefaultStorage(), nativeBridge, secret, now = Date.now() } = {}
) {
  const def = PROFILE_AVATAR_ITEMS.find((a) => a.id === avatarId || a.emoji === avatarId);
  if (!def) return { ok: false, reason: 'not_found' };
  if (def.passOnly) return { ok: false, reason: 'pass_only' };

  const map = await ensureHydratedProfiles(storage, nativeBridge, secret, now);
  const reg = loadProfilesRegistry({ storage, now });
  const account = normalizeAccount(reg.account, reg.profiles.length);
  if (account.ownedAvatars.includes(def.id)) {
    return { ok: false, reason: 'owned' };
  }
  const curState = loadStreakState({ storage, now });
  if (curState.coins < def.price) {
    return { ok: false, reason: 'insufficient_coins', price: def.price };
  }

  const nextState = saveStreakState(
    { ...curState, coins: curState.coins - def.price },
    { storage, now, skipBackup: true }
  );
  const curMeta = buildProfileMeta(
    reg.profiles.find((p) => p.id === reg.activeProfileId) || { id: reg.activeProfileId },
    nextState,
    now
  );
  map.set(curMeta.id, { meta: curMeta, state: nextState });

  const nextAccount = normalizeAccount(
    { ...account, ownedAvatars: [...account.ownedAvatars, def.id] },
    reg.profiles.length
  );
  _cachedAccount = nextAccount;
  const bundle = buildBundleFromMap(map, reg, reg.activeProfileId, nextAccount);
  writeStoredProfilesMeta(reg.activeProfileId, bundle.metaList, nextAccount, storage);
  await persistStreakVault(nextState, {
    storage,
    nativeBridge,
    secret,
    now,
    profilesBundle: { activeProfileId: reg.activeProfileId, account: nextAccount, profiles: bundle.profiles },
  });
  emitProfilesUpdated(bundle.metaList, reg.activeProfileId, nextAccount);
  return { ok: true, avatar: def, state: nextState, account: nextAccount, profiles: bundle.metaList };
}

/**
 * Grants the Christmas Pass profile gifts once: 2 banners, 4 emoji avatars, and +1 profile slot.
 */
export async function grantChristmasPassProfileRewards({
  storage = getDefaultStorage(),
  nativeBridge,
  secret,
  now = Date.now(),
} = {}) {
  const map = await ensureHydratedProfiles(storage, nativeBridge, secret, now);
  const reg = loadProfilesRegistry({ storage, now });
  const account = normalizeAccount(reg.account, reg.profiles.length);

  const curState = loadStreakState({ storage, now });
  if (isChristmasPassExpired(now) && !curState.christmasPassClaimed) {
    return { ok: false, reason: 'expired', bonusSlot: 0, account, profiles: reg.profiles };
  }
  const curMeta = buildProfileMeta(
    reg.profiles.find((p) => p.id === reg.activeProfileId) || { id: reg.activeProfileId },
    curState,
    now
  );
  map.set(curMeta.id, { meta: curMeta, state: curState });

  const bonusSlot = account.passProfileBonusGranted ? 0 : 1;
  const nextAccount = normalizeAccount(
    {
      ...account,
      unlockedSlots: Math.min(MAX_PROFILES, account.unlockedSlots + bonusSlot),
      ownedBanners: [...account.ownedBanners, ...CHRISTMAS_PASS_BANNERS.map((b) => b.id)],
      ownedAvatars: [...account.ownedAvatars, ...CHRISTMAS_PASS_AVATARS.map((a) => a.id)],
      passProfileBonusGranted: true,
    },
    reg.profiles.length
  );
  _cachedAccount = nextAccount;
  const bundle = buildBundleFromMap(map, reg, reg.activeProfileId, nextAccount);
  writeStoredProfilesMeta(reg.activeProfileId, bundle.metaList, nextAccount, storage);
  await persistStreakVault(curState, {
    storage,
    nativeBridge,
    secret,
    now,
    profilesBundle: { activeProfileId: reg.activeProfileId, account: nextAccount, profiles: bundle.profiles },
  });
  emitProfilesUpdated(bundle.metaList, reg.activeProfileId, nextAccount);
  return { ok: true, bonusSlot, account: nextAccount, profiles: bundle.metaList };
}

export async function createProfile({
  name,
  avatar,
  banner,
  color,
  storage = getDefaultStorage(),
  nativeBridge,
  secret,
  now = Date.now(),
} = {}) {
  const map = await ensureHydratedProfiles(storage, nativeBridge, secret, now);
  const reg = loadProfilesRegistry({ storage, now });
  const account = normalizeAccount(reg.account, reg.profiles.length);
  if (reg.profiles.length >= MAX_PROFILES) {
    return { ok: false, reason: 'max_profiles' };
  }
  if (reg.profiles.length >= account.unlockedSlots) {
    return { ok: false, reason: 'slot_locked', price: getProfileSlotPrice(account.unlockedSlots) };
  }

  const curState = loadStreakState({ storage, now });
  const curMeta = buildProfileMeta(
    reg.profiles.find((p) => p.id === reg.activeProfileId) || { id: reg.activeProfileId },
    curState,
    now
  );
  map.set(curMeta.id, { meta: curMeta, state: curState });

  const requestedAvatarDef = getProfileAvatarDef(avatar);
  const safeAvatar = account.ownedAvatars.includes(requestedAvatarDef.id)
    ? requestedAvatarDef.emoji
    : PROFILE_AVATAR_ITEMS[0].emoji;
  const requestedBannerDef = getProfileBannerDef(banner);
  const safeBanner = account.ownedBanners.includes(requestedBannerDef.id)
    ? requestedBannerDef.id
    : PROFILE_BANNERS[0].id;

  const id = `p_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const freshState = createDefaultStreakState(now);
  const nextMeta = buildProfileMeta(
    {
      id,
      name: sanitizeProfileName(name, `Perfil ${reg.profiles.length + 1}`),
      avatar: safeAvatar,
      banner: safeBanner,
      color: sanitizeColor(color || PROFILE_COLORS[reg.profiles.length % PROFILE_COLORS.length]),
      createdAt: now,
    },
    freshState,
    now,
    reg.profiles.length
  );
  map.set(id, { meta: nextMeta, state: freshState });

  const bundle = buildBundleFromMap(map, reg, id, account);
  _activeProfileId = id;
  writeStoredProfilesMeta(id, bundle.metaList, account, storage);
  const saved = saveStreakState(freshState, { storage, now, skipBackup: true });
  await persistStreakVault(saved, {
    storage,
    nativeBridge,
    secret,
    now,
    profilesBundle: { activeProfileId: id, account, profiles: bundle.profiles },
  });
  emitProfilesUpdated(bundle.metaList, id, account);
  return { ok: true, profile: nextMeta, state: saved, profiles: bundle.metaList, activeProfileId: id, account };
}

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
    return { ok: true, state: loadStreakState({ storage, now }), profiles: reg.profiles, activeProfileId: targetId, account: reg.account };
  }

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

  const bundle = buildBundleFromMap(map, reg, targetId, reg.account);
  _activeProfileId = targetId;
  writeStoredProfilesMeta(targetId, bundle.metaList, reg.account, storage);
  const loaded = saveStreakState(targetState, { storage, now: Number(targetState.updatedAt) || now, skipBackup: true });
  await persistStreakVault(loaded, {
    storage,
    nativeBridge,
    secret,
    now,
    profilesBundle: { activeProfileId: targetId, account: reg.account, profiles: bundle.profiles },
  });
  emitProfilesUpdated(bundle.metaList, targetId, reg.account);
  return { ok: true, profile: targetMeta, state: loaded, profiles: bundle.metaList, activeProfileId: targetId, account: reg.account };
}

export async function renameProfile(
  targetId,
  newName,
  { avatar, banner, color, storage = getDefaultStorage(), nativeBridge, secret, now = Date.now() } = {}
) {
  const map = await ensureHydratedProfiles(storage, nativeBridge, secret, now);
  const reg = loadProfilesRegistry({ storage, now });
  const account = normalizeAccount(reg.account, reg.profiles.length);
  const idx = reg.profiles.findIndex((p) => p.id === targetId);
  if (idx < 0) return { ok: false, reason: 'not_found' };

  const entry = map.get(targetId);
  const state =
    targetId === reg.activeProfileId
      ? loadStreakState({ storage, now })
      : normalizeStreakState(entry?.state || createDefaultStreakState(now), now);

  let nextAvatar = reg.profiles[idx].avatar;
  if (avatar) {
    const def = getProfileAvatarDef(avatar);
    if (account.ownedAvatars.includes(def.id)) nextAvatar = def.emoji;
  }
  let nextBanner = reg.profiles[idx].banner;
  if (banner) {
    const bDef = getProfileBannerDef(banner);
    if (account.ownedBanners.includes(bDef.id)) nextBanner = bDef.id;
  }

  const updatedMeta = buildProfileMeta(
    {
      ...reg.profiles[idx],
      name: sanitizeProfileName(newName, reg.profiles[idx].name),
      avatar: nextAvatar,
      banner: nextBanner,
      color: color ? sanitizeColor(color) : reg.profiles[idx].color,
    },
    state,
    now,
    idx
  );
  map.set(targetId, { meta: updatedMeta, state });

  const bundle = buildBundleFromMap(map, reg, reg.activeProfileId, account);
  writeStoredProfilesMeta(reg.activeProfileId, bundle.metaList, account, storage);
  await persistStreakVault(loadStreakState({ storage, now }), {
    storage,
    nativeBridge,
    secret,
    now,
    profilesBundle: { activeProfileId: reg.activeProfileId, account, profiles: bundle.profiles },
  });
  emitProfilesUpdated(bundle.metaList, reg.activeProfileId, account);
  return { ok: true, profile: updatedMeta, profiles: bundle.metaList, activeProfileId: reg.activeProfileId, account };
}

export async function deleteProfile(
  targetId,
  { storage = getDefaultStorage(), nativeBridge, secret, now = Date.now() } = {}
) {
  const map = await ensureHydratedProfiles(storage, nativeBridge, secret, now);
  const reg = loadProfilesRegistry({ storage, now });
  if (reg.profiles.length <= 1) return { ok: false, reason: 'last_profile' };
  if (!reg.profiles.some((p) => p.id === targetId)) return { ok: false, reason: 'not_found' };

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

  const bundle = buildBundleFromMap(map, { profiles: remaining }, nextActiveId, reg.account);
  _activeProfileId = nextActiveId;
  writeStoredProfilesMeta(nextActiveId, bundle.metaList, reg.account, storage);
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
    profilesBundle: { activeProfileId: nextActiveId, account: reg.account, profiles: bundle.profiles },
  });
  emitProfilesUpdated(bundle.metaList, nextActiveId, reg.account);
  return { ok: true, state: nextActiveState, profiles: bundle.metaList, activeProfileId: nextActiveId, account: reg.account };
}

let _vaultInitialized = false;
let _vaultRestorePromise = null;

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
