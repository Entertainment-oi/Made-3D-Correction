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
      get firstChild() { return this.children[0] || null; },
      appendChild(child) {
        child.parentElement = el;
        this.children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) this.children.splice(idx, 1);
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
    createElement: (tag) => makeEl(tag),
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

test('typingPreview en horizontal posiciona encima del teclado, soporta 5 líneas + scroll horizontal, selección, borrar continuo y salto con Enter', async () => {
  const { initTypingPreview, isTypingPreviewProtectingBlur } = await import('../editor/ui/typingPreview.js');
  const { doc, win, makeEl } = createTypingPreviewDomHarness({
    innerW: 844,
    innerH: 390,
    vvH: 190,
    vvTop: 0,
  });

  const cleanup = initTypingPreview(doc, win);
  try {
    const styleEl = doc.getElementById('m3d-typing-preview-styles');
    assert.ok(styleEl);
    assert.ok(styleEl.textContent.includes('5 * 1.35em'));
    assert.ok(styleEl.textContent.includes('overflow-x: auto'));
    assert.ok(styleEl.textContent.includes('overflow-wrap: normal'));
    assert.ok(styleEl.textContent.includes('var(--panel-solid'));

    const targetArea = makeEl('textarea');
    targetArea.id = 'text-content';
    targetArea.value = 'Hola mundo';
    targetArea.setSelectionRange(10, 10);
    doc.body.appendChild(targetArea);

    targetArea.focus();

    const previewRoot = doc.getElementById('m3d-typing-preview');
    assert.ok(previewRoot);
    assert.equal(previewRoot.hidden, false);
    // Keyboard is 200px tall (390 - 190); preview sits 6px above keyboard = 206px from bottom
    assert.equal(previewRoot.style.getPropertyValue('--m3d-tp-bottom'), '206px');

    const editorEl = previewRoot.children[1];
    assert.equal(editorEl.tagName, 'TEXTAREA');
    assert.equal(doc.activeElement, editorEl);
    assert.equal(isTypingPreviewProtectingBlur(targetArea), true);
    assert.equal(editorEl.enterKeyHint, 'enter');

    // Selecting any slice and editing syncs back to target
    editorEl.setSelectionRange(5, 10);
    editorEl.value = 'Hola Made3D';
    editorEl.setSelectionRange(11, 11);
    editorEl.dispatchEvent({ type: 'input' });
    assert.equal(targetArea.value, 'Hola Made3D');

    // Enter on multiline keeps newline (does not close) and enter button inserts '\n'
    let enterPrevented = false;
    editorEl.dispatchEvent({
      type: 'keydown',
      key: 'Enter',
      preventDefault: () => { enterPrevented = true; },
    });
    assert.equal(enterPrevented, false);
    assert.equal(previewRoot.hidden, false);

    const actions = previewRoot.children[0].children[1];
    const enterBtn = actions.children[0];
    const delBtn = actions.children[1];
    assert.equal(enterBtn.hidden, false);

    enterBtn.dispatchEvent({ type: 'click' });
    assert.equal(targetArea.value, 'Hola Made3D\n');

    // Holding delete continuously removes characters
    delBtn.dispatchEvent({ type: 'pointerdown', pointerId: 1 });
    assert.equal(targetArea.value, 'Hola Made3D');
    await new Promise((r) => setTimeout(r, 470));
    delBtn.dispatchEvent({ type: 'pointerup', pointerId: 1 });
    assert.ok(targetArea.value.length <= 'Hola Made3D'.length - 2);
  } finally {
    cleanup();
  }
});

test('typingPreview transfiere foco de inputs numéricos (#gizmo-val-x) sobre el teclado y evita auto-enviar nuevo proyecto con Enter', async () => {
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

  const { initTypingPreview, isTypingPreviewProtectingBlur } = await import('../editor/ui/typingPreview.js');
  const { doc, win, makeEl } = createTypingPreviewDomHarness({
    innerW: 844,
    innerH: 390,
    vvH: 190,
    vvTop: 0,
  });

  const cleanup = initTypingPreview(doc, win);
  try {
    // 1. Numeric input inside Gizmo XYZ panel hands off focus above the keyboard
    const numInput = makeEl('input');
    numInput.id = 'gizmo-val-x';
    numInput.type = 'number';
    numInput.value = '1.25';
    doc.body.appendChild(numInput);

    numInput.focus();

    const previewRoot = doc.getElementById('m3d-typing-preview');
    const editorEl = previewRoot.children[1];
    assert.equal(previewRoot.hidden, false);
    assert.equal(doc.activeElement, editorEl);
    assert.equal(editorEl.inputMode, 'decimal');
    assert.equal(isTypingPreviewProtectingBlur(numInput), true);
    assert.equal(previewRoot.style.getPropertyValue('--m3d-tp-bottom'), '206px');

    editorEl.value = '-2.5';
    editorEl.dispatchEvent({ type: 'input' });
    assert.equal(numInput.value, '-2.5');

    // 2. New-project name input uses enterkeyhint="enter" and does not submit form on Enter
    let submitCalled = 0;
    const projectInput = makeEl('input');
    projectInput.id = 'new-project-name';
    projectInput.type = 'text';
    projectInput.value = 'Mi nave';
    projectInput.setAttribute('enterkeyhint', 'enter');
    projectInput.setAttribute('data-no-enter-submit', 'true');
    projectInput.dataset = { noEnterSubmit: 'true' };
    projectInput.form = {
      requestSubmit() {
        submitCalled += 1;
      },
    };
    doc.body.appendChild(projectInput);

    projectInput.focus();
    assert.equal(doc.activeElement, editorEl);
    assert.equal(editorEl.enterKeyHint, 'enter');

    editorEl.dispatchEvent({
      type: 'keydown',
      key: 'Enter',
      preventDefault: () => {},
    });
    assert.equal(submitCalled, 0);
    assert.equal(previewRoot.hidden, true);
  } finally {
    cleanup();
  }
});

test('typingPreview en iframe hijo (#m3d-shell-frame) lee y escucha el visualViewport del host para subir encima del teclado', async () => {
  const { initTypingPreview } = await import('../editor/ui/typingPreview.js');
  // Simular iframe hijo cuyo propio visualViewport queda fijo en 390px mientras el host encoge a 190px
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

  const cleanup = initTypingPreview(doc, win);
  try {
    const xyzX = makeEl('input');
    xyzX.id = 'gizmo-val-x';
    xyzX.type = 'number';
    xyzX.value = '0.00';
    doc.body.appendChild(xyzX);

    // Focus inicial antes de abrir teclado
    xyzX.focus();
    const previewRoot = doc.getElementById('m3d-typing-preview');
    assert.equal(previewRoot.hidden, false);
    assert.equal(previewRoot.style.getPropertyValue('--m3d-tp-bottom'), '8px');

    // El teclado se abre en la ventana host (topWin) -> hostVv.height baja a 190 mientras win.vv.height sigue en 390
    hostVv.height = 190;
    hostVv.dispatchEvent({ type: 'resize' });
    assert.equal(previewRoot.style.getPropertyValue('--m3d-tp-bottom'), '206px');

    // También si el navegador hace pan vertical (offsetTop > 0)
    hostVv.offsetTop = 80;
    hostVv.dispatchEvent({ type: 'scroll' });
    assert.equal(previewRoot.style.getPropertyValue('--m3d-tp-bottom'), '126px');
  } finally {
    cleanup();
  }

  assert.equal((hostVvListeners.get('resize') || []).length, 0);
  assert.equal((hostVvListeners.get('scroll') || []).length, 0);
  assert.equal((hostWinListeners.get('resize') || []).length, 0);
});

