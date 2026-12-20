import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHex6,
  rectToLogicalRect,
  computePopoverPosition,
} from '../editor/ui/webControls.js';
import { getLogicalSafeAreaInsets } from '../made3d.module.js';
import { readFileSync } from 'node:fs';

test('rectToLogicalRect y computePopoverPosition adaptan rectángulos y popovers a 90°', () => {
  const phys = { left: 100, right: 132, top: 40, bottom: 200, width: 32, height: 160 };
  const logical = rectToLogicalRect(phys, { isRot90: true, innerWidth: 360 });
  assert.equal(logical.left, 40);
  assert.equal(logical.right, 200);
  assert.equal(logical.top, 228);
  assert.equal(logical.bottom, 260);
  assert.equal(logical.width, 160);
  assert.equal(logical.height, 32);

  const pos = computePopoverPosition({
    anchorLogicalRect: logical,
    panelW: 220,
    panelH: 200,
    viewportW: 780,
    viewportH: 360,
    margin: 8,
  });
  assert.ok(pos.left >= 8 && pos.left + pos.width <= 772);
  assert.ok(pos.top >= 8 && pos.top + 92 <= 352);
});

test('computePopoverPosition y getLogicalSafeAreaInsets respetan márgenes seguros en esquinas curvas', () => {
  assert.deepEqual(getLogicalSafeAreaInsets(null, null), {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    barTop: 0,
    topbarH: 42,
  });

  const mockDoc = {
    documentElement: {},
    body: null,
  };
  const mockWin = {
    getComputedStyle: () => ({
      getPropertyValue: (name) => ({
        '--safe-top': '10px',
        '--safe-right': '18px',
        '--safe-bottom': '16px',
        '--safe-left': '18px',
        '--safe-bar-top': '4px',
        '--topbar-h': '36px',
      }[name] || ''),
    }),
  };
  const safe = getLogicalSafeAreaInsets(mockDoc, mockWin);
  assert.deepEqual(safe, {
    top: 10,
    right: 18,
    bottom: 16,
    left: 18,
    barTop: 4,
    topbarH: 36,
  });

  const edgePos = computePopoverPosition({
    anchorLogicalRect: { left: 2, right: 34, top: 4, bottom: 28, width: 32, height: 24 },
    panelW: 200,
    panelH: 180,
    viewportW: 780,
    viewportH: 360,
    margin: 8,
    insets: safe,
  });
  assert.ok(edgePos.left >= 26);
  assert.ok(edgePos.top >= 18);
  assert.ok(edgePos.left + edgePos.width <= 780 - 26);
  assert.ok(edgePos.maxHeight <= 360 - 18 - 24);
});

test('normalizeHex6 normaliza formatos cortos y rgb()', () => {
  assert.equal(normalizeHex6('#F0A'), '#ff00aa');
  assert.equal(normalizeHex6('rgb(16, 32, 255)'), '#1020ff');
  assert.equal(normalizeHex6('#4F86F7'), '#4f86f7');
});

test('ajustes ya no incluye el teclado virtual personalizado y usa teclado nativo', () => {
  const settingsHtml = readFileSync(new URL('../settings.html', import.meta.url), 'utf8');
  assert.equal(settingsHtml.includes('id="btn-pref-sub-teclado"'), false);
  assert.equal(settingsHtml.includes('id="pref-pane-teclado"'), false);
  assert.equal(settingsHtml.includes('id="mobile-rotate-modal"'), false);
});

function createTypingPreviewDomHarness({ innerW = 844, innerH = 390, vvH = 190, vvTop = 0 } = {}) {
  const docListeners = new Map();
  const winListeners = new Map();
  const vvListeners = new Map();

  function makeClassList(initial = []) {
    const set = new Set(initial);
    return {
      add: (...cls) => cls.forEach((c) => set.add(c)),
      remove: (...cls) => cls.forEach((c) => set.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (set.has(c)) { set.delete(c); return false; }
          set.add(c); return true;
        }
        if (force) set.add(c); else set.delete(c);
        return Boolean(force);
      },
      contains: (c) => set.has(c),
    };
  }

  function makeStyle() {
    const props = {};
    return {
      setProperty: (k, v) => { props[k] = v; },
      removeProperty: (k) => { delete props[k]; },
      getPropertyValue: (k) => props[k] || '',
      _props: props,
    };
  }

  function makeEl(tagName) {
    const listeners = new Map();
    const attrs = new Map();
    const el = {
      nodeType: 1,
      tagName: tagName.toUpperCase(),
      id: '',
      className: '',
      classList: makeClassList(),
      style: makeStyle(),
      children: [],
      parentElement: null,
      hidden: false,
      disabled: false,
      readOnly: false,
      type: tagName === 'input' ? 'text' : '',
      value: '',
      textContent: '',
      placeholder: '',
      selectionStart: 0,
      selectionEnd: 0,
      scrollHeight: 60,
      attributes: attrs,
      get parentNode() { return el.parentElement; },
      get nextSibling() {
        if (!el.parentElement) return null;
        const idx = el.parentElement.children.indexOf(el);
        return idx >= 0 ? (el.parentElement.children[idx + 1] || null) : null;
      },
      get firstChild() { return this.children[0] || null; },
      appendChild(child) {
        if (child.parentElement) child.parentElement.removeChild(child);
        child.parentElement = el;
        this.children.push(child);
        return child;
      },
      insertBefore(child, refNode) {
        if (child.parentElement) child.parentElement.removeChild(child);
        child.parentElement = el;
        if (!refNode) {
          this.children.push(child);
          return child;
        }
        const idx = this.children.indexOf(refNode);
        if (idx >= 0) this.children.splice(idx, 0, child);
        else this.children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) {
          this.children.splice(idx, 1);
          child.parentElement = null;
        }
        return child;
      },
      remove() {
        if (el.parentElement) el.parentElement.removeChild(el);
      },
      contains(other) {
        if (other === el) return true;
        return el.children.some((c) => c === other || (typeof c.contains === 'function' && c.contains(other)));
      },
      closest() { return null; },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') el.id = String(v);
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      setSelectionRange(s, e) {
        el.selectionStart = s;
        el.selectionEnd = e;
      },
      focus() {
        const prev = doc.activeElement;
        if (prev && prev !== el) {
          doc.activeElement = el;
          prev.dispatchEvent({ type: 'blur', target: prev, relatedTarget: el });
          doc.dispatchEvent({ type: 'focusout', target: prev, relatedTarget: el });
        } else {
          doc.activeElement = el;
        }
        doc.dispatchEvent({ type: 'focusin', target: el, relatedTarget: prev });
      },
      blur() {
        if (doc.activeElement === el) {
          doc.activeElement = doc.body;
          el.dispatchEvent({ type: 'blur', target: el, relatedTarget: null });
          doc.dispatchEvent({ type: 'focusout', target: el, relatedTarget: null });
        }
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const arr = listeners.get(type);
        if (!arr) return;
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      },
      dispatchEvent(ev) {
        const event = ev || { type: '' };
        if (!event.target) event.target = el;
        let cancelled = false;
        event.preventDefault = () => { cancelled = true; };
        const arr = [...(listeners.get(event.type) || [])];
        for (const fn of arr) fn(event);
        if (event.bubbles && el.parentElement) {
          el.parentElement.dispatchEvent(event);
        }
        return !cancelled;
      },
    };
    return el;
  }

  const head = makeEl('head');
  const body = makeEl('body');
  const documentElement = makeEl('html');
  documentElement.setAttribute('lang', 'es');
  documentElement.classList.add('is-studio-horizontal', 'is-mobile-phone');
  documentElement.clientWidth = innerW;
  documentElement.clientHeight = innerH;
  documentElement.appendChild(head);
  documentElement.appendChild(body);

  const findById = (node, id) => {
    if (node.id === id) return node;
    for (const c of node.children || []) {
      const hit = findById(c, id);
      if (hit) return hit;
    }
    return null;
  };

  const doc = {
    documentElement,
    head,
    body,
    activeElement: body,
    createElement: (tag) => {
      const el = makeEl(tag);
      // Allow inline contenteditable proxy to mirror its source's layout rect in mock DOM
      el.getBoundingClientRect = () => {
        if (el.getAttribute('data-m3d-inline-ce') === 'true' && el.parentElement) {
          const idx = el.parentElement.children.indexOf(el);
          const prev = idx > 0 ? el.parentElement.children[idx - 1] : null;
          if (prev && typeof prev.getBoundingClientRect === 'function') {
            return prev.getBoundingClientRect();
          }
        }
        return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 };
      };
      return el;
    },
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text), parentElement: null }),
    getElementById: (id) => findById(documentElement, id),
    querySelector: () => null,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = docListeners.get(type);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    dispatchEvent(ev) {
      const arr = [...(docListeners.get(ev.type) || [])];
      for (const fn of arr) fn(ev);
    },
  };

  const vv = {
    width: innerW,
    height: vvH,
    offsetTop: vvTop,
    offsetLeft: 0,
    addEventListener: (t, fn) => {
      if (!vvListeners.has(t)) vvListeners.set(t, []);
      vvListeners.get(t).push(fn);
    },
    removeEventListener: (t, fn) => {
      const arr = vvListeners.get(t);
      if (arr) {
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      }
    },
  };

  const win = {
    innerWidth: innerW,
    innerHeight: innerH,
    visualViewport: vv,
    navigator: { maxTouchPoints: 5, userAgent: 'Mozilla/5.0 (Linux; Android 14)' },
    screen: { width: innerW, height: innerH, orientation: { angle: 90 } },
    matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }),
    Event: class MockEvent {
      constructor(type, opts = {}) {
        this.type = type;
        this.bubbles = Boolean(opts.bubbles);
        this.cancelable = Boolean(opts.cancelable);
      }
    },
    KeyboardEvent: class MockKeyboardEvent {
      constructor(type, opts = {}) {
        this.type = type;
        this.key = opts.key || '';
        this.code = opts.code || '';
        this.bubbles = Boolean(opts.bubbles);
        this.cancelable = Boolean(opts.cancelable);
      }
    },
    FocusEvent: class MockFocusEvent {
      constructor(type, opts = {}) {
        this.type = type;
        this.bubbles = Boolean(opts.bubbles);
      }
    },
    addEventListener: (t, fn) => {
      if (!winListeners.has(t)) winListeners.set(t, []);
      winListeners.get(t).push(fn);
    },
    removeEventListener: (t, fn) => {
      const arr = winListeners.get(t);
      if (arr) {
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      }
    },
  };

  return { doc, win, makeEl };
}

test('typingPreview elimina la barra flotante, usa proxy contenteditable="plaintext-only" en Android horizontal y desplaza el campo encima del teclado', async () => {
  const {
    initTypingPreview,
    isTypingPreviewProtectingBlur,
    shouldUseInlineContentEditable,
    computeKeyboardLiftPx,
  } = await import('../editor/ui/typingPreview.js');
  const { doc, win, makeEl } = createTypingPreviewDomHarness({
    innerW: 844,
    innerH: 390,
    vvH: 190,
    vvTop: 0,
  });

  // Scroll helper mock support
  win.getComputedStyle = (el) => ({
    overflowY: el._overflowY || 'visible',
    overflow: el._overflowY || 'visible',
    width: '280px',
    height: '36px',
  });

  const cleanup = initTypingPreview(doc, win);
  try {
    assert.equal(doc.getElementById('m3d-typing-preview'), null);
    assert.ok(doc.getElementById('m3d-kb-lift-styles'));

    // 1. Direct math: non-Android, Android contenteditable proxy (14px), and Android native fallback (56px)
    assert.equal(
      computeKeyboardLiftPx({ rectTop: 260, rectBottom: 300, currentLiftY: 0, visibleTop: 0, visibleBottom: 190 }),
      137
    );
    assert.equal(
      computeKeyboardLiftPx({
        rectTop: 260,
        rectBottom: 300,
        currentLiftY: 0,
        visibleTop: 0,
        visibleBottom: 190,
        isAndroid: true,
        isContentEditableProxy: true,
      }),
      124 // 300 - (190 - 14)
    );
    // Fallback clearance for native Android inputs (e.g. password/email/tel)
    assert.equal(
      computeKeyboardLiftPx({
        rectTop: 70,
        rectBottom: 106,
        currentLiftY: 0,
        visibleTop: 0,
        visibleBottom: 148,
        isAndroid: true,
      }),
      14
    );
    assert.equal(
      computeKeyboardLiftPx({ rectTop: 40, rectBottom: 80, currentLiftY: 0, visibleTop: 0, visibleBottom: 190 }),
      0
    );

    // 1b. Security/native-input exclusions stay native
    const pwdInput = makeEl('input');
    pwdInput.type = 'password';
    assert.equal(shouldUseInlineContentEditable(pwdInput, doc, win), false);
    const emailInput = makeEl('input');
    emailInput.type = 'email';
    assert.equal(shouldUseInlineContentEditable(emailInput, doc, win), false);
    const telInput = makeEl('input');
    telInput.type = 'tel';
    assert.equal(shouldUseInlineContentEditable(telInput, doc, win), false);

    // 2. Scrollable textarea mounts in-place contenteditable="plaintext-only" sibling and scrolls with 14px clearance
    const scrollWrap = makeEl('div');
    scrollWrap._overflowY = 'auto';
    scrollWrap.scrollHeight = 600;
    scrollWrap.clientHeight = 300;
    scrollWrap.scrollTop = 0;
    scrollWrap.getBoundingClientRect = () => ({ top: 0, bottom: 300, left: 0, right: 400, width: 400, height: 300 });

    const areaInScroll = makeEl('textarea');
    areaInScroll.id = 'text-content';
    areaInScroll.value = 'Hola mundo';
    areaInScroll.getBoundingClientRect = () => ({
      top: 240 - scrollWrap.scrollTop,
      bottom: 290 - scrollWrap.scrollTop,
      left: 16,
      right: 300,
      width: 284,
      height: 50,
    });
    scrollWrap.appendChild(areaInScroll);
    doc.body.appendChild(scrollWrap);

    areaInScroll.focus();
    const areaProxy = scrollWrap.children[scrollWrap.children.indexOf(areaInScroll) + 1];
    assert.ok(areaProxy);
    assert.equal(areaProxy.getAttribute('data-m3d-inline-ce'), 'true');
    assert.equal(areaProxy.getAttribute('contenteditable'), 'plaintext-only');
    assert.equal(areaProxy.getAttribute('data-multiline'), 'true');
    assert.equal(doc.activeElement, areaProxy);
    assert.equal(areaInScroll.style.display, 'none');
    assert.equal(isTypingPreviewProtectingBlur(areaInScroll), true);
    assert.equal(scrollWrap.scrollTop, 114); // 290 - (190 - 14)
    assert.equal(doc.body.style.transform || '', '');

    // 3. Non-scrollable fixed input (#gizmo-val-x) switches to proxy, lifts body with 14px clearance, and syncs Enter/maxLength
    const numInput = makeEl('input');
    numInput.id = 'gizmo-val-x';
    numInput.type = 'number';
    numInput.value = '1.25';
    let currentLift = 0;
    Object.defineProperty(doc.body.style, 'transform', {
      configurable: true,
      get() {
        return currentLift > 0 ? `translate3d(0, -${currentLift}px, 0)` : '';
      },
      set(val) {
        const m = String(val || '').match(/-(\d+)px/);
        currentLift = m ? Number(m[1]) : 0;
      },
    });
    numInput.getBoundingClientRect = () => ({
      top: 280 - currentLift,
      bottom: 316 - currentLift,
      left: 500,
      right: 600,
      width: 100,
      height: 36,
    });
    doc.body.appendChild(numInput);

    let areaChanges = 0;
    let areaBlurs = 0;
    areaInScroll.addEventListener('change', () => { areaChanges++; });
    areaInScroll.addEventListener('blur', () => { areaBlurs++; });

    numInput.focus();
    // Moving directly to numInput unmounts areaProxy cleanly
    assert.equal(isTypingPreviewProtectingBlur(areaInScroll), false);
    assert.equal(areaInScroll.style.display, '');
    assert.equal(areaChanges, 0); // unchanged value should not fire spurious change
    assert.equal(areaBlurs, 1);

    const numProxy = doc.body.children[doc.body.children.indexOf(numInput) + 1];
    assert.ok(numProxy);
    assert.equal(numProxy.getAttribute('contenteditable'), 'plaintext-only');
    assert.equal(numProxy.getAttribute('inputmode'), 'decimal');
    assert.equal(doc.activeElement, numProxy);
    assert.equal(isTypingPreviewProtectingBlur(numInput), true);
    // 316 - (190 - 14) = 140px lift
    assert.equal(doc.documentElement.style.getPropertyValue('--m3d-kb-lift'), '140px');
    assert.equal(doc.body.style.transform, 'translate3d(0, -140px, 0)');

    // Typing syncs back to real input; Enter commits once and restores real input
    let inputEvents = 0;
    let changeEvents = 0;
    let enterKeyEvents = 0;
    numInput.addEventListener('input', () => { inputEvents++; });
    numInput.addEventListener('change', () => { changeEvents++; });
    numInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') enterKeyEvents++; });
    numProxy.textContent = '3.50';
    numProxy.dispatchEvent({ type: 'input' });
    assert.equal(numInput.value, '3.50');
    assert.equal(inputEvents, 1);
    numProxy.dispatchEvent({ type: 'keydown', key: 'Enter' });
    assert.equal(enterKeyEvents, 1);
    assert.equal(changeEvents, 1);
    assert.equal(numInput.style.display, '');
    assert.equal(isTypingPreviewProtectingBlur(numInput), false);
    assert.equal(numProxy.parentElement, null);

    // 4. data-no-enter-submit="true" and maxLength + Escape cancellation do not submit or double-fire change
    const form = makeEl('form');
    let submitCount = 0;
    form.requestSubmit = () => { submitCount++; };
    const folderInput = makeEl('input');
    folderInput.id = 'folder-name-input';
    folderInput.maxLength = 6;
    folderInput.value = 'ABC';
    folderInput.form = form;
    folderInput.setAttribute('data-no-enter-submit', 'true');
    folderInput.getBoundingClientRect = () => ({ top: 280 - currentLift, bottom: 316 - currentLift, left: 20, right: 300, width: 280, height: 36 });
    form.appendChild(folderInput);
    doc.body.appendChild(form);

    let folderChanges = 0;
    folderInput.addEventListener('change', () => { folderChanges++; });
    folderInput.focus();
    const folderProxy = form.children[form.children.indexOf(folderInput) + 1];
    folderProxy.textContent = 'ABCDEFGH';
    folderProxy.dispatchEvent({ type: 'input' });
    assert.equal(folderInput.value, 'ABCDEF');
    folderProxy.dispatchEvent({ type: 'keydown', key: 'Enter' });
    assert.equal(submitCount, 0);
    assert.equal(folderChanges, 1);
    assert.equal(folderInput.style.display, '');

    // Escape restores without firing change
    folderInput.focus();
    const escProxy = form.children[form.children.indexOf(folderInput) + 1];
    let escChanges = 0;
    let escKeys = 0;
    const onEscChange = () => { escChanges++; };
    const onEscKey = (e) => { if (e.key === 'Escape') escKeys++; };
    folderInput.addEventListener('change', onEscChange);
    folderInput.addEventListener('keydown', onEscKey);
    escProxy.textContent = 'XYZ';
    escProxy.dispatchEvent({ type: 'keydown', key: 'Escape' });
    assert.equal(escKeys, 1);
    assert.equal(escChanges, 0);
    assert.equal(folderInput.style.display, '');
    assert.equal(isTypingPreviewProtectingBlur(folderInput), false);

    // Password input stays native with 56px Android accessory clearance
    pwdInput.getBoundingClientRect = () => ({ top: 280 - currentLift, bottom: 316 - currentLift, left: 20, right: 300, width: 280, height: 36 });
    doc.body.appendChild(pwdInput);
    pwdInput.focus();
    assert.equal(doc.activeElement, pwdInput);
    assert.equal(doc.documentElement.style.getPropertyValue('--m3d-kb-lift'), '182px'); // 316 - (190 - 56)
  } finally {
    cleanup();
  }
});

test('resizes-visual y protección anti-submit de #new-project-name siguen activos sin barra flotante', () => {
  for (const page of ['../index.html', '../studio.html', '../settings.html']) {
    const html = readFileSync(new URL(page, import.meta.url), 'utf8');
    assert.ok(html.includes('interactive-widget=resizes-visual'), `${page} debe usar resizes-visual`);
  }

  const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const newNameMatch = indexHtml.match(/<input[^>]*id="new-project-name"[^>]*>/);
  assert.ok(newNameMatch);
  assert.ok(newNameMatch[0].includes('enterkeyhint="enter"'));
  assert.ok(newNameMatch[0].includes('data-no-enter-submit="true"'));

  const projectsJs = readFileSync(new URL('../pages/projects.js', import.meta.url), 'utf8');
  assert.ok(projectsJs.includes("ui.newName?.addEventListener('keydown'"));
});

test('typingPreview en iframe hijo (#m3d-shell-frame) lee y escucha el visualViewport del host para subir el campo encima del teclado', async () => {
  const { initTypingPreview } = await import('../editor/ui/typingPreview.js');
  const { doc, win, makeEl } = createTypingPreviewDomHarness({
    innerW: 844,
    innerH: 390,
    vvH: 390,
    vvTop: 0,
  });

  const hostVvListeners = new Map();
  const hostWinListeners = new Map();
  const hostVv = {
    width: 844,
    height: 390,
    offsetTop: 0,
    offsetLeft: 0,
    addEventListener(t, fn) {
      if (!hostVvListeners.has(t)) hostVvListeners.set(t, []);
      hostVvListeners.get(t).push(fn);
    },
    removeEventListener(t, fn) {
      const arr = hostVvListeners.get(t);
      if (arr) {
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      }
    },
    dispatchEvent(ev) {
      for (const fn of [...(hostVvListeners.get(ev.type) || [])]) fn(ev);
    },
  };
  const hostWin = {
    innerWidth: 844,
    innerHeight: 390,
    visualViewport: hostVv,
    document: { documentElement: { clientWidth: 844, clientHeight: 390 } },
    navigator: win.navigator,
    screen: win.screen,
    matchMedia: win.matchMedia,
    addEventListener(t, fn) {
      if (!hostWinListeners.has(t)) hostWinListeners.set(t, []);
      hostWinListeners.get(t).push(fn);
    },
    removeEventListener(t, fn) {
      const arr = hostWinListeners.get(t);
      if (arr) {
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      }
    },
  };
  hostWin.parent = hostWin;
  win.parent = hostWin;
  win.frameElement = {
    clientLeft: 0,
    clientTop: 0,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 844, height: 390, bottom: 390 }),
  };

  let currentLift = 0;
  Object.defineProperty(doc.body.style, 'transform', {
    configurable: true,
    get() {
      return currentLift > 0 ? `translate3d(0, -${currentLift}px, 0)` : '';
    },
    set(val) {
      const m = String(val || '').match(/-(\d+)px/);
      currentLift = m ? Number(m[1]) : 0;
    },
  });

  const cleanup = initTypingPreview(doc, win);
  try {
    const xyzX = makeEl('input');
    xyzX.id = 'gizmo-val-x';
    xyzX.type = 'number';
    xyzX.value = '0.00';
    xyzX.getBoundingClientRect = () => ({
      top: 280 - currentLift,
      bottom: 316 - currentLift,
      left: 500,
      right: 600,
      width: 100,
      height: 36,
    });
    doc.body.appendChild(xyzX);

    // Focus inicial antes de abrir teclado: sin desplazamiento
    xyzX.focus();
    assert.equal(doc.getElementById('m3d-typing-preview'), null);
    assert.equal(doc.documentElement.style.getPropertyValue('--m3d-kb-lift'), '');

    // El teclado se abre en la ventana host -> hostVv.height baja a 190
    // Proxy contenteditable en Android usa margen de 14px: 316 - (190 - 14) = 140px
    hostVv.height = 190;
    hostVv.dispatchEvent({ type: 'resize' });
    assert.equal(doc.documentElement.style.getPropertyValue('--m3d-kb-lift'), '140px');

    // Si el navegador hace pan vertical (offsetTop > 0), solo desplaza lo restante
    hostVv.offsetTop = 80;
    hostVv.dispatchEvent({ type: 'scroll' });
    assert.equal(doc.documentElement.style.getPropertyValue('--m3d-kb-lift'), '60px');

    // Al cerrar el teclado vuelve a 0
    hostVv.height = 390;
    hostVv.offsetTop = 0;
    hostVv.dispatchEvent({ type: 'resize' });
    assert.equal(doc.documentElement.style.getPropertyValue('--m3d-kb-lift'), '');
  } finally {
    cleanup();
  }

  assert.equal((hostVvListeners.get('resize') || []).length, 0);
  assert.equal((hostVvListeners.get('scroll') || []).length, 0);
  assert.equal((hostWinListeners.get('resize') || []).length, 0);
});

test('typingPreview oculta la barra de sugerencias/autocompletado en Android vertical también', async () => {
  const {
    initTypingPreview,
    shouldUseInlineContentEditable,
    shouldHideAndroidAutofillBar,
  } = await import('../editor/ui/typingPreview.js');
  const { doc, win, makeEl } = createTypingPreviewDomHarness({
    innerW: 390,
    innerH: 844,
    vvH: 520,
    vvTop: 0,
  });
  doc.documentElement.classList.remove('is-studio-horizontal');
  win.screen.orientation.angle = 0;

  win.getComputedStyle = () => ({
    overflowY: 'visible',
    overflow: 'visible',
    width: '280px',
    height: '40px',
  });

  const cleanup = initTypingPreview(doc, win);
  try {
    assert.equal(shouldHideAndroidAutofillBar(doc, win), true);

    const textInput = makeEl('input');
    textInput.type = 'text';
    textInput.value = 'Carpeta';
    assert.equal(shouldUseInlineContentEditable(textInput, doc, win), true);

    const searchInput = makeEl('input');
    searchInput.type = 'search';
    assert.equal(shouldUseInlineContentEditable(searchInput, doc, win), true);

    const textarea = makeEl('textarea');
    assert.equal(shouldUseInlineContentEditable(textarea, doc, win), true);

    // password, email, tel remain native in portrait as well
    for (const type of ['password', 'email', 'tel']) {
      const special = makeEl('input');
      special.type = type;
      assert.equal(shouldUseInlineContentEditable(special, doc, win), false);
    }

    // Focusing a text input in portrait mounts the plaintext-only proxy and disables autofill
    doc.body.appendChild(textInput);
    let focusOpts = null;
    const origCreate = doc.createElement;
    doc.createElement = (tag) => {
      const el = origCreate(tag);
      const origFocus = el.focus;
      el.focus = (opts) => {
        focusOpts = opts ?? null;
        return origFocus.call(el);
      };
      return el;
    };
    textInput.focus();
    const proxy = doc.body.children[doc.body.children.indexOf(textInput) + 1];
    assert.ok(proxy);
    assert.equal(proxy.getAttribute('contenteditable'), 'plaintext-only');
    assert.equal(proxy.getAttribute('autocomplete'), 'off');
    assert.equal(proxy.getAttribute('aria-autocomplete'), 'none');
    assert.equal(doc.activeElement, proxy);
    // In portrait, do not suppress native scroll-into-view on focus
    assert.equal(focusOpts, null);
    assert.equal(doc.documentElement.style.getPropertyValue('--m3d-kb-lift'), '');
  } finally {
    cleanup();
  }
});
