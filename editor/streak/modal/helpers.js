import { readLanguagePreference } from '../../ui/languagePreferences.js';

export function isEn() {
  try {
    return String(document?.documentElement?.lang || readLanguagePreference() || 'es')
      .toLowerCase()
      .startsWith('en');
  } catch (_) {
    return false;
  }
}

export function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const SVG_CHEVRON_LEFT = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>`;
export const SVG_CHEVRON_RIGHT = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>`;
export const SVG_SHUFFLE = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>`;
export const SVG_GRID = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`;
export const SVG_LOCK = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
export const SVG_UNLOCK = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/></svg>`;
export const SVG_SNOWFLAKE = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/><line x1="19.07" y1="4.93" x2="4.93" y2="19.07"/></svg>`;
export const SVG_GIFT = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>`;
export const SVG_CHECK = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;
export const SVG_EDIT = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
export const SVG_TRASH = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`;
export const SVG_FLAME = `<svg class="m3d-inline-icon" viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M12 2c.7 3.2 3.2 5.3 4.8 7.9 1.1 1.8 1.7 3.5 1.7 5.2a6.5 6.5 0 0 1-13 0c0-2.6 1.2-4.8 2.8-6.4.1 1.4.8 2.4 1.7 2.8C9.8 7.9 10.6 4.7 12 2z"/></svg>`;
export const SVG_PAW = `<svg class="m3d-inline-icon" viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><circle cx="7" cy="9" r="2.2"/><circle cx="12" cy="6.5" r="2.2"/><circle cx="17" cy="9" r="2.2"/><path d="M12 11.2c-3.1 0-5.8 2.4-5.8 5.2 0 2 1.5 3.1 3.3 3.1 1 0 1.8-.4 2.5-.4s1.5.4 2.5.4c1.8 0 3.3-1.1 3.3-3.1 0-2.8-2.7-5.2-5.8-5.2z"/></svg>`;
export const SVG_SHIRT = `<svg class="m3d-inline-icon" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23Z"/></svg>`;
export const SVG_FOLDER = `<svg class="m3d-inline-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>`;
export const SVG_WARN = `<svg class="m3d-inline-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
export const SVG_STAR_SM = `<svg class="m3d-inline-icon" viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M12 2l2.4 7.2H22l-6.1 4.4 2.3 7.2L12 16.4l-6.2 4.4 2.3-7.2L2 9.2h7.6Z"/></svg>`;

export function spawnHeartPop(container, label = '♥', isCoin = false) {
  if (!container) return;
  const el = document.createElement('span');
  el.className = 'm3d-pet-heart-pop' + (isCoin ? ' is-coin' : '');
  el.textContent = label;
  const left = 34 + Math.random() * 32;
  const top = 28 + Math.random() * 22;
  const dx = (Math.random() - 0.5) * 48;
  el.style.left = `${left}%`;
  el.style.top = `${top}%`;
  el.style.setProperty('--dx', `${dx.toFixed(1)}px`);
  container.appendChild(el);
  setTimeout(() => el.remove(), 860);
}

export function getAnimDurationMs(animDef) {
  if (!animDef) return 950;
  switch (animDef.iconKey) {
    case 'supernova':
    case 'sleigh':
      return 1250;
    case 'confetti':
    case 'quantum':
    case 'zoomies':
    case 'jingle':
    case 'spin':
      return 1080;
    case 'faint':
    case 'sob':
    case 'shatter':
    case 'ghost':
    case 'eclipse':
      return 1850;
    default:
      return 960;
  }
}

export function spawnAnimationFxBurst(layer, animDef, { compact = false } = {}) {
  if (!layer || !animDef || isReducedMotion()) return;
  const color = animDef.color || '#38bdf8';
  const key = animDef.iconKey || '';
  const isLost = animDef.trigger === 'streak_lost';
  const isLegendary = animDef.rarity === 'legendary';
  const isStrange = animDef.rarity === 'strange';

  // Expanding shockwave / energy ring
  const ring = document.createElement('span');
  ring.className = `m3d-anim-fx-ring ${isLost ? 'is-lost' : ''} ${isLegendary ? 'is-double' : ''}`;
  ring.style.setProperty('--fx-color', color);
  layer.appendChild(ring);
  setTimeout(() => ring.remove(), isLost ? 1200 : 880);

  if (isLegendary || key === 'quantum' || key === 'jingle' || key === 'shatter' || key === 'eclipse') {
    const ring2 = document.createElement('span');
    ring2.className = 'm3d-anim-fx-ring is-delayed';
    ring2.style.setProperty('--fx-color', key === 'supernova' || key === 'sleigh' ? '#fef08a' : key === 'shatter' ? '#e0f2fe' : color);
    layer.appendChild(ring2);
    setTimeout(() => ring2.remove(), 1100);
  }

  // Radial particles / streaks / tears / snow depending on pack identity
  const count = compact ? (isLegendary ? 8 : 6) : (isLegendary ? 14 : isStrange ? 11 : 8);
  const spread = compact ? 52 : 84;
  const palette =
    key === 'disco'
      ? ['#ec4899', '#fbbf24', '#38bdf8', '#a855f7', '#34d399']
      : key === 'supernova' || key === 'sleigh'
        ? ['#fef08a', '#fbbf24', '#f59e0b', '#ffffff']
        : key === 'confetti'
          ? ['#fbbf24', '#f472b6', '#38bdf8', '#34d399', '#c084fc']
          : key === 'jingle'
            ? ['#ef4444', '#fde047', '#4ade80', '#ffffff']
            : key === 'snowdance' || key === 'shatter'
              ? ['#e0f2fe', '#7dd3fc', '#67e8f9', '#ffffff']
              : key === 'ghost'
                ? ['#ddd6fe', '#c4b5fd', '#a78bfa', '#ffffff']
                : key === 'sob'
                  ? ['#93c5fd', '#60a5fa', '#38bdf8']
                  : [color, '#ffffff', color];

  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    const pColor = palette[i % palette.length];
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const dist = spread * (0.68 + Math.random() * 0.45);
    const dx = Math.cos(angle) * dist;
    const dy = key === 'sob'
      ? Math.abs(Math.sin(angle)) * (spread * 0.72) + 22
      : key === 'ghost'
        ? -Math.abs(Math.sin(angle)) * (spread * 0.9) - 14
        : Math.sin(angle) * dist - (key === 'boing' || key === 'sleigh' ? 14 : 4);
    const isStreak = key === 'zoomies' || key === 'comet' || key === 'jetpack' || key === 'quantum';
    const isSnow = key === 'snowdance' || key === 'sleigh' || key === 'jingle' || key === 'shatter';
    const isTear = key === 'sob';
    p.className = `m3d-anim-fx-spark ${isStreak ? 'is-streak' : ''} ${isTear ? 'is-tear' : ''} ${isSnow ? 'is-diamond' : ''}`;
    p.style.setProperty('--fx-x', `${dx.toFixed(1)}px`);
    p.style.setProperty('--fx-y', `${dy.toFixed(1)}px`);
    p.style.setProperty('--fx-color', pColor);
    p.style.setProperty('--fx-rot', `${(angle * 180) / Math.PI}deg`);
    p.style.setProperty('--fx-delay', `${(i * 18)}ms`);
    p.style.setProperty('--fx-size', `${(compact ? 5 : 6.5) + Math.random() * (compact ? 3 : 5)}px`);
    layer.appendChild(p);
    setTimeout(() => p.remove(), isLost ? 1350 : 980);
  }
}

export function replayClass(el, className) {
  if (!el || !className) return;
  el.classList.remove('is-petted', 'is-swap-right', 'is-swap-left', 'is-shuffling');
  void el.offsetWidth;
  el.classList.add(className);
}

export function isReducedMotion() {
  try {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (_) {
    return false;
  }
}

export function pulseElement(el, className = 'is-bumped', durationMs = 460) {
  if (!el) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
  setTimeout(() => el.classList.remove(className), durationMs);
}

/**
 * Spawns one or more floating tokens that fly along a smooth curved arc from sourceEl to targetEl.
 */
export function launchFlyingTokens(sourceEl, targetEl, { count = 1, className = 'm3d-fly-coin', content = '✦', color = '', size = 0, durationMs = 680, staggerMs = 65, onEachArrive, onAllDone } = {}) {
  if (!targetEl) {
    onAllDone?.();
    return;
  }
  const targetRect = targetEl.getBoundingClientRect();
  if (!targetRect.width && !targetRect.height) {
    onAllDone?.();
    return;
  }
  const dstX = targetRect.left + targetRect.width / 2;
  const dstY = targetRect.top + targetRect.height / 2;

  const srcRect = sourceEl?.getBoundingClientRect?.();
  const srcX = srcRect && (srcRect.width || srcRect.height)
    ? srcRect.left + srcRect.width / 2
    : window.innerWidth / 2;
  const srcY = srcRect && (srcRect.width || srcRect.height)
    ? srcRect.top + srcRect.height / 2
    : window.innerHeight / 2;

  if (isReducedMotion() || typeof document === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    pulseElement(targetEl, className.includes('coin') ? 'is-bumped' : 'is-tab-received');
    onEachArrive?.(count - 1, count);
    onAllDone?.();
    return;
  }

  let finished = 0;
  for (let i = 0; i < count; i++) {
    const token = document.createElement('div');
    token.className = `m3d-fly-token ${className}`;
    if (size > 0) {
      token.style.width = `${size}px`;
      token.style.height = `${size}px`;
    }
    if (color) token.style.setProperty('--fly-color', color);
    const trimmedContent = typeof content === 'string' ? content.trim() : '';
    if (trimmedContent.startsWith('<')) token.innerHTML = trimmedContent;
    else token.textContent = content || '✦';
    token.style.left = `${srcX}px`;
    token.style.top = `${srcY}px`;
    token.style.opacity = '0';
    document.body.appendChild(token);

    const spreadX = (Math.random() - 0.5) * (count > 1 ? 76 : 16);
    const spreadY = (Math.random() - 0.5) * (count > 1 ? 36 : 10);
    const startX = srcX + spreadX;
    const startY = srcY + spreadY;
    const arcLift = 60 + Math.random() * 54;
    const ctrlX = (startX + dstX) / 2 + (Math.random() - 0.5) * 90;
    const ctrlY = Math.min(startY, dstY) - arcLift;
    const delay = i * staggerMs;

    setTimeout(() => {
      const startTime = performance.now();
      token.style.opacity = '1';
      const step = (now) => {
        const rawT = (now - startTime) / durationMs;
        const t = Math.max(0, Math.min(1, rawT));
        // Ease in-out cubic for snappy, joyful landing
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const inv = 1 - e;
        const x = inv * inv * startX + 2 * inv * e * ctrlX + e * e * dstX;
        const y = inv * inv * startY + 2 * inv * e * ctrlY + e * e * dstY;
        const scale = t < 0.2 ? 0.65 + (t / 0.2) * 0.5 : 1.15 - ((t - 0.2) / 0.8) * 0.42;
        token.style.transform = `translate3d(${x - srcX}px, ${y - srcY}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
        if (t > 0.82) token.style.opacity = String(Math.max(0, (1 - t) / 0.18));
        if (t < 1) {
          requestAnimationFrame(step);
        } else {
          token.remove();
          onEachArrive?.(i, count);
          finished += 1;
          if (finished >= count) onAllDone?.();
        }
      };
      requestAnimationFrame(step);
    }, delay);
  }
}

export function formatPassCountdown(cd, en) {
  const parts = [];
  if (cd.days > 0) parts.push(`${cd.days}d`);
  parts.push(`${String(cd.hours).padStart(2, '0')}h`);
  parts.push(`${String(cd.minutes).padStart(2, '0')}m`);
  parts.push(`${String(cd.seconds).padStart(2, '0')}s`);
  if (cd.expired) {
    return en ? 'Ended' : 'Finalizado';
  }
  if (cd.unlocked) {
    return en ? `Ends in ${parts.join(' ')}` : `Termina en ${parts.join(' ')}`;
  }
  return en ? `Opens in ${parts.join(' ')}` : `Faltan ${parts.join(' ')}`;
}
