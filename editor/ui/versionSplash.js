import { VERSION } from '../../made3d.module.js';
import { readMotionPreference } from './motionPreferences.js';
import { readLanguagePreference } from './languagePreferences.js';

export const VERSION_SPLASH_SEEN_KEY = 'made3d_seen_version_v1';
const SPLASH_OVERLAY_ID = 'm3d-version-splash';
const SPLASH_STYLE_ID = 'm3d-version-splash-styles';

function getDefaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

export function hasSeenVersionSplash(version = VERSION, storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return true;
  try {
    return String(storage.getItem(VERSION_SPLASH_SEEN_KEY) || '') === String(version || VERSION);
  } catch (_) {
    return true;
  }
}

export function markVersionSplashSeen(version = VERSION, storage = getDefaultStorage()) {
  if (!storage || typeof storage.setItem !== 'function') return false;
  try {
    storage.setItem(VERSION_SPLASH_SEEN_KEY, String(version || VERSION));
    return true;
  } catch (_) {
    return false;
  }
}

export function shouldShowVersionSplash(version = VERSION, storage = getDefaultStorage()) {
  return !hasSeenVersionSplash(version, storage);
}

/**
 * Pure timeline calculation for the version splash animation.
 * Keeps character reveal timing consistent across UI and unit tests.
 */
export function buildSplashTimeline(version = VERSION, { reducedMotion = false } = {}) {
  const text = String(version || VERSION || '0.2.5').replace(/^v/i, '').trim() || '0.2.5';
  const chars = Array.from(text);

  if (reducedMotion) {
    return {
      version: text,
      chars,
      reducedMotion: true,
      betaInMs: 0,
      cascadeStartMs: 0,
      cascadeEndMs: 0,
      typeStartMs: 0,
      charLockTimesMs: chars.map(() => 0),
      typeEndMs: 0,
      flameStartMs: 0,
      closeStartMs: 950,
      totalMs: 1350,
    };
  }

  const betaInMs = 120;
  const cascadeStartMs = 520;
  const cascadeEndMs = 1950;
  const typeStartMs = cascadeEndMs;

  let cursor = typeStartMs;
  const charLockTimesMs = chars.map((ch, idx) => {
    const isLast = idx === chars.length - 1;
    const isDot = ch === '.';
    const step = isDot ? 190 : isLast ? 540 : 340;
    cursor += step;
    return cursor;
  });

  const typeEndMs = cursor;
  const flameStartMs = typeEndMs + 160;
  const closeStartMs = flameStartMs + 3450;
  const totalMs = closeStartMs + 680;

  return {
    version: text,
    chars,
    reducedMotion: false,
    betaInMs,
    cascadeStartMs,
    cascadeEndMs,
    typeStartMs,
    charLockTimesMs,
    typeEndMs,
    flameStartMs,
    closeStartMs,
    totalMs,
  };
}

function getSkipLabel(doc) {
  try {
    const lang =
      doc?.documentElement?.lang ||
      readLanguagePreference() ||
      'es';
    return String(lang).toLowerCase().startsWith('en') ? 'Skip' : 'Saltar';
  } catch (_) {
    return 'Saltar';
  }
}

function detectReducedMotion(doc, win) {
  try {
    const pref = doc?.documentElement?.dataset?.motionLevel || readMotionPreference();
    if (pref === 'none') return true;
  } catch (_) {}
  try {
    if (win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return true;
  } catch (_) {}
  return false;
}

function injectSplashStyles(doc) {
  const existingStyle = doc?.getElementById?.(SPLASH_STYLE_ID);
  if (existingStyle) existingStyle.remove?.();
  if (!doc?.head) return;
  const style = doc.createElement('style');
  style.id = SPLASH_STYLE_ID;
  style.textContent = `
    #${SPLASH_OVERLAY_ID} {
      position: fixed;
      inset: 0;
      z-index: 2147482000;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      background:
        radial-gradient(75% 65% at 50% 54%, rgba(22, 30, 56, 0.5) 0%, rgba(5, 7, 14, 0.98) 64%, #020308 100%);
      color: #f4f6fb;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      opacity: 1;
      transform: scale(1);
      transition: opacity 600ms cubic-bezier(0.22, 1, 0.36, 1), transform 600ms cubic-bezier(0.22, 1, 0.36, 1);
      user-select: none;
      -webkit-user-select: none;
      touch-action: manipulation;
    }

    #${SPLASH_OVERLAY_ID}.is-closing {
      opacity: 0;
      transform: scale(1.04);
      pointer-events: none;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-ember-bg {
      position: absolute;
      inset: 0;
      pointer-events: none;
      opacity: 0;
      transform: scale(0.66);
      background:
        radial-gradient(46% 42% at 50% 42%, rgba(255, 138, 34, 0.34) 0%, rgba(226, 62, 10, 0.18) 34%, rgba(110, 20, 6, 0.08) 54%, rgba(4, 5, 12, 0) 76%),
        radial-gradient(70% 50% at 50% 72%, rgba(255, 92, 16, 0.12) 0%, rgba(4, 5, 12, 0) 68%);
      transition: opacity 820ms cubic-bezier(0.16, 1, 0.3, 1), transform 1050ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-ember-bg {
      opacity: 1;
      transform: scale(1.1);
      animation: m3dEmberBreath 1.8s ease-in-out infinite alternate;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-burst-canvas {
      position: fixed;
      inset: 0;
      z-index: 1;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-shockwave {
      position: absolute;
      top: 50%;
      left: 50%;
      z-index: 2;
      width: 140px;
      height: 140px;
      margin-left: -70px;
      margin-top: -70px;
      border-radius: 50%;
      border: 1.5px solid rgba(255, 178, 72, 0.72);
      box-shadow: 0 0 28px rgba(255, 110, 20, 0.42), inset 0 0 24px rgba(255, 148, 36, 0.25);
      opacity: 0;
      transform: scale(0.25);
      pointer-events: none;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-shockwave.is-secondary {
      border-color: rgba(255, 224, 146, 0.48);
      border-width: 1px;
      box-shadow: none;
    }

    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-shockwave {
      animation: m3dShockwave 980ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }

    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-shockwave.is-secondary {
      animation: m3dShockwaveWide 1320ms cubic-bezier(0.16, 1, 0.3, 1) 180ms forwards;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-skip {
      position: fixed;
      top: calc(max(var(--safe-bar-top, 0px), var(--safe-top, 0px)) + 16px);
      left: calc(var(--safe-left, 0px) + 16px);
      z-index: 6;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 40px;
      min-width: 74px;
      padding: 0 16px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(12, 16, 30, 0.68);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      color: rgba(244, 246, 251, 0.92);
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.01em;
      cursor: pointer;
      white-space: nowrap;
      transition: background 150ms ease, border-color 150ms ease, color 150ms ease, transform 150ms ease;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-skip:hover {
      background: rgba(26, 34, 58, 0.9);
      border-color: rgba(255, 198, 120, 0.42);
      color: #ffffff;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-skip:active {
      transform: scale(0.96);
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-skip:focus-visible {
      outline: 2px solid #ffb347;
      outline-offset: 2px;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-stage {
      position: relative;
      z-index: 3;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 20px 24px;
      text-align: center;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-flame-wrap {
      position: relative;
      width: 240px;
      height: 210px;
      margin-bottom: -26px;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      opacity: 0;
      transform: translateY(34px) scale(0.5);
      transform-origin: 50% 88%;
      pointer-events: none;
      transition:
        opacity 520ms cubic-bezier(0.16, 1, 0.3, 1),
        transform 720ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-flame-wrap {
      opacity: 1;
      transform: translateY(0) scale(1);
    }

    #${SPLASH_OVERLAY_ID}.is-closing .m3d-vs-flame-wrap {
      transform: translateY(-22px) scale(1.12);
      transition: transform 600ms cubic-bezier(0.22, 1, 0.36, 1), opacity 520ms ease;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-flame-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-flame-svg {
      width: 112px;
      height: 132px;
      margin-bottom: 18px;
      overflow: visible;
      filter: drop-shadow(0 0 26px rgba(255, 110, 20, 0.65));
    }

    #${SPLASH_OVERLAY_ID}.has-canvas-fire .m3d-vs-flame-svg {
      opacity: 0;
      position: absolute;
      pointer-events: none;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-flame-outer {
      transform-origin: 50% 92%;
      animation: m3dFlameOuter 0.62s ease-in-out infinite alternate;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-flame-mid {
      transform-origin: 50% 90%;
      animation: m3dFlameMid 0.46s ease-in-out infinite alternate;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-flame-core {
      transform-origin: 50% 88%;
      animation: m3dFlameCore 0.34s ease-in-out infinite alternate;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-base-glow {
      position: absolute;
      bottom: 10px;
      left: 50%;
      width: 168px;
      height: 22px;
      margin-left: -84px;
      border-radius: 50%;
      background: radial-gradient(ellipse at center, rgba(255, 180, 74, 0.72) 0%, rgba(255, 86, 12, 0.34) 48%, rgba(255, 60, 0, 0) 76%);
      opacity: 0;
      transform: scaleX(0.4);
      transition: opacity 500ms ease, transform 620ms cubic-bezier(0.16, 1, 0.3, 1);
      pointer-events: none;
    }

    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-base-glow {
      opacity: 1;
      transform: scaleX(1.08);
      animation: m3dBaseGlow 0.9s ease-in-out infinite alternate;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-lockup {
      position: relative;
      z-index: 2;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      transform: translateY(-44px);
      transition: transform 760ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-lockup {
      transform: translateY(0);
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-beta {
      margin: 0;
      font-family: 'Chakra Petch', 'Plus Jakarta Sans', sans-serif;
      font-size: clamp(3.1rem, 11.5vw, 6.8rem);
      font-weight: 700;
      line-height: 0.94;
      letter-spacing: 0.48em;
      padding-left: 0.48em;
      background: linear-gradient(180deg, #ffffff 0%, #c8d5f5 100%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      filter: drop-shadow(0 12px 30px rgba(72, 102, 184, 0.25));
      opacity: 0;
      transform: translateY(18px) scale(0.94);
      transition:
        opacity 520ms cubic-bezier(0.16, 1, 0.3, 1),
        transform 680ms cubic-bezier(0.16, 1, 0.3, 1),
        letter-spacing 720ms cubic-bezier(0.16, 1, 0.3, 1),
        padding-left 720ms cubic-bezier(0.16, 1, 0.3, 1),
        filter 560ms ease;
    }

    #${SPLASH_OVERLAY_ID}.is-beta-in .m3d-vs-beta {
      opacity: 1;
      transform: translateY(0) scale(1);
      letter-spacing: 0.22em;
      padding-left: 0.22em;
    }

    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-beta {
      background: linear-gradient(180deg, #fffdf2 0%, #ffd58a 62%, #ff9338 100%);
      -webkit-background-clip: text;
      background-clip: text;
      filter: drop-shadow(0 0 26px rgba(255, 128, 32, 0.52));
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-divider {
      width: 140px;
      height: 1.5px;
      margin: 8px 0 6px;
      border-radius: 99px;
      background: linear-gradient(90deg, rgba(130, 158, 224, 0) 0%, rgba(164, 190, 255, 0.72) 50%, rgba(130, 158, 224, 0) 100%);
      opacity: 0;
      transform: scaleX(0);
      transition: opacity 380ms ease, transform 560ms cubic-bezier(0.16, 1, 0.3, 1), background 480ms ease;
    }

    #${SPLASH_OVERLAY_ID}.is-beta-in .m3d-vs-divider {
      opacity: 1;
      transform: scaleX(1);
    }

    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-divider {
      width: 210px;
      background: linear-gradient(90deg, rgba(255, 120, 20, 0) 0%, rgba(255, 204, 96, 0.92) 50%, rgba(255, 120, 20, 0) 100%);
      box-shadow: 0 0 18px rgba(255, 134, 28, 0.55);
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-version-row {
      display: inline-flex;
      align-items: baseline;
      justify-content: center;
      min-height: 1.15em;
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: clamp(2.5rem, 9.5vw, 5.4rem);
      font-weight: 700;
      line-height: 1.05;
      letter-spacing: 0.05em;
      font-variant-numeric: tabular-nums;
      opacity: 0;
      transform: translateY(10px);
      transition: opacity 260ms ease, transform 380ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    #${SPLASH_OVERLAY_ID}.is-rolling .m3d-vs-version-row,
    #${SPLASH_OVERLAY_ID}.is-typing .m3d-vs-version-row,
    #${SPLASH_OVERLAY_ID}.is-locked .m3d-vs-version-row,
    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-version-row {
      opacity: 1;
      transform: translateY(0);
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-char {
      position: relative;
      display: inline-block;
      min-width: 0.62em;
      text-align: center;
      color: rgba(176, 196, 245, 0.78);
      transform: translateY(0) scale(1);
      transition: color 220ms ease, transform 240ms cubic-bezier(0.16, 1, 0.3, 1), opacity 140ms ease, text-shadow 340ms ease;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-char.is-dot {
      min-width: 0.34em;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-char.is-pending {
      opacity: 0;
      transform: translateY(10px) scale(0.8);
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-char.is-spinning {
      opacity: 0.92;
      color: #c2d4ff;
      text-shadow: 0 0 16px rgba(108, 146, 255, 0.48), 0 -4px 10px rgba(140, 174, 255, 0.25), 0 4px 10px rgba(140, 174, 255, 0.25);
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-char.is-locked-char {
      opacity: 1;
      color: #ffffff;
      text-shadow: 0 0 20px rgba(255, 196, 108, 0.45);
      animation: m3dCharPop 320ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-char.is-locked-char {
      color: #fff5d6;
      text-shadow: 0 0 22px rgba(255, 138, 28, 0.75), 0 0 44px rgba(255, 76, 8, 0.38);
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-cursor {
      display: inline-block;
      width: 3px;
      height: 0.78em;
      margin-left: 7px;
      border-radius: 2px;
      background: linear-gradient(180deg, #ffe08a 0%, #ff7a18 100%);
      box-shadow: 0 0 12px rgba(255, 142, 34, 0.85);
      opacity: 0;
      vertical-align: -0.06em;
      transition: opacity 220ms ease;
    }

    #${SPLASH_OVERLAY_ID}.is-typing .m3d-vs-cursor {
      opacity: 1;
      animation: m3dCursorBlink 0.46s steps(2, start) infinite;
    }

    #${SPLASH_OVERLAY_ID}.is-locked .m3d-vs-cursor,
    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-cursor {
      opacity: 0;
    }

    #${SPLASH_OVERLAY_ID} .m3d-vs-sub {
      margin: 12px 0 0;
      font-size: 12.5px;
      font-weight: 500;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: rgba(186, 198, 226, 0.65);
      opacity: 0;
      transform: translateY(8px);
      transition: opacity 460ms ease, transform 460ms ease, color 460ms ease;
    }

    #${SPLASH_OVERLAY_ID}.is-locked .m3d-vs-sub,
    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-sub {
      opacity: 1;
      transform: translateY(0);
    }

    #${SPLASH_OVERLAY_ID}.is-flame .m3d-vs-sub {
      color: rgba(255, 222, 174, 0.86);
    }

    #${SPLASH_OVERLAY_ID}.is-reduced .m3d-vs-flame-outer,
    #${SPLASH_OVERLAY_ID}.is-reduced .m3d-vs-flame-mid,
    #${SPLASH_OVERLAY_ID}.is-reduced .m3d-vs-flame-core,
    #${SPLASH_OVERLAY_ID}.is-reduced .m3d-vs-ember-bg,
    #${SPLASH_OVERLAY_ID}.is-reduced .m3d-vs-base-glow,
    #${SPLASH_OVERLAY_ID}.is-reduced .m3d-vs-shockwave,
    #${SPLASH_OVERLAY_ID}.is-reduced .m3d-vs-cursor,
    #${SPLASH_OVERLAY_ID}.is-reduced .m3d-vs-char.is-locked-char {
      animation: none !important;
    }

    @keyframes m3dFlameOuter {
      0% { transform: scaleX(0.94) scaleY(0.96) skewX(-2.5deg) rotate(-1.2deg); }
      50% { transform: scaleX(1.05) scaleY(1.07) skewX(2.4deg) rotate(1.6deg); }
      100% { transform: scaleX(0.97) scaleY(1.03) skewX(-1.8deg) rotate(-0.9deg); }
    }

    @keyframes m3dFlameMid {
      0% { transform: scaleX(1.04) scaleY(0.94) skewX(2.2deg); }
      100% { transform: scaleX(0.93) scaleY(1.11) skewX(-2.6deg); }
    }

    @keyframes m3dFlameCore {
      0% { transform: scaleX(0.92) scaleY(0.92); opacity: 0.92; }
      100% { transform: scaleX(1.06) scaleY(1.09); opacity: 1; }
    }

    @keyframes m3dEmberBreath {
      0% { opacity: 0.86; transform: scale(1.05); }
      100% { opacity: 1; transform: scale(1.18); }
    }

    @keyframes m3dBaseGlow {
      0% { opacity: 0.72; transform: scaleX(0.96); }
      100% { opacity: 1; transform: scaleX(1.14); }
    }

    @keyframes m3dShockwave {
      0% { opacity: 0.9; transform: scale(0.24); }
      100% { opacity: 0; transform: scale(4.8); }
    }

    @keyframes m3dShockwaveWide {
      0% { opacity: 0.68; transform: scale(0.2); }
      100% { opacity: 0; transform: scale(6.4); }
    }

    @keyframes m3dCharPop {
      0% { transform: scale(1.26) translateY(-2px); color: #ffe4a3; }
      100% { transform: scale(1) translateY(0); }
    }

    @keyframes m3dCursorBlink {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.12; }
    }

    @media (max-height: 480px) {
      #${SPLASH_OVERLAY_ID} .m3d-vs-flame-wrap {
        width: 170px;
        height: 140px;
        margin-bottom: -18px;
      }
      #${SPLASH_OVERLAY_ID} .m3d-vs-flame-svg {
        width: 82px;
        height: 92px;
        margin-bottom: 10px;
      }
      #${SPLASH_OVERLAY_ID} .m3d-vs-base-glow {
        width: 120px;
        margin-left: -60px;
        bottom: 6px;
      }
      #${SPLASH_OVERLAY_ID} .m3d-vs-lockup {
        transform: translateY(-26px);
      }
      #${SPLASH_OVERLAY_ID} .m3d-vs-beta {
        font-size: clamp(2.15rem, 8.6vw, 3.6rem);
      }
      #${SPLASH_OVERLAY_ID} .m3d-vs-version-row {
        font-size: clamp(1.95rem, 7.6vw, 3.1rem);
      }
      #${SPLASH_OVERLAY_ID} .m3d-vs-sub {
        margin-top: 6px;
        font-size: 11px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      #${SPLASH_OVERLAY_ID} .m3d-vs-flame-outer,
      #${SPLASH_OVERLAY_ID} .m3d-vs-flame-mid,
      #${SPLASH_OVERLAY_ID} .m3d-vs-flame-core,
      #${SPLASH_OVERLAY_ID} .m3d-vs-ember-bg,
      #${SPLASH_OVERLAY_ID} .m3d-vs-base-glow,
      #${SPLASH_OVERLAY_ID} .m3d-vs-shockwave,
      #${SPLASH_OVERLAY_ID} .m3d-vs-cursor,
      #${SPLASH_OVERLAY_ID} .m3d-vs-char.is-locked-char {
        animation: none !important;
      }
    }
  `;
  doc.head.appendChild(style);
}

function createFlameMarkup(doc) {
  const wrap = doc.createElement('div');
  wrap.className = 'm3d-vs-flame-wrap';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = `
    <div class="m3d-vs-base-glow"></div>
    <svg class="m3d-vs-flame-svg" viewBox="0 0 120 140" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="m3dFlameGradOuter" x1="60" y1="132" x2="60" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#c92a00" />
          <stop offset="42%" stop-color="#ff5a0e" />
          <stop offset="100%" stop-color="#ff9b1f" />
        </linearGradient>
        <linearGradient id="m3dFlameGradMid" x1="60" y1="128" x2="60" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ff7400" />
          <stop offset="55%" stop-color="#ffb11e" />
          <stop offset="100%" stop-color="#ffe566" />
        </linearGradient>
        <linearGradient id="m3dFlameGradCore" x1="60" y1="122" x2="60" y2="68" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ffd96b" />
          <stop offset="100%" stop-color="#fffef2" />
        </linearGradient>
      </defs>
      <path class="m3d-vs-flame-outer" fill="url(#m3dFlameGradOuter)" d="M60 12C65 28 84 42 92 64C100 86 92 122 60 130C28 122 20 88 28 66C32 54 38 46 43 38C43 49 48 54 50 56C47 39 51 24 60 12Z" />
      <path class="m3d-vs-flame-mid" fill="url(#m3dFlameGradMid)" d="M61 42C66 56 80 68 82 86C84 106 74 124 60 127C44 124 36 106 39 87C41 72 52 60 61 42Z" />
      <path class="m3d-vs-flame-core" fill="url(#m3dFlameGradCore)" d="M60 76C65 86 72 95 72 106C72 117 67 123 60 124C53 123 48 117 48 106C48 95 55 86 60 76Z" />
    </svg>
  `;

  const canvas = doc.createElement('canvas');
  canvas.className = 'm3d-vs-flame-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  wrap.appendChild(canvas);

  return { wrap, canvas };
}

/**
 * Lightweight 60fps procedural Canvas2D fire simulation:
 * layered curling flame tongues, detaching wisps, glowing incandescent core,
 * and drifting spark embers with velocity trails.
 */
function createCanvasFireRenderer(canvas, win) {
  let ctx = null;
  try {
    ctx = typeof canvas?.getContext === 'function' ? canvas.getContext('2d') : null;
  } catch (_) {
    ctx = null;
  }
  if (!ctx) return null;

  let width = 240;
  let height = 210;
  let lastResizeKey = '';
  const wisps = [];
  const embers = [];

  const syncSize = () => {
    const rect = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : null;
    const cssW = Math.max(120, Math.round(rect?.width || 240));
    const cssH = Math.max(110, Math.round(rect?.height || 210));
    const dpr = Math.min(2, Math.max(1, Number(win?.devicePixelRatio) || 1));
    const key = `${cssW}x${cssH}@${dpr}`;
    if (key === lastResizeKey) return;
    lastResizeKey = key;
    width = cssW;
    height = cssH;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const spawnWisp = (cx, baseY, scale) => {
    wisps.push({
      x: cx + (Math.random() - 0.5) * 34 * scale,
      y: baseY - (42 + Math.random() * 24) * scale,
      vx: (Math.random() - 0.5) * 26 * scale,
      vy: -(48 + Math.random() * 44) * scale,
      r: (11 + Math.random() * 14) * scale,
      life: 0,
      maxLife: 0.45 + Math.random() * 0.42,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: (8 + Math.random() * 12) * scale,
    });
  };

  const spawnEmber = (cx, baseY, scale, burst = false) => {
    const spread = burst ? 58 * scale : 42 * scale;
    embers.push({
      x: cx + (Math.random() - 0.5) * spread,
      y: baseY - (burst ? (10 + Math.random() * 46) : (18 + Math.random() * 58)) * scale,
      vx: (Math.random() - 0.5) * (burst ? 95 : 42) * scale,
      vy: -(burst ? (90 + Math.random() * 110) : (62 + Math.random() * 88)) * scale,
      size: (1.2 + Math.random() * 2.4) * scale,
      life: 0,
      maxLife: 0.75 + Math.random() * 0.95,
      phase: Math.random() * Math.PI * 2,
      freq: 4 + Math.random() * 5,
      hue: Math.random() > 0.35 ? 255 : 210,
    });
  };

  const drawFlameTongue = (t, cx, baseY, halfW, h, swaySpeed, swayAmp, phase, stops) => {
    const sway1 = Math.sin(t * swaySpeed + phase) * swayAmp + Math.sin(t * swaySpeed * 1.9 + phase * 1.3) * (swayAmp * 0.42);
    const sway2 = Math.cos(t * swaySpeed * 1.25 + phase * 0.7) * (swayAmp * 0.85);
    const tipX = cx + sway1;
    const tipY = baseY - h * (0.94 + Math.sin(t * swaySpeed * 2.1 + phase) * 0.08);

    ctx.beginPath();
    ctx.moveTo(cx, baseY + h * 0.06);
    ctx.bezierCurveTo(
      cx - halfW * 1.22,
      baseY - h * 0.06,
      cx - halfW * 1.15 + sway2 * 0.5,
      baseY - h * 0.52,
      tipX,
      tipY
    );
    ctx.bezierCurveTo(
      cx + halfW * 1.15 + sway2 * 0.6,
      baseY - h * 0.5,
      cx + halfW * 1.22,
      baseY - h * 0.06,
      cx,
      baseY + h * 0.06
    );
    ctx.closePath();

    const grad = ctx.createLinearGradient(cx, baseY + 6, tipX, tipY);
    for (const [offset, color] of stops) {
      grad.addColorStop(offset, color);
    }
    ctx.fillStyle = grad;
    ctx.fill();
  };

  let lastT = 0;
  let wispAccum = 0;
  let emberAccum = 0;
  let burstDone = false;

  return {
    reset() {
      wisps.length = 0;
      embers.length = 0;
      burstDone = false;
      wispAccum = 0;
      emberAccum = 0;
      lastT = 0;
    },
    render(secSinceFlame, intensity = 1) {
      syncSize();
      const dt = lastT === 0 ? 0.016 : Math.min(0.05, Math.max(0.004, secSinceFlame - lastT));
      lastT = secSinceFlame;

      const scale = Math.min(width / 220, height / 195);
      const cx = width * 0.5;
      const baseY = height * 0.89;
      const clampedInt = Math.max(0, Math.min(1.25, intensity));

      ctx.clearRect(0, 0, width, height);
      if (clampedInt <= 0.01) return;

      if (!burstDone && clampedInt > 0.3) {
        burstDone = true;
        for (let i = 0; i < 16; i++) spawnEmber(cx, baseY, scale, true);
      }

      // Soft warm ambient aura behind the flame
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const auraR = (68 + Math.sin(secSinceFlame * 7.5) * 8) * scale * (0.7 + clampedInt * 0.35);
      const aura = ctx.createRadialGradient(cx, baseY - 46 * scale, 4 * scale, cx, baseY - 48 * scale, auraR);
      aura.addColorStop(0, `rgba(255, 168, 52, ${(0.34 * clampedInt).toFixed(3)})`);
      aura.addColorStop(0.45, `rgba(255, 78, 12, ${(0.18 * clampedInt).toFixed(3)})`);
      aura.addColorStop(1, 'rgba(255, 50, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, baseY - 46 * scale, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Spawn curling wisps & rising embers
      wispAccum += dt * (18 * clampedInt);
      while (wispAccum >= 1) {
        wispAccum -= 1;
        spawnWisp(cx, baseY, scale);
      }
      emberAccum += dt * (22 * clampedInt);
      while (emberAccum >= 1) {
        emberAccum -= 1;
        spawnEmber(cx, baseY, scale, false);
      }

      // Layer 1: Left & right secondary outer curling tongues
      const hOuter = 132 * scale * (0.4 + 0.6 * clampedInt);
      drawFlameTongue(secSinceFlame, cx - 14 * scale, baseY - 2 * scale, 30 * scale, hOuter * 0.72, 6.4, 15 * scale, 1.4, [
        [0, 'rgba(165, 22, 0, 0.85)'],
        [0.45, 'rgba(240, 68, 6, 0.72)'],
        [0.85, 'rgba(255, 134, 24, 0.45)'],
        [1, 'rgba(255, 168, 40, 0)'],
      ]);
      drawFlameTongue(secSinceFlame, cx + 15 * scale, baseY - 2 * scale, 29 * scale, hOuter * 0.76, 5.9, 16 * scale, 3.8, [
        [0, 'rgba(165, 22, 0, 0.85)'],
        [0.45, 'rgba(242, 74, 8, 0.74)'],
        [0.85, 'rgba(255, 140, 28, 0.45)'],
        [1, 'rgba(255, 174, 48, 0)'],
      ]);

      // Layer 2: Dominant central crimson-to-orange flame body
      drawFlameTongue(secSinceFlame, cx, baseY, 44 * scale, hOuter, 5.1, 14 * scale, 0, [
        [0, 'rgba(196, 28, 0, 0.94)'],
        [0.32, 'rgba(255, 76, 8, 0.92)'],
        [0.7, 'rgba(255, 146, 24, 0.82)'],
        [1, 'rgba(255, 200, 74, 0)'],
      ]);

      // Layer 3: Faster golden mid tongue
      drawFlameTongue(secSinceFlame, cx + Math.sin(secSinceFlame * 4.2) * 3 * scale, baseY - 2 * scale, 29 * scale, hOuter * 0.74, 7.6, 11 * scale, 2.2, [
        [0, 'rgba(255, 108, 12, 0.96)'],
        [0.45, 'rgba(255, 182, 34, 0.94)'],
        [0.85, 'rgba(255, 232, 118, 0.75)'],
        [1, 'rgba(255, 248, 186, 0)'],
      ]);

      // Layer 4: Detaching fiery wisps curling upward off the crest
      for (let i = wisps.length - 1; i >= 0; i--) {
        const w = wisps[i];
        w.life += dt;
        if (w.life >= w.maxLife) {
          wisps.splice(i, 1);
          continue;
        }
        const p = w.life / w.maxLife;
        w.y += w.vy * dt;
        w.x += (w.vx + Math.sin(secSinceFlame * 7.5 + w.swayPhase) * w.swayAmp) * dt;
        const r = Math.max(0.5, w.r * (1 - p * 0.72));
        const alpha = (1 - p) * (1 - p) * 0.56 * clampedInt;
        const g = ctx.createRadialGradient(w.x, w.y, 0, w.x, w.y, r);
        g.addColorStop(0, `rgba(255, 214, 96, ${alpha.toFixed(3)})`);
        g.addColorStop(0.55, `rgba(255, 104, 14, ${(alpha * 0.7).toFixed(3)})`);
        g.addColorStop(1, 'rgba(210, 42, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(w.x, w.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Layer 5: Bright white-gold incandescent core
      drawFlameTongue(secSinceFlame, cx, baseY - 3 * scale, 16 * scale, hOuter * 0.44, 9.5, 6 * scale, 0.9, [
        [0, 'rgba(255, 214, 96, 0.96)'],
        [0.48, 'rgba(255, 245, 190, 0.96)'],
        [1, 'rgba(255, 255, 242, 0)'],
      ]);

      // Layer 6: Rising glowing sparks & embers with motion trails
      for (let i = embers.length - 1; i >= 0; i--) {
        const e = embers[i];
        e.life += dt;
        if (e.life >= e.maxLife) {
          embers.splice(i, 1);
          continue;
        }
        const p = e.life / e.maxLife;
        const prevX = e.x;
        const prevY = e.y;
        e.vx += Math.sin(secSinceFlame * e.freq + e.phase) * 32 * scale * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vy *= 0.985;

        const flicker = 0.7 + 0.3 * Math.sin(secSinceFlame * 18 + e.phase);
        const alpha = (1 - p) * flicker * clampedInt;

        // Subtle hot tail
        ctx.strokeStyle = `rgba(255, ${e.hue === 255 ? 196 : 142}, 68, ${(alpha * 0.55).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, e.size * 0.75 * (1 - p * 0.4));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(e.x, e.y);
        ctx.stroke();

        // Bright ember head
        ctx.fillStyle = `rgba(255, ${e.hue}, 178, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, Math.max(0.6, e.size * (1 - p * 0.45)), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    },
  };
}

/**
 * Full-viewport radial geometric particle burst (triangles, squares, circles,
 * diamonds, hexagons, and 3D-inspired crosshair marks) erupting from screen center
 * when the flame ignites.
 */
function createGeometricBurstRenderer(canvas, win) {
  let ctx = null;
  try {
    ctx = typeof canvas?.getContext === 'function' ? canvas.getContext('2d') : null;
  } catch (_) {
    ctx = null;
  }
  if (!ctx) return null;

  let width = Number(win?.innerWidth) || 800;
  let height = Number(win?.innerHeight) || 600;
  let lastKey = '';
  const particles = [];
  const palette = [
    '#ffb347', // warm amber
    '#ff7a18', // flame orange
    '#ffd97d', // gold highlight
    '#fff4d6', // incandescent ivory
    '#ff5622', // deep ember coral
    '#9bb8ff', // subtle Made3D studio indigo accent
  ];
  const shapes = ['triangle', 'square', 'circle', 'diamond', 'hex', 'cross'];

  const syncSize = () => {
    const cssW = Math.max(200, Math.round(Number(win?.innerWidth) || 800));
    const cssH = Math.max(200, Math.round(Number(win?.innerHeight) || 600));
    const dpr = Math.min(2, Math.max(1, Number(win?.devicePixelRatio) || 1));
    const key = `${cssW}x${cssH}@${dpr}`;
    if (key === lastKey) return;
    lastKey = key;
    width = cssW;
    height = cssH;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const spawnWave = (count, speedMul = 1, filledBias = 0.5) => {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const diagScale = Math.max(0.75, Math.min(1.35, Math.min(width, height) / 560));

    for (let i = 0; i < count; i++) {
      const baseAngle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.42;
      const speed = (165 + Math.random() * 340) * speedMul * diagScale;
      const shape = shapes[Math.floor(Math.random() * shapes.length)];
      const filled = shape === 'cross' ? false : Math.random() < filledBias;
      const color = palette[Math.random() < 0.14 ? 5 : Math.floor(Math.random() * 5)];
      particles.push({
        x: cx + Math.cos(baseAngle) * (8 + Math.random() * 14),
        y: cy + Math.sin(baseAngle) * (8 + Math.random() * 14),
        vx: Math.cos(baseAngle) * speed,
        vy: Math.sin(baseAngle) * speed,
        size: (5 + Math.random() * 11) * diagScale,
        shape,
        filled,
        color,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 4.8,
        drag: 1.55 + Math.random() * 0.9,
        life: 0,
        maxLife: (1.55 + Math.random() * 1.45) * (speedMul < 0.9 ? 1.1 : 1),
        strokeWidth: 1.4 + Math.random() * 1.2,
      });
    }
  };

  const drawShape = (p) => {
    const r = p.size;
    ctx.beginPath();
    switch (p.shape) {
      case 'triangle': {
        for (let k = 0; k < 3; k++) {
          const a = -Math.PI / 2 + (k * Math.PI * 2) / 3;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        break;
      }
      case 'square': {
        ctx.rect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
        break;
      }
      case 'diamond': {
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.68, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.68, 0);
        ctx.closePath();
        break;
      }
      case 'hex': {
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI * 2) / 6;
          const x = Math.cos(a) * r * 0.88;
          const y = Math.sin(a) * r * 0.88;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        break;
      }
      case 'cross': {
        const arm = r * 0.78;
        ctx.moveTo(-arm, 0);
        ctx.lineTo(arm, 0);
        ctx.moveTo(0, -arm);
        ctx.lineTo(0, arm);
        break;
      }
      case 'circle':
      default: {
        ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
        break;
      }
    }

    if (p.filled) {
      ctx.fillStyle = p.color;
      ctx.fill();
    } else {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  };

  let lastT = 0;
  let wave1Done = false;
  let wave2Done = false;
  let wave3Done = false;
  let trickleAccum = 0;

  return {
    reset() {
      particles.length = 0;
      lastT = 0;
      wave1Done = false;
      wave2Done = false;
      wave3Done = false;
      trickleAccum = 0;
    },
    render(secSinceFlame) {
      syncSize();
      const dt = lastT === 0 ? 0.016 : Math.min(0.05, Math.max(0.004, secSinceFlame - lastT));
      lastT = secSinceFlame;

      ctx.clearRect(0, 0, width, height);

      if (!wave1Done) {
        wave1Done = true;
        spawnWave(40, 1.05, 0.54);
      }
      if (!wave2Done && secSinceFlame >= 0.42) {
        wave2Done = true;
        spawnWave(26, 0.78, 0.25);
      }
      if (!wave3Done && secSinceFlame >= 1.25) {
        wave3Done = true;
        spawnWave(18, 0.62, 0.35);
      }

      // Gentle ongoing geometric drift while flame burns
      if (secSinceFlame < 2.8) {
        trickleAccum += dt * 7;
        while (trickleAccum >= 1) {
          trickleAccum -= 1;
          spawnWave(1, 0.48 + Math.random() * 0.25, 0.3);
        }
      }

      ctx.save();
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        const t = p.life / p.maxLife;
        const damping = Math.exp(-p.drag * dt);
        p.vx *= damping;
        p.vy *= damping;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.rotSpeed * dt;

        // Pop in crisply on birth, then gracefully shrink & fade out
        const popIn = Math.min(1, t / 0.1);
        const fadeOut = Math.pow(Math.max(0, 1 - t), 1.35);
        const scale = (0.35 + 0.85 * popIn) * (1 - t * 0.38);

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(scale, scale);
        ctx.globalAlpha = popIn * fadeOut * 0.92;
        if (p.filled || p.shape === 'circle') {
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 10;
        }
        drawShape(p);
        ctx.restore();
      }
      ctx.restore();
    },
  };
}

export function playVersionSplash({
  version = VERSION,
  force = false,
  storage = getDefaultStorage(),
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
  onDone = null,
} = {}) {
  const finishNoop = () => {
    try {
      onDone?.();
    } catch (_) {}
  };

  if (!doc?.body || !win) {
    finishNoop();
    return { skipped: true, skip: () => {}, finished: Promise.resolve() };
  }

  if (!force && !shouldShowVersionSplash(version, storage)) {
    finishNoop();
    return { skipped: true, skip: () => {}, finished: Promise.resolve() };
  }

  const existing = doc.getElementById?.(SPLASH_OVERLAY_ID);
  if (existing) existing.remove?.();

  injectSplashStyles(doc);

  const reducedMotion = detectReducedMotion(doc, win);
  const timeline = buildSplashTimeline(version, { reducedMotion });

  const overlay = doc.createElement('div');
  overlay.id = SPLASH_OVERLAY_ID;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', `Made3D Studio Beta ${timeline.version}`);
  if (reducedMotion) overlay.classList.add('is-reduced');

  const emberBg = doc.createElement('div');
  emberBg.className = 'm3d-vs-ember-bg';
  emberBg.setAttribute('aria-hidden', 'true');

  const burstCanvas = doc.createElement('canvas');
  burstCanvas.className = 'm3d-vs-burst-canvas';
  burstCanvas.setAttribute('aria-hidden', 'true');
  const burstRenderer = reducedMotion ? null : createGeometricBurstRenderer(burstCanvas, win);

  const shockwave = doc.createElement('div');
  shockwave.className = 'm3d-vs-shockwave';
  shockwave.setAttribute('aria-hidden', 'true');

  const shockwave2 = doc.createElement('div');
  shockwave2.className = 'm3d-vs-shockwave is-secondary';
  shockwave2.setAttribute('aria-hidden', 'true');

  const skipBtn = doc.createElement('button');
  skipBtn.type = 'button';
  skipBtn.id = 'm3d-version-splash-skip';
  skipBtn.className = 'm3d-vs-skip';
  skipBtn.textContent = getSkipLabel(doc);

  const stage = doc.createElement('div');
  stage.className = 'm3d-vs-stage';

  const { wrap: flameWrap, canvas: flameCanvas } = createFlameMarkup(doc);
  const fireRenderer = reducedMotion ? null : createCanvasFireRenderer(flameCanvas, win);
  if (fireRenderer) {
    overlay.classList.add('has-canvas-fire');
  }

  const lockup = doc.createElement('div');
  lockup.className = 'm3d-vs-lockup';

  const betaEl = doc.createElement('h1');
  betaEl.className = 'm3d-vs-beta';
  betaEl.textContent = 'BETA';

  const dividerEl = doc.createElement('div');
  dividerEl.className = 'm3d-vs-divider';
  dividerEl.setAttribute('aria-hidden', 'true');

  const versionRow = doc.createElement('div');
  versionRow.className = 'm3d-vs-version-row';
  versionRow.setAttribute('aria-live', 'polite');

  const charEls = timeline.chars.map((ch) => {
    const span = doc.createElement('span');
    span.className = 'm3d-vs-char' + (ch === '.' ? ' is-dot' : '');
    span.textContent = reducedMotion ? ch : (ch === '.' ? '.' : '0');
    if (reducedMotion) {
      span.classList.add('is-locked-char');
    } else {
      span.classList.add('is-spinning');
    }
    versionRow.appendChild(span);
    return span;
  });

  const cursorEl = doc.createElement('span');
  cursorEl.className = 'm3d-vs-cursor';
  cursorEl.setAttribute('aria-hidden', 'true');
  versionRow.appendChild(cursorEl);

  const subEl = doc.createElement('p');
  subEl.className = 'm3d-vs-sub';
  subEl.textContent = 'Made3D Studio';

  lockup.append(betaEl, dividerEl, versionRow, subEl);
  stage.append(flameWrap, lockup);
  overlay.append(emberBg, burstCanvas, shockwave, shockwave2, skipBtn, stage);
  doc.body.appendChild(overlay);

  let closed = false;
  let closing = false;
  let rafId = 0;
  let closeTimer = 0;
  let safetyTimer = 0;
  const timers = [];
  let resolveFinished = null;
  const finished = new Promise((resolve) => {
    resolveFinished = resolve;
  });

  const cancelPending = () => {
    if (rafId && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    while (timers.length) {
      clearTimeout(timers.pop());
    }
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = 0;
    }
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = 0;
    }
  };

  const onKeyDown = (e) => {
    if (e?.key === 'Escape') {
      e.preventDefault?.();
      closeSplash({ immediate: false });
    }
  };

  const closeSplash = ({ immediate = false } = {}) => {
    if (closed) return;
    if (closing && !immediate) return;
    closing = true;
    cancelPending();
    if (!force) {
      markVersionSplashSeen(timeline.version, storage);
    }
    win.removeEventListener?.('keydown', onKeyDown, true);

    const finalize = () => {
      if (closed) return;
      closed = true;
      overlay.remove?.();
      resolveFinished?.();
      finishNoop();
    };

    if (immediate) {
      finalize();
      return;
    }

    overlay.classList.add('is-closing');
    closeTimer = setTimeout(finalize, 580);
  };

  skipBtn.addEventListener('click', () => closeSplash({ immediate: false }));
  win.addEventListener?.('keydown', onKeyDown, true);

  if (reducedMotion) {
    overlay.classList.add('is-beta-in', 'is-locked', 'is-flame');
    const tClose = setTimeout(() => closeSplash({ immediate: false }), timeline.closeStartMs);
    tClose?.unref?.();
    timers.push(tClose);
  } else {
    const getNow = () => (typeof win.performance?.now === 'function' ? win.performance.now() : Date.now());
    const startTs = getNow();
    const lockedFlags = timeline.chars.map(() => false);
    let lastRollTick = -1;
    let enteredBeta = false;
    let enteredRolling = false;
    let enteredTyping = false;
    let enteredLocked = false;
    let enteredFlame = false;

    const tick = () => {
      if (closed || closing) return;
      const elapsed = Math.max(0, getNow() - startTs);

      if (!enteredBeta && elapsed >= timeline.betaInMs) {
        enteredBeta = true;
        overlay.classList.add('is-beta-in');
      }

      if (!enteredRolling && elapsed >= timeline.cascadeStartMs) {
        enteredRolling = true;
        overlay.classList.add('is-rolling');
      }

      // Phase A: energetic cascading numbers climbing rapidly toward 0.2.x
      if (elapsed >= timeline.cascadeStartMs && elapsed < timeline.typeStartMs) {
        const rollStep = Math.floor((elapsed - timeline.cascadeStartMs) / 34);
        if (rollStep !== lastRollTick) {
          lastRollTick = rollStep;
          const progress = (elapsed - timeline.cascadeStartMs) / Math.max(1, timeline.typeStartMs - timeline.cascadeStartMs);
          for (let i = 0; i < charEls.length; i++) {
            const ch = timeline.chars[i];
            if (ch === '.') {
              charEls[i].textContent = '.';
            } else {
              const nextDigit =
                progress > 0.72 && i === 0
                  ? '0'
                  : progress > 0.86 && i === 2
                    ? '2'
                    : String((rollStep * 3 + i * 7 + Math.floor(Math.random() * 10)) % 10);
              charEls[i].textContent = nextDigit;
            }
          }
        }
      }

      // Phase B: progressive left-to-right lock-in ("se escriba poco a poco 0.2.5")
      if (elapsed >= timeline.typeStartMs) {
        if (!enteredTyping) {
          enteredTyping = true;
          overlay.classList.remove('is-rolling');
          overlay.classList.add('is-typing');
          for (let i = 0; i < charEls.length; i++) {
            charEls[i].classList.remove('is-spinning');
            charEls[i].classList.add('is-pending');
          }
        }

        const spinStep = Math.floor((elapsed - timeline.typeStartMs) / 30);
        const shouldSpinNow = spinStep !== lastRollTick;
        if (shouldSpinNow) lastRollTick = spinStep;

        let activeSlot = -1;
        for (let i = 0; i < timeline.chars.length; i++) {
          if (!lockedFlags[i]) {
            activeSlot = i;
            break;
          }
        }

        for (let i = 0; i < timeline.chars.length; i++) {
          if (lockedFlags[i]) continue;
          const lockAt = timeline.charLockTimesMs[i];
          const ch = timeline.chars[i];
          if (elapsed >= lockAt) {
            lockedFlags[i] = true;
            charEls[i].classList.remove('is-pending', 'is-spinning');
            charEls[i].classList.add('is-locked-char');
            charEls[i].textContent = ch;
          } else if (i === activeSlot) {
            charEls[i].classList.remove('is-pending');
            charEls[i].classList.add('is-spinning');
            if (ch === '.') {
              charEls[i].textContent = '.';
            } else if (shouldSpinNow) {
              charEls[i].textContent = String((spinStep * 5 + i * 3 + Math.floor(Math.random() * 10)) % 10);
            }
          }
        }
      }

      if (!enteredLocked && elapsed >= timeline.typeEndMs) {
        enteredLocked = true;
        overlay.classList.remove('is-typing');
        overlay.classList.add('is-locked');
        for (let i = 0; i < charEls.length; i++) {
          charEls[i].classList.remove('is-pending', 'is-spinning');
          charEls[i].classList.add('is-locked-char');
          charEls[i].textContent = timeline.chars[i];
        }
      }

      if (!enteredFlame && elapsed >= timeline.flameStartMs) {
        enteredFlame = true;
        overlay.classList.add('is-flame');
        fireRenderer?.reset();
        burstRenderer?.reset();
      }

      // Phase C: living procedural Canvas 2D fire + full-viewport geometric burst
      if (enteredFlame) {
        const secSinceFlame = Math.max(0, (elapsed - timeline.flameStartMs) / 1000);
        if (fireRenderer) {
          const fadeIn = Math.min(1, secSinceFlame / 0.36);
          fireRenderer.render(secSinceFlame, fadeIn);
        }
        if (burstRenderer) {
          burstRenderer.render(secSinceFlame);
        }
      }

      if (elapsed >= timeline.closeStartMs) {
        closeSplash({ immediate: false });
        return;
      }

      if (typeof win.requestAnimationFrame === 'function') {
        rafId = win.requestAnimationFrame(tick);
      }
    };

    if (typeof win.requestAnimationFrame === 'function') {
      rafId = win.requestAnimationFrame(tick);
    } else {
      overlay.classList.add('is-beta-in', 'is-locked', 'is-flame');
      const tClose = setTimeout(() => closeSplash({ immediate: false }), timeline.closeStartMs);
      tClose?.unref?.();
      timers.push(tClose);
    }

    safetyTimer = setTimeout(() => closeSplash({ immediate: false }), timeline.totalMs + 2500);
    safetyTimer?.unref?.();
  }

  return {
    skipped: false,
    skip: () => closeSplash({ immediate: false }),
    finished,
  };
}
