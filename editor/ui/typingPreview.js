import { isMobilePhoneDevice } from '../../src/core/viewportCoords.js';

const KEYBOARD_COMPOSER_STYLE_ID = 'm3d-kb-lift-styles';
const KEYBOARD_LIFT_VAR = '--m3d-kb-lift';
const INLINE_PROXY_ATTR = 'data-m3d-inline-ce';
const COMPOSER_ID = 'm3d-kb-composer';
const BACKDROP_ID = 'm3d-kb-backdrop';
const KEYBOARD_ACTIVE_THRESHOLD_PX = 40;
const KEYBOARD_CLOSED_THRESHOLD_PX = 24;
const KEYBOARD_GAP_MAX_PX = 12;
const KEYBOARD_GAP_MIN_PX = 6;
const ANDROID_ACCESSORY_CLEARANCE_PX = 56;
const CONTENTEDITABLE_CLEARANCE_PX = 14;
const DOCK_GAP_PX = 6;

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
let _lastBackdropDismissAt = 0;

export function isTypingPreviewProtectingBlur(el) {
  return Boolean(el && _protectedBlurTargets.has(el));
}

export function wasTypingPreviewJustDismissed(windowMs = 500) {
  return _lastBackdropDismissAt > 0 && Date.now() - _lastBackdropDismissAt < windowMs;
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

export function computeComposerTopPx({
  visibleTop = 0,
  visibleBottom = 0,
  composerHeight = 62,
  gapPx = DOCK_GAP_PX,
} = {}) {
  const safeTop = Math.round((Number(visibleTop) || 0) + gapPx);
  const desiredTop = Math.round((Number(visibleBottom) || 0) - Math.max(40, Number(composerHeight) || 62) - gapPx);
  return Math.max(safeTop, desiredTop);
}

function injectStyles(doc) {
  if (!doc?.head || doc.getElementById?.(KEYBOARD_COMPOSER_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = KEYBOARD_COMPOSER_STYLE_ID;
  style.textContent = `
    #${BACKDROP_ID} {
      position: fixed;
      inset: 0;
      z-index: 2147482998;
      background: var(--ui-scrim-soft);
      touch-action: manipulation;
    }
    #${BACKDROP_ID}[hidden] {
      display: none !important;
    }
    #${COMPOSER_ID} {
      position: fixed;
      left: 6px;
      right: 6px;
      top: 8px;
      z-index: 2147483000;
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 6px 8px 7px;
      border-radius: calc(var(--radius-md, 12px) + 1px);
      border: 1.5px solid var(--accent-border, rgba(129, 140, 248, 0.56));
      background: var(--ui-panel-bg, var(--panel-solid, rgba(17, 24, 39, 0.96)));
      backdrop-filter: var(--ui-backdrop);
      -webkit-backdrop-filter: var(--ui-backdrop);
      box-shadow: var(--ui-shadow), 0 0 0 1px var(--ui-border);
      color: var(--text, #f8fafc);
      -webkit-backdrop-filter: var(--ui-backdrop);
      font-family: var(--font, inherit);
      box-sizing: border-box;
      pointer-events: auto;
      touch-action: manipulation;
    }
    #${COMPOSER_ID}[hidden] {
      display: none !important;
    }
    #${COMPOSER_ID} .m3d-kbc-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 0 2px;
      min-height: 14px;
    }
    #${COMPOSER_ID} .m3d-kbc-label {
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--accent-ink, var(--accent, #93c5fd));
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #${COMPOSER_ID} .m3d-kbc-count {
      font-family: var(--mono, monospace);
      font-size: 9.5px;
      font-weight: 700;
      color: var(--text-dim, var(--accent-ink, #cbd5e1));
      font-variant-numeric: tabular-nums;
      flex-shrink: 0;
    }
    #${COMPOSER_ID} .m3d-kbc-row {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    #${COMPOSER_ID} .m3d-kbc-field {
      flex: 1 1 auto;
      min-width: 0;
      min-height: 36px;
      max-height: 76px;
      padding: 7px 10px;
      border-radius: var(--radius-sm, 8px);
      border: 1px solid var(--border-strong, var(--border, rgba(148, 163, 184, 0.32)));
      background: var(--bl-input, var(--bg, rgba(2, 6, 23, 0.85)));
      color: var(--text, #f8fafc);
      font-family: var(--font, inherit);
      font-size: 14px;
      font-weight: 600;
      line-height: 1.3;
      box-sizing: border-box;
      outline: none;
      caret-color: var(--accent, #4772b3);
      -webkit-user-select: text;
      user-select: text;
    }
    #${COMPOSER_ID} .m3d-kbc-field:focus {
      border-color: var(--accent, #4772b3);
      box-shadow: 0 0 0 2px var(--accent-soft, rgba(71, 114, 179, 0.28));
    }
    #${COMPOSER_ID} .m3d-kbc-field[${INLINE_PROXY_ATTR}="true"] {
      display: flex;
      align-items: center;
      white-space: pre;
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: none;
      touch-action: pan-x;
    }
    #${COMPOSER_ID} .m3d-kbc-field[${INLINE_PROXY_ATTR}="true"]::-webkit-scrollbar {
      display: none;
    }
    #${COMPOSER_ID} .m3d-kbc-field[${INLINE_PROXY_ATTR}="true"][data-multiline="true"] {
      display: block;
      white-space: pre-wrap;
      overflow-wrap: break-word;
      overflow-y: auto;
      overflow-x: auto;
      touch-action: pan-y pan-x;
    }
    #${COMPOSER_ID} .m3d-kbc-field[${INLINE_PROXY_ATTR}="true"]:empty::before {
      content: attr(data-placeholder);
      color: var(--text-muted, rgba(148, 163, 184, 0.78));
      font-weight: 500;
      pointer-events: none;
    }
    #${COMPOSER_ID} textarea.m3d-kbc-field {
      resize: none;
      overflow-y: auto;
      min-height: 48px;
    }
    #${COMPOSER_ID} .m3d-kbc-btn {
      flex: 0 0 auto;
      height: 36px;
      padding: 0 11px;
      border-radius: var(--radius-sm, 8px);
      border: 1px solid var(--border-strong, var(--border, rgba(255, 255, 255, 0.14)));
      background: var(--ui-btn-bg);
      color: var(--text, #f8fafc);
      font-family: var(--font, inherit);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      white-space: nowrap;
      transition: background-color 140ms ease, border-color 140ms ease, filter 140ms ease, transform 100ms ease;
    }
    #${COMPOSER_ID} .m3d-kbc-btn:active {
      transform: scale(0.97);
    }
    #${COMPOSER_ID} .m3d-kbc-btn.is-clear {
      width: 34px;
      padding: 0;
      font-size: 17px;
      line-height: 1;
      color: var(--text-dim, #cbd5e1);
    }
    #${COMPOSER_ID} .m3d-kbc-btn.is-done {
      border-color: var(--accent-border, var(--accent, #4772b3));
      background: var(--accent, #4772b3);
      color: var(--accent-contrast, #f8fafc);
    }
    #${COMPOSER_ID} .m3d-kbc-btn.is-done:active {
      filter: brightness(0.94);
    }
    html.is-mobile-landscape-90 #${COMPOSER_ID} {
      top: 6px !important;
      left: 6px;
      right: 6px;
    }
  `;
  doc.head.appendChild(style);
}

function dispatchTargetEvent(el, win, eventType, EventCtorName = 'Event', init = {}) {
  if (!el || typeof el.dispatchEvent !== 'function') return true;
  try {
    const Ctor =
      win?.[EventCtorName] ||
      (typeof globalThis[EventCtorName] === 'function' ? globalThis[EventCtorName] : null);
    if (!Ctor) return true;
    const ev = new Ctor(eventType, init);
    return el.dispatchEvent(ev);
  } catch (_) {
    return true;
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

function getFieldLabelText(source, doc) {
  if (!source) return '';
  try {
    const id = String(source.id || '').trim();
    if (id && typeof doc?.querySelector === 'function') {
      const escaped = id.replace(/["\\]/g, '\\$&');
      const lbl = doc.querySelector(`label[for="${escaped}"]`);
      const txt = String(lbl?.textContent || '').trim();
      if (txt) return txt;
    }
  } catch (_) {}
  const aria = String(source.getAttribute?.('aria-label') || '').trim();
  if (aria) return aria;
  const ph = String(source.getAttribute?.('placeholder') || source.placeholder || '').trim();
  if (ph) return ph;
  const isEn = String(doc?.documentElement?.lang || 'es').toLowerCase().startsWith('en');
  return isEn ? 'Type text' : 'Escribir';
}

function readSourceValue(source) {
  if (!source) return '';
  if (isContentEditableNode(source)) {
    return String(source.textContent ?? '');
  }
  return String(source.value ?? '');
}

function writeSourceValue(source, val) {
  if (!source) return false;
  if (isContentEditableNode(source)) {
    const prev = String(source.textContent ?? '');
    if (prev !== val) {
      source.textContent = val;
      return true;
    }
    return false;
  }
  if (source.value !== val) {
    source.value = val;
    return true;
  }
  return false;
}

function readSourceMaxLength(source) {
  if (!source) return 0;
  const raw = Number(source.maxLength ?? source.getAttribute?.('maxlength'));
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

function applyNoAutofillAttrs(el) {
  if (!el?.setAttribute) return;
  el.setAttribute('autocomplete', 'off');
  el.setAttribute('autocorrect', 'off');
  el.setAttribute('autocapitalize', 'off');
  el.setAttribute('spellcheck', 'false');
  el.setAttribute('writingsuggestions', 'false');
  el.setAttribute('aria-autocomplete', 'none');
  el.setAttribute('data-lpignore', 'true');
  el.setAttribute('data-1p-ignore', 'true');
  el.setAttribute('data-bwignore', 'true');
  el.setAttribute('data-form-type', 'other');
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

  let sourceEl = null;
  let editorEl = null;
  let editorIsCe = false;
  let editorIsMultiline = false;
  let initialValue = '';
  let sourceMaxLen = 0;
  let sawKeyboardOpen = false;
  let isOpening = false;
  let editorCleanupFns = [];
  let settleTimers = [];
  let rafId = 0;
  let suppressGhostActive = false;
  let suppressGhostUntil = 0;

  let backdropEl = null;
  let composerEl = null;
  let labelEl = null;
  let countEl = null;
  let rowEl = null;
  let clearBtnEl = null;
  let doneBtnEl = null;

  const isEnLang = () => String(doc?.documentElement?.lang || 'es').toLowerCase().startsWith('en');

  const clearSettleTimers = () => {
    while (settleTimers.length) {
      clearTimeout(settleTimers.pop());
    }
  };

  const clearLiftVar = () => {
    rootEl?.style?.removeProperty?.(KEYBOARD_LIFT_VAR);
    if (doc.body?.style?.transform) {
      doc.body.style.transform = '';
    }
  };

  const readEditorValue = () => {
    if (!editorEl) return '';
    return editorIsCe ? String(editorEl.textContent ?? '') : String(editorEl.value ?? '');
  };

  const updateMetaUI = (val) => {
    if (clearBtnEl) {
      clearBtnEl.hidden = val.length === 0;
    }
    if (countEl) {
      if (sourceMaxLen > 0) {
        countEl.textContent = `${val.length}/${sourceMaxLen}`;
        countEl.hidden = false;
      } else {
        countEl.hidden = true;
      }
    }
  };

  const syncEditorToSource = ({ dispatchInput = true, dispatchChange = false } = {}) => {
    if (!sourceEl || !editorEl) return;
    let val = readEditorValue();
    if (!editorIsMultiline && /[\r\n]/.test(val)) {
      val = val.replace(/[\r\n]+/g, '');
      if (editorIsCe) {
        editorEl.textContent = val;
        placeCaretInContentEditable(editorEl, val.length, val.length, doc, win);
      } else {
        editorEl.value = val;
      }
    }
    if (sourceMaxLen > 0 && val.length > sourceMaxLen) {
      val = val.slice(0, sourceMaxLen);
      if (editorIsCe) {
        editorEl.textContent = val;
        placeCaretInContentEditable(editorEl, val.length, val.length, doc, win);
      } else {
        editorEl.value = val;
      }
    }
    if (editorIsCe && val === '' && typeof editorEl.innerHTML === 'string' && editorEl.innerHTML !== '') {
      editorEl.innerHTML = '';
    }
    const changedFromSource = writeSourceValue(sourceEl, val);
    if (dispatchInput && changedFromSource) {
      dispatchTargetEvent(sourceEl, win, 'input', 'Event', { bubbles: true, cancelable: true });
    }
    if (dispatchChange && val !== initialValue) {
      initialValue = val;
      dispatchTargetEvent(sourceEl, win, 'change', 'Event', { bubbles: true, cancelable: true });
    }
    updateMetaUI(val);
  };

  const positionComposer = () => {
    if (!composerEl || composerEl.hidden) return;
    const metrics = getViewportMetrics(doc, win);
    if (metrics.keyboardInset > KEYBOARD_ACTIVE_THRESHOLD_PX) {
      sawKeyboardOpen = true;
    } else if (sawKeyboardOpen && metrics.keyboardInset <= KEYBOARD_CLOSED_THRESHOLD_PX) {
      // System back button dismissed the soft keyboard — close cleanly without leaving a floating box
      closeComposer({ finalize: true, blurEditor: true });
      return;
    }

    const barH = Number(composerEl.offsetHeight) || (editorIsMultiline ? 84 : 64);
    const topPx = computeComposerTopPx({
      visibleTop: metrics.visibleTop,
      visibleBottom: metrics.visibleBottom,
      composerHeight: barH,
      gapPx: DOCK_GAP_PX,
    });
    if (composerEl.style) {
      composerEl.style.top = `${topPx}px`;
    }
    // Never move/lift the underlying webpage
    clearLiftVar();
  };

  const schedulePosition = () => {
    if (typeof win.requestAnimationFrame === 'function') {
      if (rafId) return;
      rafId = win.requestAnimationFrame(() => {
        rafId = 0;
        positionComposer();
      });
    } else {
      positionComposer();
    }
  };

  const scheduleSettle = () => {
    clearSettleTimers();
    for (const ms of [35, 110, 220, 360, 560]) {
      const tid = setTimeout(() => {
        settleTimers = settleTimers.filter((id) => id !== tid);
        if (composerEl && !composerEl.hidden) positionComposer();
      }, ms);
      settleTimers.push(tid);
    }
  };

  const closeComposer = ({ finalize = true, blurEditor = false, dispatchBlur = finalize } = {}) => {
    clearSettleTimers();
    if (rafId && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId);
      rafId = 0;
    }

    const src = sourceEl;
    const ed = editorEl;

    if (finalize && src && ed) {
      syncEditorToSource({ dispatchInput: true, dispatchChange: true });
    }

    while (editorCleanupFns.length) {
      try {
        editorCleanupFns.pop()();
      } catch (_) {}
    }

    sourceEl = null;
    editorEl = null;
    editorIsCe = false;
    editorIsMultiline = false;
    initialValue = '';
    sourceMaxLen = 0;
    sawKeyboardOpen = false;

    if (composerEl) composerEl.hidden = true;
    if (backdropEl) backdropEl.hidden = true;
    clearLiftVar();

    if (blurEditor && ed) {
      try {
        ed.blur?.();
      } catch (_) {}
    }
    ed?.remove?.();

    if (src) {
      _protectedBlurTargets.delete(src);
      if (dispatchBlur) {
        dispatchTargetEvent(src, win, 'blur', 'FocusEvent', { bubbles: false });
      }
    }
  };

  const ensureComposerShell = () => {
    if (composerEl && backdropEl) return true;
    if (!doc.body?.appendChild || typeof doc.createElement !== 'function') return false;

    const backdrop = doc.createElement('div');
    backdrop.id = BACKDROP_ID;
    backdrop.hidden = true;
    const armGhostClickGuard = () => {
      const now = Date.now();
      suppressGhostActive = true;
      suppressGhostUntil = now + 500;
      _lastBackdropDismissAt = now;
    };
    const onBackdropDismiss = (e) => {
      if (!composerEl || composerEl.hidden) return;
      e?.preventDefault?.();
      e?.stopPropagation?.();
      armGhostClickGuard();
      closeComposer({ finalize: true, blurEditor: true });
    };
    backdrop.addEventListener?.('touchstart', onBackdropDismiss, { passive: false });
    backdrop.addEventListener?.('pointerdown', onBackdropDismiss);
    backdrop.addEventListener?.('mousedown', onBackdropDismiss);

    const bar = doc.createElement('div');
    bar.id = COMPOSER_ID;
    bar.hidden = true;
    bar.setAttribute?.('role', 'dialog');
    bar.setAttribute?.('aria-label', isEnLang() ? 'Text input' : 'Campo de texto');

    const head = doc.createElement('div');
    head.className = 'm3d-kbc-head';
    const label = doc.createElement('span');
    label.className = 'm3d-kbc-label';
    const count = doc.createElement('span');
    count.className = 'm3d-kbc-count';
    count.hidden = true;
    head.appendChild(label);
    head.appendChild(count);

    const row = doc.createElement('div');
    row.className = 'm3d-kbc-row';

    const clearBtn = doc.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'm3d-kbc-btn is-clear';
    clearBtn.textContent = '×';
    clearBtn.setAttribute?.('aria-label', isEnLang() ? 'Clear text' : 'Limpiar texto');

    const doneBtn = doc.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'm3d-kbc-btn is-done';
    doneBtn.textContent = isEnLang() ? 'Done' : 'Listo';

    const keepFocus = (e) => {
      e?.preventDefault?.();
    };
    clearBtn.addEventListener?.('pointerdown', keepFocus);
    clearBtn.addEventListener?.('mousedown', keepFocus);
    doneBtn.addEventListener?.('pointerdown', keepFocus);
    doneBtn.addEventListener?.('mousedown', keepFocus);

    clearBtn.addEventListener?.('click', (e) => {
      e?.preventDefault?.();
      if (!editorEl) return;
      if (editorIsCe) {
        editorEl.textContent = '';
        if (typeof editorEl.innerHTML === 'string') editorEl.innerHTML = '';
        placeCaretInContentEditable(editorEl, 0, 0, doc, win);
      } else {
        editorEl.value = '';
      }
      syncEditorToSource({ dispatchInput: true });
    });

    doneBtn.addEventListener?.('click', (e) => {
      e?.preventDefault?.();
      const src = sourceEl;
      if (src && !editorIsMultiline) {
        syncEditorToSource({ dispatchInput: true, dispatchChange: true });
        dispatchTargetEvent(src, win, 'keydown', 'KeyboardEvent', {
          key: 'Enter',
          code: 'Enter',
          bubbles: true,
          cancelable: true,
        });
        closeComposer({ finalize: false, blurEditor: true, dispatchBlur: true });
      } else {
        closeComposer({ finalize: true, blurEditor: true });
      }
    });

    row.appendChild(clearBtn);
    row.appendChild(doneBtn);

    bar.appendChild(head);
    bar.appendChild(row);

    doc.body.appendChild(backdrop);
    doc.body.appendChild(bar);

    backdropEl = backdrop;
    composerEl = bar;
    labelEl = label;
    countEl = count;
    rowEl = row;
    clearBtnEl = clearBtn;
    doneBtnEl = doneBtn;
    return true;
  };

  const openComposerFor = (source) => {
    if (!source || !ensureComposerShell()) return false;
    if (sourceEl === source && editorEl) {
      if (doc.activeElement !== editorEl && typeof editorEl.focus === 'function') {
        try {
          editorEl.focus({ preventScroll: true });
        } catch (_) {
          try { editorEl.focus(); } catch (_) {}
        }
      }
      positionComposer();
      return true;
    }

    isOpening = true;
    try {
      if (sourceEl || editorEl) {
        closeComposer({ finalize: true, blurEditor: false });
      }

      const kind = getInputKind(source);
      const isMultiline = kind === 'textarea';
      const useCe = shouldUseInlineContentEditable(source, doc, win);
      const val = readSourceValue(source);
      const maxLen = readSourceMaxLength(source);
      const placeholder = String(source.getAttribute?.('placeholder') || source.placeholder || '');
      const inputMode = getTargetInputMode(source, kind);
      const explicitEnterHint = String(source.getAttribute?.('enterkeyhint') || '').trim().toLowerCase();
      const enterHint = explicitEnterHint || (isMultiline ? 'enter' : kind === 'search' ? 'search' : 'done');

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

      let ed;
      if (useCe) {
        ed = doc.createElement('div');
        ed.className = 'm3d-kbc-field';
        ed.setAttribute(INLINE_PROXY_ATTR, 'true');
        ed.setAttribute('contenteditable', 'plaintext-only');
        ed.setAttribute('role', 'textbox');
        ed.setAttribute('aria-multiline', isMultiline ? 'true' : 'false');
        ed.setAttribute('data-multiline', isMultiline ? 'true' : 'false');
        ed.setAttribute('data-placeholder', placeholder);
        ed.textContent = val;
      } else if (isMultiline) {
        ed = doc.createElement('textarea');
        ed.className = 'm3d-kbc-field';
        ed.rows = 2;
        ed.placeholder = placeholder;
        ed.value = val;
        if (maxLen > 0) ed.maxLength = maxLen;
      } else {
        ed = doc.createElement('input');
        ed.className = 'm3d-kbc-field';
        ed.type = kind === 'password' || kind === 'email' || kind === 'tel' || kind === 'number' || kind === 'search' || kind === 'url' ? kind : 'text';
        ed.placeholder = placeholder;
        ed.value = val;
        if (maxLen > 0) ed.maxLength = maxLen;
      }

      ed.setAttribute?.('inputmode', inputMode);
      ed.setAttribute?.('enterkeyhint', enterHint);
      ed.setAttribute?.('aria-label', getFieldLabelText(source, doc));
      applyNoAutofillAttrs(ed);

      if (typeof rowEl.insertBefore === 'function') {
        rowEl.insertBefore(ed, clearBtnEl || null);
      } else {
        rowEl.appendChild(ed);
      }

      sourceEl = source;
      editorEl = ed;
      editorIsCe = useCe;
      editorIsMultiline = isMultiline;
      initialValue = val;
      sourceMaxLen = maxLen;
      sawKeyboardOpen = getViewportMetrics(doc, win).keyboardInset > KEYBOARD_ACTIVE_THRESHOLD_PX;
      _protectedBlurTargets.add(source);

      if (labelEl) labelEl.textContent = getFieldLabelText(source, doc);
      updateMetaUI(val);

      const onEditorInput = () => {
        syncEditorToSource({ dispatchInput: true });
        if (editorIsMultiline) schedulePosition();
      };

      const onEditorKeyDown = (e) => {
        if (!e || !sourceEl) return;
        if (e.key === 'Escape') {
          e.preventDefault?.();
          const src = sourceEl;
          dispatchTargetEvent(src, win, 'keydown', 'KeyboardEvent', {
            key: 'Escape',
            code: 'Escape',
            bubbles: true,
            cancelable: true,
          });
          closeComposer({ finalize: false, blurEditor: true, dispatchBlur: true });
          return;
        }
        if (e.key === 'Enter' && !isMultiline) {
          e.preventDefault?.();
          syncEditorToSource({ dispatchInput: true, dispatchChange: true });
          const src = sourceEl;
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
          closeComposer({ finalize: false, blurEditor: true, dispatchBlur: true });
        }
      };

      const onFormSubmit = () => {
        if (sourceEl === source) {
          syncEditorToSource({ dispatchChange: true });
          closeComposer({ finalize: false, blurEditor: true });
        }
      };

      ed.addEventListener?.('input', onEditorInput);
      ed.addEventListener?.('keydown', onEditorKeyDown);
      const formEl = source.form;
      formEl?.addEventListener?.('submit', onFormSubmit, { capture: true });

      editorCleanupFns = [
        () => ed.removeEventListener?.('input', onEditorInput),
        () => ed.removeEventListener?.('keydown', onEditorKeyDown),
        () => formEl?.removeEventListener?.('submit', onFormSubmit, { capture: true }),
      ];

      backdropEl.hidden = false;
      composerEl.hidden = false;
      clearLiftVar();

      if (typeof ed.focus === 'function') {
        try {
          ed.focus({ preventScroll: true });
        } catch (_) {
          try {
            ed.focus();
          } catch (_) {}
        }
      }

      if (useCe) {
        placeCaretInContentEditable(ed, start, end, doc, win);
      } else if (typeof ed.setSelectionRange === 'function') {
        try {
          ed.setSelectionRange(start, end);
        } catch (_) {}
      }

      positionComposer();
      scheduleSettle();
      return true;
    } finally {
      isOpening = false;
    }
  };

  const onFocusIn = (e) => {
    const el = resolveElement(e?.target);
    if (!el) return;
    if (editorEl && el === editorEl) {
      positionComposer();
      scheduleSettle();
      return;
    }
    if (composerEl && (el === composerEl || composerEl.contains?.(el))) return;
    if (!isTypingPreviewInput(el)) return;

    const metrics = getViewportMetrics(doc, win);
    if (!metrics.isCompactMobile) {
      return;
    }
    openComposerFor(el);
  };

  const onFocusOut = (e) => {
    if (isOpening) return;
    const el = resolveElement(e?.target);
    if (sourceEl && el === sourceEl) return;
    if (!editorEl || el !== editorEl) return;
    const related = resolveElement(e?.relatedTarget);
    if (related && composerEl && (related === composerEl || composerEl.contains?.(related))) return;

    const prevEd = editorEl;
    setTimeout(() => {
      if (isOpening) return;
      if (editorEl !== prevEd) return;
      const now = doc.activeElement;
      if (now && composerEl && (now === editorEl || now === composerEl || composerEl.contains?.(now))) {
        return;
      }
      closeComposer({ finalize: true, blurEditor: false });
    }, 60);
  };

  const onViewportChange = () => {
    if (editorEl && composerEl && !composerEl.hidden) {
      schedulePosition();
    } else {
      clearLiftVar();
    }
  };

  const onGhostPointerSuppress = (e) => {
    if (!suppressGhostActive) return;
    const now = Date.now();
    if (now >= suppressGhostUntil) {
      suppressGhostActive = false;
      return;
    }
    if ((e?.type === 'pointerdown' || e?.type === 'touchstart') && now - _lastBackdropDismissAt > 120) {
      suppressGhostActive = false;
      return;
    }
    e?.preventDefault?.();
    e?.stopPropagation?.();
    e?.stopImmediatePropagation?.();
    if (e?.type === 'click') {
      suppressGhostActive = false;
    }
  };

  const ancestorWindows = getSameOriginWindowChain(win);
  doc.addEventListener('focusin', onFocusIn, { capture: true });
  doc.addEventListener('focusout', onFocusOut, { capture: true });
  doc.addEventListener('touchstart', onGhostPointerSuppress, { capture: true, passive: false });
  doc.addEventListener('pointerdown', onGhostPointerSuppress, { capture: true });
  doc.addEventListener('touchend', onGhostPointerSuppress, { capture: true, passive: false });
  doc.addEventListener('pointerup', onGhostPointerSuppress, { capture: true });
  doc.addEventListener('mouseup', onGhostPointerSuppress, { capture: true });
  doc.addEventListener('mousedown', onGhostPointerSuppress, { capture: true });
  doc.addEventListener('click', onGhostPointerSuppress, { capture: true });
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
    closeComposer({ finalize: false, blurEditor: false });
    suppressGhostActive = false;
    suppressGhostUntil = 0;
    backdropEl?.remove?.();
    composerEl?.remove?.();
    backdropEl = null;
    composerEl = null;
    labelEl = null;
    countEl = null;
    rowEl = null;
    clearBtnEl = null;
    doneBtnEl = null;
    doc.removeEventListener('focusin', onFocusIn, { capture: true });
    doc.removeEventListener('focusout', onFocusOut, { capture: true });
    doc.removeEventListener('touchstart', onGhostPointerSuppress, { capture: true });
    doc.removeEventListener('pointerdown', onGhostPointerSuppress, { capture: true });
    doc.removeEventListener('touchend', onGhostPointerSuppress, { capture: true });
    doc.removeEventListener('pointerup', onGhostPointerSuppress, { capture: true });
    doc.removeEventListener('mouseup', onGhostPointerSuppress, { capture: true });
    doc.removeEventListener('mousedown', onGhostPointerSuppress, { capture: true });
    doc.removeEventListener('click', onGhostPointerSuppress, { capture: true });
    for (const w of ancestorWindows) {
      try {
        w.removeEventListener?.('resize', onViewportChange);
        w.removeEventListener?.('orientationchange', onViewportChange);
        w.visualViewport?.removeEventListener?.('resize', onViewportChange);
        w.visualViewport?.removeEventListener?.('scroll', onViewportChange);
        w.navigator?.virtualKeyboard?.removeEventListener?.('geometrychange', onViewportChange);
      } catch (_) {}
    }
    const styleEl = doc.getElementById?.(KEYBOARD_COMPOSER_STYLE_ID);
    styleEl?.remove?.();
    if (rootEl && rootEl._m3dKbLiftCleanup === cleanup) {
      delete rootEl._m3dKbLiftCleanup;
    }
  };

  if (rootEl) rootEl._m3dKbLiftCleanup = cleanup;
  return cleanup;
}
