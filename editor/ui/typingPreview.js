import { isMobilePhoneDevice } from '../../src/core/viewportCoords.js';

const KEYBOARD_LIFT_STYLE_ID = 'm3d-kb-lift-styles';
const KEYBOARD_LIFT_CLASS = 'is-kb-lifting';
const KEYBOARD_LIFT_VAR = '--m3d-kb-lift';
const INLINE_PROXY_ATTR = 'data-m3d-inline-ce';
const KEYBOARD_ACTIVE_THRESHOLD_PX = 40;
const KEYBOARD_GAP_MAX_PX = 12;
const KEYBOARD_GAP_MIN_PX = 6;
const ANDROID_ACCESSORY_CLEARANCE_PX = 56;
const CONTENTEDITABLE_CLEARANCE_PX = 14;

const SKIP_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'range',
  'color',
  'file',
  'button',
  'submit',
  'reset',
  'image',
  'hidden',
  'date',
  'time',
  'datetime-local',
  'month',
  'week',
]);

const _protectedBlurTargets = new WeakSet();

export function isTypingPreviewProtectingBlur(el) {
  return Boolean(el && _protectedBlurTargets.has(el));
}

function resolveElement(target) {
  if (!target) return null;
  if (target.nodeType === 3) return target.parentElement || null;
  return target;
}

function isContentEditableNode(node) {
  return Boolean(
    node &&
      (node.isContentEditable === true ||
        node.getAttribute?.('contenteditable') === 'true' ||
        node.getAttribute?.('contenteditable') === 'plaintext-only' ||
        node.getAttribute?.('contenteditable') === '')
  );
}

export function isTypingPreviewInput(el) {
  const node = resolveElement(el);
  if (!node || node.nodeType !== 1) return false;
  if (node.disabled || node.readOnly) return false;
  if (node.getAttribute?.('readonly') !== null && node.getAttribute?.('readonly') !== undefined) {
    return false;
  }
  const tag = String(node.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (isContentEditableNode(node)) return true;
  if (tag === 'INPUT') {
    const type = String(node.type || node.getAttribute?.('type') || 'text').toLowerCase();
    return !SKIP_INPUT_TYPES.has(type);
  }
  return false;
}

function getInputKind(el) {
  const tag = String(el?.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA') return 'textarea';
  if (tag !== 'INPUT') return 'editable';
  return String(el.type || el.getAttribute?.('type') || 'text').toLowerCase() || 'text';
}

function getTargetInputMode(el, kind) {
  const explicit = String(el?.getAttribute?.('inputmode') || '').trim().toLowerCase();
  if (explicit) return explicit;
  if (kind === 'number') return 'decimal';
  if (kind === 'email') return 'email';
  if (kind === 'url') return 'url';
  if (kind === 'tel') return 'tel';
  if (kind === 'search') return 'search';
  return 'text';
}

function getSameOriginWindowChain(win) {
  const chain = [];
  const seen = new Set();
  let cur = win;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    chain.push(cur);
    try {
      const parent = cur.parent;
      if (!parent || parent === cur) break;
      void parent.document;
      cur = parent;
    } catch (_) {
      break;
    }
  }
  return chain;
}

function getFrameOffsetInTop(chain) {
  let offsetLeft = 0;
  let offsetTop = 0;
  for (let i = 0; i < chain.length - 1; i++) {
    const frameEl = chain[i]?.frameElement;
    if (frameEl && typeof frameEl.getBoundingClientRect === 'function') {
      try {
        const rect = frameEl.getBoundingClientRect();
        if (rect && Number.isFinite(rect.left) && Number.isFinite(rect.top)) {
          offsetLeft += rect.left + (Number(frameEl.clientLeft) || 0);
          offsetTop += rect.top + (Number(frameEl.clientTop) || 0);
        }
      } catch (_) {}
    }
  }
  return { offsetLeft, offsetTop };
}

function isAndroidDevice(win) {
  try {
    return /android/i.test(String(win?.navigator?.userAgent || ''));
  } catch (_) {
    return false;
  }
}

function getViewportMetrics(doc, win) {
  const chain = getSameOriginWindowChain(win);
  const topWin = chain[chain.length - 1] || win;
  const { offsetLeft: frameOffsetLeft, offsetTop: frameOffsetTop } = getFrameOffsetInTop(chain);

  const root = doc?.documentElement || null;
  const cl = root?.classList || null;
  const isRotated90 = Boolean(cl?.contains?.('is-mobile-landscape-90'));
  const hasHorizontalClass = Boolean(cl?.contains?.('is-studio-horizontal'));

  const innerW = Number(win?.innerWidth || root?.clientWidth || 0);
  const innerH = Number(win?.innerHeight || root?.clientHeight || 0);
  const clientW = Number(root?.clientWidth || innerW || 0);
  const clientH = Number(root?.clientHeight || innerH || 0);

  const topDocEl = topWin?.document?.documentElement || null;
  const topInnerW = Number(topWin?.innerWidth || topDocEl?.clientWidth || innerW);
  const topInnerH = Number(topWin?.innerHeight || topDocEl?.clientHeight || innerH);

  const vv = topWin?.visualViewport || win?.visualViewport || null;
  const vvW = Number(vv?.width || topInnerW);
  const vvH = Number(vv?.height || topInnerH);
  const vvTop = Number(vv?.offsetTop || 0);
  const vvLeft = Number(vv?.offsetLeft || 0);
  const vkRectH = Number(
    topWin?.navigator?.virtualKeyboard?.boundingRect?.height ||
      win?.navigator?.virtualKeyboard?.boundingRect?.height ||
      0
  );
  const screenW = Number(topWin?.screen?.width || win?.screen?.width || 0);
  const screenH = Number(topWin?.screen?.height || win?.screen?.height || 0);
  const keyboardInset = Math.max(0, topInnerH - vvH, innerH - vvH, vkRectH);

  let isHorizontal = isRotated90 || hasHorizontalClass;
  if (!isHorizontal) {
    if ((innerW > 0 && innerH > 0 && innerW > innerH) || (topInnerW > 0 && topInnerH > 0 && topInnerW > topInnerH)) {
      isHorizontal = true;
    } else if (vvW > 0 && vvH > 0 && vvW > vvH) {
      isHorizontal = true;
    } else if (keyboardInset > 80 && screenW > 0 && screenH > 0) {
      const angle = Number(
        topWin?.screen?.orientation?.angle ??
          win?.screen?.orientation?.angle ??
          topWin?.orientation ??
          win?.orientation ??
          0
      );
      if (Math.abs(angle) === 90 || Math.abs(angle) === 270) {
        isHorizontal = true;
      }
    }
  }

  let hasCoarsePointer = false;
  try {
    hasCoarsePointer = Boolean((topWin || win)?.matchMedia?.('(pointer: coarse)')?.matches);
  } catch (_) {}

  const isPhone = (() => {
    try {
      return isMobilePhoneDevice({ window: topWin || win, navigator: (topWin || win)?.navigator });
    } catch (_) {
      return false;
    }
  })();

  const effectiveVvH =
    topInnerH - vvH <= KEYBOARD_ACTIVE_THRESHOLD_PX && vkRectH > KEYBOARD_ACTIVE_THRESHOLD_PX
      ? Math.max(100, vvH - vkRectH)
      : vvH;

  return {
    isRotated90,
    isHorizontal,
    innerW,
    innerH,
    clientW,
    clientH,
    topInnerW,
    topInnerH,
    frameOffsetLeft,
    frameOffsetTop,
    vvW,
    vvH,
    effectiveVvH,
    vvTop,
    vvLeft,
    vkRectH,
    keyboardInset,
    visibleTop: vvTop - frameOffsetTop,
    visibleBottom: vvTop + effectiveVvH - frameOffsetTop,
    isCompactLandscape:
      isRotated90 ||
      isPhone ||
      hasCoarsePointer ||
      (vvH > 0 && vvH <= 560) ||
      keyboardInset > 60,
    isCompactMobile:
      isRotated90 ||
      isPhone ||
      hasCoarsePointer ||
      (vvH > 0 && vvH <= 560) ||
      (vvW > 0 && vvW <= 600) ||
      keyboardInset > 60,
  };
}

export function shouldShowTypingPreview(doc, win) {
  const m = getViewportMetrics(doc, win);
  return Boolean(m.isHorizontal && m.isCompactLandscape);
}

export function shouldHideAndroidAutofillBar(doc, win) {
  if (!isAndroidDevice(win)) return false;
  const m = getViewportMetrics(doc, win);
  return Boolean(m.isCompactMobile);
}

export function shouldUseInlineContentEditable(el, doc, win) {
  if (!el || !shouldHideAndroidAutofillBar(doc, win)) return false;
  if (isContentEditableNode(el)) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;
  const kind = getInputKind(el);
  if (kind === 'password' || kind === 'email' || kind === 'tel') return false;
  return true;
}

function injectStyles(doc) {
  if (!doc?.head || doc.getElementById?.(KEYBOARD_LIFT_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = KEYBOARD_LIFT_STYLE_ID;
  style.textContent = `
    html.${KEYBOARD_LIFT_CLASS} > body {
      transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
      will-change: transform;
    }
    [${INLINE_PROXY_ATTR}="true"] {
      display: flex;
      align-items: center;
      box-sizing: border-box;
      outline: none;
      white-space: pre;
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: none;
      -webkit-user-select: text;
      user-select: text;
      caret-color: var(--accent, #5b78bd);
      border-color: var(--accent, #5b78bd) !important;
      box-shadow: 0 0 0 2px var(--accent-soft, rgba(91, 120, 189, 0.24)) !important;
      cursor: text;
      touch-action: pan-x;
    }
    [${INLINE_PROXY_ATTR}="true"]::-webkit-scrollbar {
      display: none;
    }
    [${INLINE_PROXY_ATTR}="true"][data-multiline="true"] {
      display: block;
      white-space: pre-wrap;
      overflow-wrap: break-word;
      overflow-y: auto;
      overflow-x: auto;
      touch-action: pan-y pan-x;
    }
    [${INLINE_PROXY_ATTR}="true"]:empty::before {
      content: attr(data-placeholder);
      color: var(--text-dim, #a0a7b5);
      opacity: 0.72;
      pointer-events: none;
    }
    @media (prefers-reduced-motion: reduce) {
      html.${KEYBOARD_LIFT_CLASS} > body {
        transition: none;
      }
    }
  `;
  doc.head.appendChild(style);
}

function isVerticallyScrollable(el, win) {
  if (!el || el.nodeType !== 1) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'HTML' || tag === 'BODY') return false;
  const scrollH = Number(el.scrollHeight || 0);
  const clientH = Number(el.clientHeight || 0);
  if (!(scrollH > clientH + 1)) return false;
  try {
    const cs = win?.getComputedStyle?.(el);
    if (!cs) return false;
    const oy = String(cs.overflowY || cs.overflow || '').toLowerCase();
    return oy === 'auto' || oy === 'scroll' || oy === 'overlay';
  } catch (_) {
    return false;
  }
}

function scrollAncestorsToReveal(el, doc, win, targetSafeTop, targetSafeBottom) {
  if (!el || typeof el.getBoundingClientRect !== 'function') return;
  let parent = el.parentElement || null;
  while (parent && parent !== doc.body && parent !== doc.documentElement) {
    if (isVerticallyScrollable(parent, win)) {
      try {
        const elRect = el.getBoundingClientRect();
        const pRect = parent.getBoundingClientRect();
        if (elRect && pRect) {
          const clampBottom = Math.min(targetSafeBottom, pRect.bottom - 8);
          const clampTop = Math.max(targetSafeTop, pRect.top + 8);
          const maxScroll = Math.max(0, (Number(parent.scrollHeight) || 0) - (Number(parent.clientHeight) || 0));
          const curScroll = Number(parent.scrollTop) || 0;
          if (elRect.bottom > clampBottom) {
            const delta = elRect.bottom - clampBottom;
            parent.scrollTop = Math.min(maxScroll, curScroll + delta);
          } else if (elRect.top < clampTop) {
            const delta = clampTop - elRect.top;
            parent.scrollTop = Math.max(0, curScroll - delta);
          }
        }
      } catch (_) {}
    }
    parent = parent.parentElement || null;
  }
}

export function getKeyboardSafeZone({
  visibleTop = 0,
  visibleBottom = 0,
  fieldHeight = 36,
  isAndroid = false,
  isContentEditableProxy = false,
} = {}) {
  const avail = Math.max(0, visibleBottom - visibleTop);
  const gap = Math.min(KEYBOARD_GAP_MAX_PX, Math.max(KEYBOARD_GAP_MIN_PX, Math.floor(avail * 0.06)));
  const targetSafeTop = visibleTop + gap;
  const fieldH = Math.max(0, Number(fieldHeight) || 0);
  const baseSafeMargin = isContentEditableProxy
    ? CONTENTEDITABLE_CLEARANCE_PX
    : isAndroid
      ? ANDROID_ACCESSORY_CLEARANCE_PX
      : Math.min(28, Math.max(gap, Math.round(avail * 0.14)));
  const maxAllowedMargin = Math.max(gap, avail - fieldH - gap * 2);
  const effectiveBottomMargin = Math.min(baseSafeMargin, maxAllowedMargin);
  return {
    gap,
    targetSafeTop,
    targetSafeBottom: visibleBottom - effectiveBottomMargin,
    bottomMargin: effectiveBottomMargin,
  };
}

export function computeKeyboardLiftPx({
  rectTop,
  rectBottom,
  currentLiftY = 0,
  visibleTop = 0,
  visibleBottom = 0,
  isAndroid = false,
  isContentEditableProxy = false,
} = {}) {
  if (!Number.isFinite(rectTop) || !Number.isFinite(rectBottom)) return 0;
  if (!Number.isFinite(visibleBottom) || visibleBottom <= visibleTop) return 0;

  const { targetSafeTop, targetSafeBottom } = getKeyboardSafeZone({
    visibleTop,
    visibleBottom,
    fieldHeight: rectBottom - rectTop,
    isAndroid,
    isContentEditableProxy,
  });

  const baseTop = rectTop + (Number(currentLiftY) || 0);
  const baseBottom = rectBottom + (Number(currentLiftY) || 0);
  const overflowBelow = baseBottom - targetSafeBottom;
  if (overflowBelow <= 0) return 0;

  const maxLift = Math.max(0, baseTop - targetSafeTop);
  return Math.round(Math.min(overflowBelow, maxLift));
}

function dispatchTargetEvent(el, win, eventType, EventCtorName = 'Event', init = {}) {
  if (!el || typeof el.dispatchEvent !== 'function') return true;
  try {
    const Ctor = win?.[EventCtorName] || (typeof globalThis[EventCtorName] === 'function' ? globalThis[EventCtorName] : null);
    if (!Ctor) return true;
    const ev = new Ctor(eventType, init);
    return el.dispatchEvent(ev);
  } catch (_) {
    return true;
  }
}

function applyProxyStylesFromInput(proxy, source, win) {
  if (!proxy?.style) return;
  const cs = typeof win?.getComputedStyle === 'function' ? win.getComputedStyle(source) : null;
  if (!cs) return;
  const props = [
    'width',
    'minWidth',
    'maxWidth',
    'height',
    'minHeight',
    'maxHeight',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
    'marginTop',
    'marginRight',
    'marginBottom',
    'marginLeft',
    'borderTopWidth',
    'borderRightWidth',
    'borderBottomWidth',
    'borderLeftWidth',
    'borderTopStyle',
    'borderRightStyle',
    'borderBottomStyle',
    'borderLeftStyle',
    'borderTopColor',
    'borderRightColor',
    'borderBottomColor',
    'borderLeftColor',
    'borderTopLeftRadius',
    'borderTopRightRadius',
    'borderBottomRightRadius',
    'borderBottomLeftRadius',
    'backgroundColor',
    'color',
    'fontFamily',
    'fontSize',
    'fontWeight',
    'fontStyle',
    'lineHeight',
    'letterSpacing',
    'textAlign',
    'flex',
    'gridArea',
  ];
  for (const prop of props) {
    const val = cs[prop];
    if (val !== undefined && val !== '') {
      proxy.style[prop] = val;
    }
  }
}

function placeCaretInContentEditable(el, start, end, doc, win) {
  try {
    const sel = win?.getSelection?.();
    if (!sel || typeof doc?.createRange !== 'function') return;
    const textNode = el.firstChild;
    const range = doc.createRange();
    if (!textNode) {
      range.selectNodeContents(el);
      range.collapse(true);
    } else {
      const len = String(textNode.textContent || '').length;
      const s = Math.max(0, Math.min(len, Number(start ?? len)));
      const e = Math.max(s, Math.min(len, Number(end ?? s)));
      range.setStart(textNode, s);
      range.setEnd(textNode, e);
    }
    sel.removeAllRanges();
    sel.addRange(range);
  } catch (_) {}
}

export function initTypingPreview(
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null
) {
  if (
    !doc ||
    !win ||
    !doc.body ||
    typeof doc.createElement !== 'function' ||
    typeof doc.addEventListener !== 'function'
  ) {
    return () => {};
  }

  const rootEl = doc.documentElement;
  if (rootEl && typeof rootEl._m3dKbLiftCleanup === 'function') {
    return rootEl._m3dKbLiftCleanup;
  }

  injectStyles(doc);

  let activeEl = null; // real input or contenteditable element
  let proxyEl = null; // in-place contenteditable replacement on Android landscape
  let proxySource = null;
  let proxyInitialValue = '';
  let proxySourcePrevDisplay = '';
  let proxyCleanupFns = [];
  let currentLiftY = 0;
  let rafId = 0;
  let settleTimers = [];
  let clearClassTimer = 0;
  let blurTimer = 0;

  const clearSettleTimers = () => {
    while (settleTimers.length) {
      clearTimeout(settleTimers.pop());
    }
  };

  const clearBlurTimer = () => {
    if (blurTimer) {
      clearTimeout(blurTimer);
      blurTimer = 0;
    }
  };

  const clearResetClassTimer = () => {
    if (clearClassTimer) {
      clearTimeout(clearClassTimer);
      clearClassTimer = 0;
    }
  };

  const setLiftY = (nextY, { immediate = false } = {}) => {
    const clamped = Math.max(0, Math.round(Number(nextY) || 0));
    clearResetClassTimer();

    if (clamped > 0) {
      currentLiftY = clamped;
      rootEl?.classList?.add?.(KEYBOARD_LIFT_CLASS);
      rootEl?.style?.setProperty?.(KEYBOARD_LIFT_VAR, `${clamped}px`);
      if (doc.body?.style) {
        doc.body.style.transform = `translate3d(0, -${clamped}px, 0)`;
      }
      return;
    }

    const hadLift = currentLiftY > 0;
    currentLiftY = 0;
    rootEl?.style?.removeProperty?.(KEYBOARD_LIFT_VAR);
    if (!doc.body?.style) {
      rootEl?.classList?.remove?.(KEYBOARD_LIFT_CLASS);
      return;
    }

    if (immediate || !hadLift) {
      doc.body.style.transform = '';
      rootEl?.classList?.remove?.(KEYBOARD_LIFT_CLASS);
      return;
    }

    doc.body.style.transform = 'translate3d(0, 0px, 0)';
    clearClassTimer = setTimeout(() => {
      clearClassTimer = 0;
      if (currentLiftY === 0) {
        if (doc.body?.style) doc.body.style.transform = '';
        rootEl?.classList?.remove?.(KEYBOARD_LIFT_CLASS);
      }
    }, 200);
  };

  const syncProxyToSource = ({ dispatchInput = true, dispatchChange = false } = {}) => {
    if (!proxyEl || !proxySource) return;
    const isMultiline = proxyEl.getAttribute?.('data-multiline') === 'true';
    let val = String(proxyEl.textContent ?? '');
    if (!isMultiline && /[\r\n]/.test(val)) {
      val = val.replace(/[\r\n]+/g, '');
      proxyEl.textContent = val;
      placeCaretInContentEditable(proxyEl, val.length, val.length, doc, win);
    }
    const maxLen = Number(proxySource.maxLength);
    if (Number.isFinite(maxLen) && maxLen > 0 && val.length > maxLen) {
      val = val.slice(0, maxLen);
      proxyEl.textContent = val;
      placeCaretInContentEditable(proxyEl, val.length, val.length, doc, win);
    }
    // Keep :empty placeholder working if Chromium leaves a stray <br> after clearing
    if (val === '' && typeof proxyEl.innerHTML === 'string' && proxyEl.innerHTML !== '') {
      proxyEl.innerHTML = '';
    }
    const changedFromSource = proxySource.value !== val;
    if (changedFromSource) {
      proxySource.value = val;
    }
    if (dispatchInput && changedFromSource) {
      dispatchTargetEvent(proxySource, win, 'input', 'Event', { bubbles: true, cancelable: true });
    }
    if (dispatchChange && val !== proxyInitialValue) {
      proxyInitialValue = val;
      dispatchTargetEvent(proxySource, win, 'change', 'Event', { bubbles: true, cancelable: true });
    }
  };

  const unmountProxy = ({ finalize = false, dispatchBlur = finalize } = {}) => {
    const src = proxySource;
    const prx = proxyEl;
    if (!prx && !src) return;

    if (finalize && src && prx) {
      syncProxyToSource({ dispatchInput: true, dispatchChange: true });
    }

    while (proxyCleanupFns.length) {
      try {
        proxyCleanupFns.pop()();
      } catch (_) {}
    }

    proxyEl = null;
    proxySource = null;
    proxyInitialValue = '';

    if (src) {
      if (src.style) {
        src.style.display = proxySourcePrevDisplay;
      }
      _protectedBlurTargets.delete(src);
      if (dispatchBlur) {
        dispatchTargetEvent(src, win, 'blur', 'FocusEvent', { bubbles: false });
      }
    }
    proxySourcePrevDisplay = '';
    prx?.remove?.();
  };

  const getVisualTarget = () => proxyEl || activeEl;

  const syncLift = () => {
    rafId = 0;
    const target = getVisualTarget();
    if (!target || !shouldShowTypingPreview(doc, win)) {
      if (currentLiftY > 0) setLiftY(0);
      return;
    }
    if (!proxyEl && !isTypingPreviewInput(target)) {
      if (currentLiftY > 0) setLiftY(0);
      return;
    }

    const metrics = getViewportMetrics(doc, win);
    if (metrics.isRotated90 || metrics.keyboardInset <= KEYBOARD_ACTIVE_THRESHOLD_PX) {
      if (currentLiftY > 0) setLiftY(0);
      return;
    }

    if (typeof target.getBoundingClientRect !== 'function') return;
    let initialRect = null;
    try {
      initialRect = target.getBoundingClientRect();
    } catch (_) {
      return;
    }
    if (!initialRect || !Number.isFinite(initialRect.top) || !Number.isFinite(initialRect.bottom)) return;

    const android = isAndroidDevice(win);
    const usingCe = Boolean(proxyEl || isContentEditableNode(target));
    const { targetSafeTop, targetSafeBottom } = getKeyboardSafeZone({
      visibleTop: metrics.visibleTop,
      visibleBottom: metrics.visibleBottom,
      fieldHeight: initialRect.bottom - initialRect.top,
      isAndroid: android,
      isContentEditableProxy: usingCe,
    });

    scrollAncestorsToReveal(target, doc, win, targetSafeTop, targetSafeBottom);

    let rect = initialRect;
    try {
      rect = target.getBoundingClientRect() || initialRect;
    } catch (_) {
      rect = initialRect;
    }
    if (!rect || !Number.isFinite(rect.top) || !Number.isFinite(rect.bottom)) return;

    const nextLift = computeKeyboardLiftPx({
      rectTop: rect.top,
      rectBottom: rect.bottom,
      currentLiftY,
      visibleTop: metrics.visibleTop,
      visibleBottom: metrics.visibleBottom,
      isAndroid: android,
      isContentEditableProxy: usingCe,
    });

    setLiftY(nextLift);
  };

  const scheduleSync = () => {
    if (typeof win.requestAnimationFrame === 'function') {
      if (rafId) return;
      rafId = win.requestAnimationFrame(syncLift);
    } else {
      syncLift();
    }
  };

  const scheduleKeyboardSettle = () => {
    clearSettleTimers();
    for (const ms of [50, 160, 320, 550]) {
      const tid = setTimeout(() => {
        settleTimers = settleTimers.filter((id) => id !== tid);
        if (activeEl || proxyEl) syncLift();
      }, ms);
      settleTimers.push(tid);
    }
  };

  const mountInlineProxy = (source) => {
    if (!source || !source.parentNode) return false;
    if (proxySource === source && proxyEl) return true;
    unmountProxy({ finalize: true });

    const kind = getInputKind(source);
    const isMultiline = kind === 'textarea';
    const val = String(source.value ?? '');
    let start = val.length;
    let end = val.length;
    try {
      if (typeof source.selectionStart === 'number' && Number.isFinite(source.selectionStart)) {
        start = Math.max(0, Math.min(val.length, source.selectionStart));
      }
      if (typeof source.selectionEnd === 'number' && Number.isFinite(source.selectionEnd)) {
        end = Math.max(start, Math.min(val.length, source.selectionEnd));
      }
    } catch (_) {}

    const prx = doc.createElement('div');
    prx.className = source.className || '';
    prx.setAttribute(INLINE_PROXY_ATTR, 'true');
    // contenteditable="plaintext-only" makes Chromium classify this as kContenteditableField
    // so Chrome hides its key / credit card / address autofill accessory bar.
    prx.setAttribute('contenteditable', 'plaintext-only');
    prx.setAttribute('role', 'textbox');
    prx.setAttribute('aria-multiline', isMultiline ? 'true' : 'false');
    prx.setAttribute('data-multiline', isMultiline ? 'true' : 'false');
    prx.setAttribute('data-placeholder', String(source.getAttribute?.('placeholder') || source.placeholder || ''));
    const ariaLbl = String(source.getAttribute?.('aria-label') || '').trim();
    if (ariaLbl) prx.setAttribute('aria-label', ariaLbl);
    prx.setAttribute('inputmode', getTargetInputMode(source, kind));
    const explicitEnterHint = String(source.getAttribute?.('enterkeyhint') || '').trim().toLowerCase();
    prx.setAttribute('enterkeyhint', explicitEnterHint || (isMultiline ? 'enter' : (kind === 'search' ? 'search' : 'done')));
    prx.setAttribute('autocomplete', 'off');
    prx.setAttribute('autocorrect', 'off');
    prx.setAttribute('autocapitalize', 'off');
    prx.setAttribute('spellcheck', 'false');
    prx.setAttribute('writingsuggestions', 'false');
    prx.setAttribute('aria-autocomplete', 'none');
    prx.setAttribute('data-lpignore', 'true');
    prx.setAttribute('data-1p-ignore', 'true');
    prx.setAttribute('data-bwignore', 'true');
    prx.setAttribute('data-form-type', 'other');
    prx.textContent = val;

    applyProxyStylesFromInput(prx, source, win);

    proxySource = source;
    proxyEl = prx;
    proxyInitialValue = val;
    proxySourcePrevDisplay = source.style?.display || '';
    _protectedBlurTargets.add(source);

    if (typeof source.parentNode.insertBefore === 'function') {
      source.parentNode.insertBefore(prx, source.nextSibling || null);
    } else if (typeof source.parentNode.appendChild === 'function') {
      source.parentNode.appendChild(prx);
    }
    if (source.style) {
      source.style.display = 'none';
    }

    const onProxyInput = () => {
      syncProxyToSource();
      scheduleSync();
    };
    const onProxyKeyDown = (e) => {
      if (!e || !proxySource) return;
      if (e.key === 'Escape') {
        e.preventDefault?.();
        const src = proxySource;
        dispatchTargetEvent(src, win, 'keydown', 'KeyboardEvent', {
          key: 'Escape',
          code: 'Escape',
          bubbles: true,
          cancelable: true,
        });
        unmountProxy({ finalize: false, dispatchBlur: true });
        activeEl = null;
        clearSettleTimers();
        setLiftY(0);
        try {
          prx.blur?.();
        } catch (_) {}
        return;
      }
      if (e.key === 'Enter' && !isMultiline) {
        e.preventDefault?.();
        syncProxyToSource({ dispatchInput: true, dispatchChange: true });
        const src = proxySource;
        const allowed = dispatchTargetEvent(src, win, 'keydown', 'KeyboardEvent', {
          key: 'Enter',
          code: 'Enter',
          bubbles: true,
          cancelable: true,
        });
        const noEnterSubmit =
          src.dataset?.noEnterSubmit === 'true' ||
          src.getAttribute?.('data-no-enter-submit') === 'true';
        if (allowed && !noEnterSubmit && src.form && typeof src.form.requestSubmit === 'function') {
          try {
            src.form.requestSubmit();
          } catch (_) {}
        }
        unmountProxy({ finalize: false, dispatchBlur: true });
        activeEl = null;
        clearSettleTimers();
        setLiftY(0);
        try {
          prx.blur?.();
        } catch (_) {}
      }
    };
    const onFormSubmit = () => {
      if (proxyEl === prx && proxySource === source) {
        syncProxyToSource({ dispatchChange: true });
        unmountProxy({ finalize: false });
        activeEl = null;
        clearSettleTimers();
        setLiftY(0);
      }
    };

    prx.addEventListener?.('input', onProxyInput);
    prx.addEventListener?.('keydown', onProxyKeyDown);
    const formEl = source.form;
    formEl?.addEventListener?.('submit', onFormSubmit, { capture: true });

    proxyCleanupFns = [
      () => prx.removeEventListener?.('input', onProxyInput),
      () => prx.removeEventListener?.('keydown', onProxyKeyDown),
      () => formEl?.removeEventListener?.('submit', onFormSubmit, { capture: true }),
    ];

    if (typeof prx.focus === 'function') {
      if (shouldShowTypingPreview(doc, win)) {
        try {
          prx.focus({ preventScroll: true });
        } catch (_) {
          try {
            prx.focus();
          } catch (_) {}
        }
      } else {
        try {
          prx.focus();
        } catch (_) {}
      }
    }
    placeCaretInContentEditable(prx, start, end, doc, win);
    return true;
  };

  const onFocusIn = (e) => {
    const el = resolveElement(e?.target);
    if (!el) return;
    if (proxyEl && el === proxyEl) {
      clearBlurTimer();
      syncLift();
      scheduleKeyboardSettle();
      return;
    }
    if (!isTypingPreviewInput(el)) return;
    clearBlurTimer();
    activeEl = el;
    if (shouldUseInlineContentEditable(el, doc, win)) {
      if (mountInlineProxy(el)) return;
    } else if (proxyEl) {
      unmountProxy({ finalize: true });
    }
    syncLift();
    scheduleKeyboardSettle();
  };

  const onFocusOut = (e) => {
    const el = resolveElement(e?.target);
    // Ignore the synthetic blur fired when handing off focus from real input to inline proxy
    if (proxySource && el === proxySource) return;

    const prevProxy = proxyEl;
    const prevActive = activeEl;
    if (!prevProxy && !prevActive) return;

    const related = resolveElement(e?.relatedTarget);
    if (related && (related === prevProxy || isTypingPreviewInput(related))) return;

    clearBlurTimer();
    blurTimer = setTimeout(() => {
      blurTimer = 0;
      const now = doc.activeElement;
      if (now && (now === proxyEl || isTypingPreviewInput(now))) {
        if (now !== proxyEl) {
          activeEl = now;
        }
        syncLift();
        return;
      }
      if (proxyEl === prevProxy && proxyEl) {
        unmountProxy({ finalize: true });
        activeEl = null;
        clearSettleTimers();
        setLiftY(0);
      } else if (activeEl === prevActive) {
        activeEl = null;
        clearSettleTimers();
        setLiftY(0);
      }
    }, 32);
  };

  const onInputOrCaret = (e) => {
    const target = resolveElement(e?.target);
    if (target === proxyEl) return;
    if (activeEl || proxyEl) scheduleSync();
  };

  const onViewportChange = () => {
    if (activeEl || proxyEl) {
      scheduleSync();
    } else if (currentLiftY > 0) {
      setLiftY(0);
    }
  };

  const ancestorWindows = getSameOriginWindowChain(win);
  doc.addEventListener('focusin', onFocusIn, { capture: true });
  doc.addEventListener('focusout', onFocusOut, { capture: true });
  doc.addEventListener('input', onInputOrCaret, { capture: true });
  for (const w of ancestorWindows) {
    try {
      w.addEventListener?.('resize', onViewportChange);
      w.addEventListener?.('orientationchange', onViewportChange);
      w.visualViewport?.addEventListener?.('resize', onViewportChange);
      w.visualViewport?.addEventListener?.('scroll', onViewportChange);
      w.navigator?.virtualKeyboard?.addEventListener?.('geometrychange', onViewportChange);
    } catch (_) {}
  }

  const cleanup = () => {
    clearSettleTimers();
    clearBlurTimer();
    clearResetClassTimer();
    if (rafId && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    unmountProxy({ finalize: false });
    activeEl = null;
    setLiftY(0, { immediate: true });
    doc.removeEventListener('focusin', onFocusIn, { capture: true });
    doc.removeEventListener('focusout', onFocusOut, { capture: true });
    doc.removeEventListener('input', onInputOrCaret, { capture: true });
    for (const w of ancestorWindows) {
      try {
        w.removeEventListener?.('resize', onViewportChange);
        w.removeEventListener?.('orientationchange', onViewportChange);
        w.visualViewport?.removeEventListener?.('resize', onViewportChange);
        w.visualViewport?.removeEventListener?.('scroll', onViewportChange);
        w.navigator?.virtualKeyboard?.removeEventListener?.('geometrychange', onViewportChange);
      } catch (_) {}
    }
    const styleEl = doc.getElementById?.(KEYBOARD_LIFT_STYLE_ID);
    styleEl?.remove?.();
    if (rootEl && rootEl._m3dKbLiftCleanup === cleanup) {
      delete rootEl._m3dKbLiftCleanup;
    }
  };

  if (rootEl) rootEl._m3dKbLiftCleanup = cleanup;
  return cleanup;
}
