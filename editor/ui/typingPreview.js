import { isMobilePhoneDevice } from '../../src/core/viewportCoords.js';

const TYPING_PREVIEW_ID = 'm3d-typing-preview';
const TYPING_PREVIEW_STYLE_ID = 'm3d-typing-preview-styles';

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

const TYPE_BADGES_ES = {
  text: 'TEXTO',
  search: 'BUSCAR',
  number: 'NÚM',
  email: 'EMAIL',
  url: 'URL',
  tel: 'TEL',
  password: 'CLAVE',
  textarea: 'TEXTO',
  editable: 'TEXTO',
};

const TYPE_BADGES_EN = {
  text: 'TEXT',
  search: 'SEARCH',
  number: 'NUM',
  email: 'EMAIL',
  url: 'URL',
  tel: 'TEL',
  password: 'PASS',
  textarea: 'TEXT',
  editable: 'TEXT',
};

function readLang(doc) {
  try {
    const lang = String(doc?.documentElement?.getAttribute?.('lang') || '').toLowerCase();
    return lang.startsWith('en') ? 'en' : 'es';
  } catch (_) {
    return 'es';
  }
}

function resolveElement(target) {
  if (!target) return null;
  if (target.nodeType === 3) return target.parentElement || null;
  return target;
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
  if (
    node.isContentEditable === true ||
    node.getAttribute?.('contenteditable') === 'true' ||
    node.getAttribute?.('contenteditable') === ''
  ) {
    return true;
  }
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
  const type = String(el.type || el.getAttribute?.('type') || 'text').toLowerCase();
  return TYPE_BADGES_ES[type] ? type : 'text';
}

function getFieldLabel(el, doc, isEn) {
  const aria = String(el.getAttribute?.('aria-label') || '').trim();
  if (aria) return aria;

  const id = String(el.id || '').trim();
  if (id && typeof doc?.querySelector === 'function') {
    try {
      const escaped = id.replace(/["\\]/g, '\\$&');
      const lbl = doc.querySelector(`label[for="${escaped}"]`);
      const txt = String(lbl?.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) return txt;
    } catch (_) {}
  }

  if (typeof el.closest === 'function') {
    const wrapLabel = el.closest('label');
    if (wrapLabel) {
      const txt = String(wrapLabel.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) return txt;
    }
  }

  const placeholder = String(el.getAttribute?.('placeholder') || '').trim();
  if (placeholder) return placeholder;

  const title = String(el.getAttribute?.('title') || '').trim();
  if (title) return title;

  const name = String(el.getAttribute?.('name') || '').trim();
  if (name) return name;

  return isEn ? 'Field' : 'Campo';
}

function getViewportMetrics(doc, win) {
  const vv = win?.visualViewport || null;
  const root = doc?.documentElement || null;
  const cl = root?.classList || null;
  const isRotated90 = Boolean(cl?.contains?.('is-mobile-landscape-90'));
  const hasHorizontalClass = Boolean(cl?.contains?.('is-studio-horizontal'));

  const innerW = Number(win?.innerWidth || root?.clientWidth || 0);
  const innerH = Number(win?.innerHeight || root?.clientHeight || 0);
  const vvW = Number(vv?.width || innerW);
  const vvH = Number(vv?.height || innerH);
  const vvTop = Number(vv?.offsetTop || 0);
  const vvLeft = Number(vv?.offsetLeft || 0);
  const screenW = Number(win?.screen?.width || 0);
  const screenH = Number(win?.screen?.height || 0);
  const keyboardInset = Math.max(0, innerH - vvH);

  let isHorizontal = isRotated90 || hasHorizontalClass;
  if (!isHorizontal) {
    if (innerW > 0 && innerH > 0 && innerW > innerH) {
      isHorizontal = true;
    } else if (vvW > 0 && vvH > 0 && vvW > vvH) {
      isHorizontal = true;
    } else if (keyboardInset > 80 && screenW > 0 && screenH > 0) {
      const angle = Number(win?.screen?.orientation?.angle ?? win?.orientation ?? 0);
      if (Math.abs(angle) === 90 || Math.abs(angle) === 270) {
        isHorizontal = true;
      }
    }
  }

  let hasCoarsePointer = false;
  try {
    hasCoarsePointer = Boolean(win?.matchMedia?.('(pointer: coarse)')?.matches);
  } catch (_) {}

  const isPhone = (() => {
    try {
      return isMobilePhoneDevice(win, doc);
    } catch (_) {
      return false;
    }
  })();

  return {
    isRotated90,
    isHorizontal,
    innerW,
    innerH,
    vvW,
    vvH,
    vvTop,
    vvLeft,
    keyboardInset,
    isCompactLandscape:
      isRotated90 ||
      isPhone ||
      hasCoarsePointer ||
      (vvH > 0 && vvH <= 560) ||
      keyboardInset > 60,
  };
}

export function shouldShowTypingPreview(doc, win) {
  const m = getViewportMetrics(doc, win);
  return Boolean(m.isHorizontal && m.isCompactLandscape);
}

function getFieldValueAndCaret(el) {
  const tag = String(el?.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    const raw = String(el.value ?? '');
    const kind = getInputKind(el);
    const display = kind === 'password' ? '•'.repeat(raw.length) : raw;
    let caret = display.length;
    try {
      if (typeof el.selectionStart === 'number' && Number.isFinite(el.selectionStart)) {
        caret = Math.max(0, Math.min(display.length, el.selectionStart));
      }
    } catch (_) {
      // Some input types (e.g. number, email) throw when reading selectionStart
      caret = display.length;
    }
    return { value: display, caret, isEmpty: raw.length === 0, placeholder: String(el.placeholder || '') };
  }

  const raw = String(el?.textContent ?? '');
  let caret = raw.length;
  try {
    const sel = el?.ownerDocument?.defaultView?.getSelection?.();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0).cloneRange();
      range.selectNodeContents(el);
      range.setEnd(sel.anchorNode, sel.anchorOffset);
      caret = Math.max(0, Math.min(raw.length, range.toString().length));
    }
  } catch (_) {}
  return {
    value: raw,
    caret,
    isEmpty: raw.length === 0,
    placeholder: String(el?.getAttribute?.('placeholder') || el?.getAttribute?.('data-placeholder') || ''),
  };
}

function injectStyles(doc) {
  if (!doc?.head || doc.getElementById?.(TYPING_PREVIEW_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = TYPING_PREVIEW_STYLE_ID;
  style.textContent = `
    .m3d-typing-preview {
      position: fixed;
      top: calc(var(--m3d-tp-top, 0px) + var(--safe-top, 0px) + 6px);
      left: calc(var(--m3d-tp-left, 0px) + var(--m3d-tp-w, 100vw) * 0.5);
      transform: translateX(-50%);
      width: min(620px, calc(var(--m3d-tp-w, 100vw) - 20px - var(--safe-left, 0px) - var(--safe-right, 0px)));
      max-width: calc(100vw - 16px);
      z-index: 9500;
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 6px 8px 7px;
      border-radius: 12px;
      background: var(--panel-solid, #171a21);
      border: 1px solid var(--accent-border, var(--border-strong, rgba(255, 255, 255, 0.2)));
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
      color: var(--text, #eef0f4);
      font-family: var(--font, -apple-system, BlinkMacSystemFont, sans-serif);
      pointer-events: auto;
      box-sizing: border-box;
    }
    .m3d-typing-preview[hidden] {
      display: none !important;
    }
    html.is-mobile-landscape-90 .m3d-typing-preview {
      top: calc(var(--safe-top, 0px) + 6px);
      left: 50%;
      width: min(620px, calc(var(--app-vw, 100vw) - 20px - var(--safe-left, 0px) - var(--safe-right, 0px)));
      max-width: calc(var(--app-vw, 100vw) - 16px);
    }
    .m3d-typing-preview-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 22px;
    }
    .m3d-typing-preview-meta {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: 1;
      min-width: 0;
    }
    .m3d-typing-preview-badge {
      flex: 0 0 auto;
      padding: 1px 5px;
      border-radius: 4px;
      background: var(--accent-soft, rgba(245, 158, 11, 0.18));
      color: var(--accent-ink, var(--accent, #f59e0b));
      font-family: var(--mono, ui-monospace, SFMono-Regular, monospace);
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.05em;
      line-height: 1.5;
    }
    .m3d-typing-preview-label {
      font-size: 11px;
      font-weight: 600;
      color: var(--text-dim, #9aa3b2);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .m3d-typing-preview-done {
      flex: 0 0 auto;
      height: 22px;
      padding: 0 9px;
      border-radius: 6px;
      border: 1px solid var(--accent, #f59e0b);
      background: var(--accent, #f59e0b);
      color: var(--accent-contrast, #111215);
      font-family: inherit;
      font-size: 10.5px;
      font-weight: 700;
      line-height: 1;
      cursor: pointer;
    }
    .m3d-typing-preview-done:active {
      transform: scale(0.96);
    }
    .m3d-typing-preview-box {
      position: relative;
      min-height: 28px;
      max-height: 68px;
      padding: 5px 8px;
      border-radius: 8px;
      border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
      background: rgba(0, 0, 0, 0.34);
      font-size: 13.5px;
      line-height: 1.35;
      color: var(--text, #eef0f4);
      overflow: auto;
      white-space: nowrap;
      box-sizing: border-box;
    }
    .m3d-typing-preview-box.is-multiline {
      white-space: pre-wrap;
      word-break: break-word;
    }
    .m3d-typing-preview-box.is-mono {
      font-family: var(--mono, ui-monospace, SFMono-Regular, monospace);
      font-size: 14.5px;
    }
    .m3d-typing-preview-placeholder {
      color: var(--text-dim, #8a93a2);
      opacity: 0.72;
    }
    .m3d-typing-preview-caret {
      display: inline-block;
      width: 2px;
      height: 1.15em;
      margin: 0 0.5px;
      vertical-align: text-bottom;
      border-radius: 1px;
      background: var(--accent, #f59e0b);
      animation: m3d-tp-blink 1s steps(1, end) infinite;
    }
    @keyframes m3d-tp-blink {
      0%, 50% { opacity: 1; }
      51%, 100% { opacity: 0.18; }
    }
    @media (prefers-reduced-motion: reduce) {
      .m3d-typing-preview-caret {
        animation: none;
      }
    }
  `;
  doc.head.appendChild(style);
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

  const existing = doc.getElementById?.(TYPING_PREVIEW_ID);
  if (existing && typeof existing._m3dCleanup === 'function') {
    return existing._m3dCleanup;
  }

  injectStyles(doc);

  const root = doc.createElement('div');
  root.id = TYPING_PREVIEW_ID;
  root.className = 'm3d-typing-preview';
  root.hidden = true;
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'off');

  const head = doc.createElement('div');
  head.className = 'm3d-typing-preview-head';

  const meta = doc.createElement('div');
  meta.className = 'm3d-typing-preview-meta';

  const badge = doc.createElement('span');
  badge.className = 'm3d-typing-preview-badge';

  const label = doc.createElement('span');
  label.className = 'm3d-typing-preview-label';

  const doneBtn = doc.createElement('button');
  doneBtn.type = 'button';
  doneBtn.className = 'm3d-typing-preview-done';

  const box = doc.createElement('div');
  box.className = 'm3d-typing-preview-box';

  meta.appendChild(badge);
  meta.appendChild(label);
  head.appendChild(meta);
  head.appendChild(doneBtn);
  root.appendChild(head);
  root.appendChild(box);
  doc.body.appendChild(root);

  let activeEl = null;
  let rafId = 0;

  const hide = () => {
    root.hidden = true;
  };

  const syncPosition = (metrics) => {
    if (!root.style || typeof root.style.setProperty !== 'function') return;
    if (metrics.isRotated90) {
      root.style.removeProperty('--m3d-tp-top');
      root.style.removeProperty('--m3d-tp-left');
      root.style.removeProperty('--m3d-tp-w');
      return;
    }
    const w = Math.max(240, Math.round(metrics.vvW || metrics.innerW || 640));
    root.style.setProperty('--m3d-tp-top', `${Math.max(0, Math.round(metrics.vvTop))}px`);
    root.style.setProperty('--m3d-tp-left', `${Math.max(0, Math.round(metrics.vvLeft))}px`);
    root.style.setProperty('--m3d-tp-w', `${w}px`);
  };

  const render = () => {
    rafId = 0;
    if (!activeEl || !isTypingPreviewInput(activeEl) || !shouldShowTypingPreview(doc, win)) {
      hide();
      return;
    }
    const metrics = getViewportMetrics(doc, win);
    syncPosition(metrics);

    const isEn = readLang(doc) === 'en';
    const kind = getInputKind(activeEl);
    const badges = isEn ? TYPE_BADGES_EN : TYPE_BADGES_ES;
    badge.textContent = badges[kind] || badges.text;
    label.textContent = getFieldLabel(activeEl, doc, isEn);
    doneBtn.textContent = isEn ? 'Done' : 'Listo';

    const { value, caret, isEmpty, placeholder } = getFieldValueAndCaret(activeEl);
    const isMultiline = kind === 'textarea' || kind === 'editable';
    const isMono = kind === 'number';
    box.classList.toggle('is-multiline', isMultiline);
    box.classList.toggle('is-mono', isMono);

    while (box.firstChild) box.removeChild(box.firstChild);

    const beforeText = value.slice(0, caret);
    const afterText = value.slice(caret);
    if (beforeText) {
      box.appendChild(doc.createTextNode(beforeText));
    }
    const caretEl = doc.createElement('span');
    caretEl.className = 'm3d-typing-preview-caret';
    caretEl.setAttribute('aria-hidden', 'true');
    box.appendChild(caretEl);
    if (afterText) {
      box.appendChild(doc.createTextNode(afterText));
    } else if (isEmpty && placeholder) {
      const ph = doc.createElement('span');
      ph.className = 'm3d-typing-preview-placeholder';
      ph.textContent = placeholder;
      box.appendChild(ph);
    }

    root.hidden = false;
    try {
      const boxW = box.clientWidth || 0;
      const boxH = box.clientHeight || 0;
      if (boxW > 0 && box.scrollWidth > boxW && typeof caretEl.offsetLeft === 'number') {
        const x = caretEl.offsetLeft;
        const pad = 20;
        if (x < box.scrollLeft + pad) {
          box.scrollLeft = Math.max(0, x - pad);
        } else if (x > box.scrollLeft + boxW - pad) {
          box.scrollLeft = x - boxW + pad;
        }
      }
      if (boxH > 0 && box.scrollHeight > boxH && typeof caretEl.offsetTop === 'number') {
        const y = caretEl.offsetTop;
        const lh = caretEl.offsetHeight || 18;
        if (y < box.scrollTop) {
          box.scrollTop = Math.max(0, y);
        } else if (y + lh > box.scrollTop + boxH) {
          box.scrollTop = y + lh - boxH + 4;
        }
      }
    } catch (_) {}
  };

  const scheduleRender = () => {
    if (typeof win.requestAnimationFrame === 'function') {
      if (rafId) return;
      rafId = win.requestAnimationFrame(render);
    } else {
      render();
    }
  };

  const onFocusIn = (e) => {
    const el = resolveElement(e?.target);
    if (el && (el === root || (typeof root.contains === 'function' && root.contains(el)))) {
      return;
    }
    if (isTypingPreviewInput(el)) {
      activeEl = el;
      scheduleRender();
    }
  };

  const onFocusOut = () => {
    const prev = activeEl;
    setTimeout(() => {
      const now = doc.activeElement;
      if (now && isTypingPreviewInput(now)) {
        activeEl = now;
        scheduleRender();
        return;
      }
      if (activeEl === prev) {
        activeEl = null;
        hide();
      }
    }, 16);
  };

  const onInputOrCaret = () => {
    if (activeEl) scheduleRender();
  };

  const onDonePointerDown = (e) => {
    e?.preventDefault?.();
  };

  const onDoneClick = (e) => {
    e?.preventDefault?.();
    const el = activeEl;
    activeEl = null;
    hide();
    if (el && typeof el.blur === 'function') {
      try {
        el.blur();
      } catch (_) {}
    }
  };

  const vv = win.visualViewport || null;
  doc.addEventListener('focusin', onFocusIn, { capture: true });
  doc.addEventListener('focusout', onFocusOut, { capture: true });
  doc.addEventListener('input', onInputOrCaret, { capture: true });
  doc.addEventListener('change', onInputOrCaret, { capture: true });
  doc.addEventListener('keyup', onInputOrCaret, { capture: true });
  doc.addEventListener('mouseup', onInputOrCaret, { capture: true });
  doc.addEventListener('touchend', onInputOrCaret, { capture: true });
  doc.addEventListener('selectionchange', onInputOrCaret);
  win.addEventListener?.('resize', onInputOrCaret);
  win.addEventListener?.('orientationchange', onInputOrCaret);
  vv?.addEventListener?.('resize', onInputOrCaret);
  vv?.addEventListener?.('scroll', onInputOrCaret);
  doneBtn.addEventListener('pointerdown', onDonePointerDown);
  doneBtn.addEventListener('click', onDoneClick);

  const cleanup = () => {
    if (rafId && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    doc.removeEventListener('focusin', onFocusIn, { capture: true });
    doc.removeEventListener('focusout', onFocusOut, { capture: true });
    doc.removeEventListener('input', onInputOrCaret, { capture: true });
    doc.removeEventListener('change', onInputOrCaret, { capture: true });
    doc.removeEventListener('keyup', onInputOrCaret, { capture: true });
    doc.removeEventListener('mouseup', onInputOrCaret, { capture: true });
    doc.removeEventListener('touchend', onInputOrCaret, { capture: true });
    doc.removeEventListener('selectionchange', onInputOrCaret);
    win.removeEventListener?.('resize', onInputOrCaret);
    win.removeEventListener?.('orientationchange', onInputOrCaret);
    vv?.removeEventListener?.('resize', onInputOrCaret);
    vv?.removeEventListener?.('scroll', onInputOrCaret);
    doneBtn.removeEventListener('pointerdown', onDonePointerDown);
    doneBtn.removeEventListener('click', onDoneClick);
    root.remove?.();
  };

  root._m3dCleanup = cleanup;
  return cleanup;
}
