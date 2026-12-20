import { getActivePet, computePetMood, getLocalDayKey } from './streakState.js';
import { isNativeApp } from '../ui/pwa.js';

export const STREAK_NOTIF_ENABLED_KEY = 'made3d_streak_notifications_v1';
export const STREAK_NOTIF_SENT_DAY_KEY = 'made3d_streak_notif_sent_day_v1';
export const STREAK_NOTIF_EGG_KEY = 'made3d_streak_notif_eggs_v1';

export function isWebNotificationsSupported() {
  return typeof Notification !== 'undefined' && typeof Notification.requestPermission === 'function';
}

export function isNativeNotificationBridgeAvailable() {
  try {
    return typeof window !== 'undefined' && typeof window.Made3DNative?.scheduleStreakNotification === 'function';
  } catch (_) {
    return false;
  }
}

export function isNativeEggNotificationBridgeAvailable() {
  try {
    return typeof window !== 'undefined' && typeof window.Made3DNative?.scheduleEggNotification === 'function';
  } catch (_) {
    return false;
  }
}

export function areStreakNotificationsEnabled(storage = globalThis?.localStorage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return false;
    return storage.getItem(STREAK_NOTIF_ENABLED_KEY) === '1';
  } catch (_) {
    return false;
  }
}

export function setStreakNotificationsEnabled(enabled, storage = globalThis?.localStorage) {
  try {
    if (storage && typeof storage.setItem === 'function') {
      storage.setItem(STREAK_NOTIF_ENABLED_KEY, enabled ? '1' : '0');
    }
  } catch (_) {}
  if (!enabled) {
    try {
      if (isNativeNotificationBridgeAvailable() && typeof window.Made3DNative.cancelStreakNotification === 'function') {
        window.Made3DNative.cancelStreakNotification();
      }
      if (typeof window !== 'undefined' && typeof window.Made3DNative?.cancelAllEggNotifications === 'function') {
        window.Made3DNative.cancelAllEggNotifications();
      }
    } catch (_) {}
  }
}

export async function requestStreakNotificationPermission() {
  if (isNativeNotificationBridgeAvailable()) {
    setStreakNotificationsEnabled(true);
    return { ok: true, mode: 'native', permission: 'granted' };
  }
  if (isNativeApp()) {
    setStreakNotificationsEnabled(false);
    return { ok: false, reason: 'native_unsupported', permission: 'denied' };
  }
  if (!isWebNotificationsSupported()) {
    return { ok: false, reason: 'unsupported', permission: 'denied' };
  }
  let perm = Notification.permission;
  if (perm === 'default') {
    try {
      perm = await Notification.requestPermission();
    } catch (_) {
      perm = 'denied';
    }
  }
  if (perm === 'granted') {
    setStreakNotificationsEnabled(true);
    return { ok: true, mode: 'web', permission: 'granted' };
  }
  setStreakNotificationsEnabled(false);
  return { ok: false, reason: 'denied', permission: perm };
}

function getServiceWorkerReadyWithTimeout(timeoutMs = 1500) {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.ready) {
    return Promise.resolve(null);
  }
  return Promise.race([
    navigator.serviceWorker.ready.catch(() => null),
    new Promise((resolve) => {
      const t = setTimeout(() => resolve(null), timeoutMs);
      t?.unref?.();
    }),
  ]);
}

export async function deliverLocalNotification(title, body, tag = 'made3d-streak', { url = './index.html' } = {}) {
  try {
    if (typeof window !== 'undefined' && typeof window.Made3DNative?.showStreakNotification === 'function') {
      window.Made3DNative.showStreakNotification(title, body, tag);
      return true;
    }
  } catch (_) {}

  try {
    const reg = await getServiceWorkerReadyWithTimeout(1500);
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, {
        body,
        tag,
        icon: './public/pwa-192x192.png',
        badge: './public/pwa-192x192.png',
        renotify: true,
        data: { url },
      });
      return true;
    }
  } catch (_) {}

  try {
    if (isWebNotificationsSupported() && Notification.permission === 'granted') {
      new Notification(title, { body, tag, icon: './public/pwa-192x192.png' });
      return true;
    }
  } catch (_) {}
  return false;
}

export async function sendStreakConfirmationNotification({ en = false } = {}) {
  if (!areStreakNotificationsEnabled()) return false;
  const title = en ? 'Made3D reminders enabled!' : '¡Recordatorios de Made3D activados!';
  const body = en
    ? 'We will alert you when eggs are ready or your streak needs attention.'
    : 'Te avisaremos cuando un huevo esté listo o tu racha te necesite.';
  return deliverLocalNotification(title, body, 'made3d-streak-welcome');
}

/**
 * Schedules a reminder for the Android native WebView bridge if available ($0 / no server needed).
 * When the native APK exposes `window.Made3DNative.scheduleStreakNotification(delayMs, title, body)`,
 * background reminders work even when the app is completely closed.
 */
export function syncNativeStreakReminder(state, { en = false, now = Date.now() } = {}) {
  if (!areStreakNotificationsEnabled()) return false;
  if (!isNativeNotificationBridgeAvailable()) return false;
  try {
    const { pet } = getActivePet(state);
    const name = pet?.nickname || 'Llamita';
    const d = new Date(now);
    const reminderAt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 20, 30, 0, 0).getTime();
    const target = reminderAt > now ? reminderAt : reminderAt + 24 * 3600 * 1000;
    const delayMs = Math.max(60000, target - now);
    const title = en ? `${name} is waiting for you!` : `¡${name} te está esperando!`;
    const body = en
      ? 'Check in and pet your companion before 24h pass to keep your streak alive.'
      : 'Entra y acaricia a tu mascota antes de que pasen 24h para no perder tu racha.';
    window.Made3DNative.scheduleStreakNotification(delayMs, title, body);
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Schedules egg-ready notifications for the Android native WebView bridge when available.
 * Supports `window.Made3DNative.scheduleEggNotification(uid, delayMs, title, body)` and
 * `window.Made3DNative.cancelAllEggNotifications()` so reminders fire even if the app is closed.
 */
export function syncNativeEggReminders(state, { en = false, now = Date.now() } = {}) {
  if (!areStreakNotificationsEnabled()) return false;
  if (!isNativeEggNotificationBridgeAvailable()) return false;
  try {
    if (typeof window.Made3DNative.cancelAllEggNotifications === 'function') {
      window.Made3DNative.cancelAllEggNotifications();
    }
    const title = en ? 'Egg ready to hatch!' : '¡Huevo listo para eclosionar!';
    const body = en
      ? 'Open the Streak Incubator in Made3D to meet your new companion.'
      : 'Abre la incubadora de Racha en Made3D para descubrir tu nueva mascota.';
    let count = 0;
    for (const slot of state?.incubator || []) {
      const delayMs = Math.round(slot.finishAt - now);
      if (delayMs > 0) {
        window.Made3DNative.scheduleEggNotification(String(slot.uid), delayMs, title, body);
        count += 1;
      }
    }
    return count > 0;
  } catch (_) {
    return false;
  }
}

let _inFlightCheck = false;

/**
 * Checks whether to emit a free local Web Notification while the app/tab is open.
 * Fires at most once per day when the companion becomes 'scared', and once per hatched egg.
 */
export async function checkStreakNotifications(
  state,
  { en = false, now = Date.now(), storage = globalThis?.localStorage } = {}
) {
  if (!state || !areStreakNotificationsEnabled(storage) || _inFlightCheck) return false;
  _inFlightCheck = true;

  try {
    const { pet } = getActivePet(state);
    const name = pet?.nickname || 'Llamita';
    let fired = false;

    syncNativeStreakReminder(state, { en, now });
    syncNativeEggReminders(state, { en, now });

    const canNativeImmediate =
      typeof window !== 'undefined' && typeof window.Made3DNative?.showStreakNotification === 'function';
    const canWebNotify = isWebNotificationsSupported() && Notification.permission === 'granted';
    if (!canNativeImmediate && !canWebNotify) {
      return false;
    }

    // 1) Scared mood (almost 24h without checking in / petting)
    const mood = computePetMood(state, now);
    const todayKey = getLocalDayKey(now);
    const sentDay = storage?.getItem?.(STREAK_NOTIF_SENT_DAY_KEY) || '';
    if (mood === 'scared' && sentDay !== todayKey) {
      storage?.setItem?.(STREAK_NOTIF_SENT_DAY_KEY, todayKey);
      const title = en ? `${name} is scared!` : `¡${name} está asustada!`;
      const body = en
        ? 'Almost 24h have passed. Open Made3D and pet her to keep your streak alive!'
        : 'Ya casi pasan 24h. ¡Entra a Made3D y acaríciala para no perder tu racha!';
      await deliverLocalNotification(title, body, 'made3d-streak-warning');
      fired = true;
    }

    // 2) Ready incubator eggs
    let notifiedEggs = [];
    try {
      const raw = storage?.getItem?.(STREAK_NOTIF_EGG_KEY);
      if (raw) notifiedEggs = JSON.parse(raw);
      if (!Array.isArray(notifiedEggs)) notifiedEggs = [];
    } catch (_) {
      notifiedEggs = [];
    }
    const readyEggs = (state.incubator || []).filter(
      (slot) => slot.finishAt <= now && !notifiedEggs.includes(slot.uid)
    );
    if (readyEggs.length > 0) {
      for (const slot of readyEggs) notifiedEggs.push(slot.uid);
      try {
        storage?.setItem?.(STREAK_NOTIF_EGG_KEY, JSON.stringify(notifiedEggs.slice(-40)));
      } catch (_) {}
      const title =
        readyEggs.length > 1
          ? en ? `${readyEggs.length} eggs ready to hatch!` : `¡${readyEggs.length} huevos listos!`
          : en ? 'Egg ready to hatch!' : '¡Huevo listo para eclosionar!';
      const body = en
        ? 'Open the Streak Incubator in Made3D to meet your new companion.'
        : 'Abre la incubadora de Racha en Made3D para descubrir tu nueva mascota.';
      await deliverLocalNotification(title, body, 'made3d-egg-ready');
      fired = true;
    }

    return fired;
  } finally {
    _inFlightCheck = false;
  }
}
