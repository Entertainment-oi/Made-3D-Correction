import {
  STREAK_STORAGE_KEY,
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

const VAULT_MAGIC = 'M3DV1';
const PBKDF2_ITERATIONS = 30000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const SAVE_DEBOUNCE_MS = 350;

// Built-in client passphrase assembled from segments so plain string grep won't spot it directly.
// Note: client-side encryption stops casual viewing/editing and detects tampering;
// for full anti-cheat guarantees against binary reverse engineering, combine with a server/cloud backend.
const _K_PARTS = ['M3d', '::Vlt', '-2026', '#NoB', 'orrar', '!9xQ'];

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
 * Encrypts a streak state object into an opaque AES-256-GCM authenticated envelope:
 * `M3DV1.<saltB64>.<ivB64>.<cipherB64>`.
 * Modifying any single byte invalidates the GCM auth tag and fails decryption.
 */
export async function encryptVaultPayload(stateObj, { secret, now = Date.now() } = {}) {
  const subtle = getSubtleCrypto();
  if (!subtle || typeof globalThis?.crypto?.getRandomValues !== 'function') {
    throw new Error('Web Crypto API unavailable');
  }
  const salt = new Uint8Array(SALT_BYTES);
  const iv = new Uint8Array(IV_BYTES);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(salt, getBaseSecret(secret));
  const payload = JSON.stringify({
    v: 1,
    savedAt: Number(now) || Date.now(),
    state: stateObj,
  });
  const encrypted = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    getTextEncoder().encode(payload)
  );
  return `${VAULT_MAGIC}.${bytesToBase64(salt)}.${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(encrypted))}`;
}

/**
 * Decrypts and authenticates an `M3DV1.*` vault envelope.
 * Returns `{ state, savedAt }` on success, or `null` if invalid/corrupted/tampered.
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
    if (!parsed || typeof parsed !== 'object' || !parsed.state) return null;
    return {
      state: normalizeStreakState(parsed.state, now),
      savedAt: Number(parsed.savedAt) || Number(parsed.state.updatedAt) || 0,
    };
  } catch (_) {
    return null;
  }
}

/**
 * Encrypts and persists the state both to localStorage vault mirror and, when running
 * inside the Android native APK, to the external folder `Made3D No borrar/profile.m3dvault`.
 */
export async function persistStreakVault(
  state,
  { storage = getDefaultStorage(), nativeBridge, secret, now = Date.now() } = {}
) {
  try {
    const normalized = normalizeStreakState(state, now);
    const envelope = await encryptVaultPayload(normalized, { secret, now });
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
 * Restores profile, coins, pets, outfits, and event pass data from the encrypted vault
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
  let localVaultRaw = null;
  if (storage && typeof storage.getItem === 'function') {
    try {
      localRaw = storage.getItem(STREAK_STORAGE_KEY);
      localSig = storage.getItem(STREAK_SIG_STORAGE_KEY);
      localVaultRaw = storage.getItem(STREAK_VAULT_STORAGE_KEY);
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

  if (localVaultRaw) {
    const decoded = await decryptVaultPayload(localVaultRaw, { secret, now });
    if (decoded) candidates.push({ source: 'local_vault', ...decoded });
  }

  candidates.sort((a, b) => (b.state.updatedAt || b.savedAt || 0) - (a.state.updatedAt || a.savedAt || 0));
  const bestVault = candidates[0] || null;

  if (bestVault) {
    const vaultTs = Number(bestVault.state.updatedAt || bestVault.savedAt || 0);
    const localTs = Number(localState?.updatedAt || 0);
    const shouldRestore =
      localMissing ||
      !localState ||
      localTampered ||
      vaultTs > localTs;

    if (shouldRestore) {
      const restored = saveStreakState(bestVault.state, {
        storage,
        now: vaultTs || now,
        skipBackup: true,
      });
      // Keep localStorage vault mirror and native file synchronized after recovery.
      if (bestVault.source === 'native' && storage && typeof storage.setItem === 'function') {
        void persistStreakVault(restored, { storage, nativeBridge: null, secret, now: vaultTs || now });
      }
      return {
        restored: true,
        reason: localTampered ? 'tampered' : localMissing || !localState ? 'missing' : 'newer_vault',
        source: bestVault.source,
        state: restored,
      };
    }

    // Local state is newer and valid: refresh encrypted backup if needed.
    if (!localVaultRaw || (isNativeVaultAvailable(bridge) && bestVault.source !== 'native')) {
      void persistStreakVault(localState, { storage, nativeBridge: bridge, secret, now: localTs || now });
    }
    return { restored: false, reason: 'local_current', source: 'local', state: localState };
  }

  // First-time migration: no valid vault exists yet, so keep existing local data and create it now.
  const current = localState || loadStreakState({ storage, now });
  if (localRaw && !localSig && storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(STREAK_SIG_STORAGE_KEY, computeStateSignature(localRaw, { secret }));
    } catch (_) {
      /* ignore */
    }
  }
  await persistStreakVault(current, { storage, nativeBridge: bridge, secret, now });
  return { restored: false, reason: 'migrated', source: 'local', state: current };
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
