// Ventana de progreso reutilizable (vincular carpeta, importar, exportar, guardar archivos).
// Se crea sola (no depende del HTML de cada página), muestra cuánto lleva y se quita al terminar.

const OVERLAY_ID = 'm3d-sync-progress';
let _active = null;

function el(tag, css, text) {
  const node = document.createElement(tag);
  if (css) node.style.cssText = css;
  if (text != null) node.textContent = text;
  return node;
}

function fmtElapsed(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatBytes(n) {
  const v = Number(n) || 0;
  if (v >= 1048576) return `${(v / 1048576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(v / 1024))} KB`;
}

export function openSyncProgress({
  title = 'Vinculando carpeta…',
  note = 'Si tienes archivos pesados puede tardar. No cierres ni salgas de esta pantalla hasta que termine.',
} = {}) {
  if (typeof document === 'undefined' || !document.body || typeof document.createElement !== 'function') {
    return null;
  }
  try {
    document.getElementById(OVERLAY_ID)?.remove();

    const root = el(
      'div',
      'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;' +
        'background:rgba(8,9,12,.74);padding:16px;box-sizing:border-box;'
    );
    root.id = OVERLAY_ID;
    root.setAttribute('role', 'alertdialog');
    root.setAttribute('aria-live', 'polite');

    const card = el(
      'div',
      'width:min(420px,100%);box-sizing:border-box;padding:18px 20px;border-radius:16px;' +
        'background:#181a21;color:#f2f3f7;border:1px solid rgba(255,255,255,.12);' +
        'font:14px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.5);'
    );
    const titleEl = el('div', 'font-weight:700;font-size:16px;margin-bottom:4px;', title);
    const stepEl = el('div', 'opacity:.7;font-size:12px;margin-bottom:10px;', '');
    const labelEl = el('div', 'margin-bottom:10px;word-break:break-word;', 'Preparando…');
    const track = el('div', 'height:10px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden;');
    const fill = el('div', 'height:100%;width:0%;border-radius:999px;background:#5aa2ff;transition:width .15s linear;');
    track.appendChild(fill);
    const pctEl = el('div', 'margin-top:6px;font-size:12px;opacity:.75;text-align:right;', '');
    const noteEl = el('div', 'margin-top:10px;font-size:12px;opacity:.7;', note);
    card.append(titleEl, stepEl, labelEl, track, pctEl, noteEl);
    root.appendChild(card);
    document.body.appendChild(root);

    const startedAt = Date.now();
    let stepText = '';
    const renderStep = () => {
      const elapsed = `Lleva ${fmtElapsed(Date.now() - startedAt)}`;
      stepEl.textContent = stepText ? `${stepText} · ${elapsed}` : elapsed;
    };
    renderStep();
    const elapsedTimer = setInterval(renderStep, 500);

    let indeterminateTimer = null;
    const stopIndeterminate = () => {
      if (indeterminateTimer) {
        clearInterval(indeterminateTimer);
        indeterminateTimer = null;
      }
    };

    const handle = {
      update({ step = 0, steps = 0, label = '', done = null, total = null, doneText = '' } = {}) {
        if (steps > 0) stepText = `Paso ${Math.min(step, steps)} de ${steps}`;
        renderStep();
        if (label) labelEl.textContent = label;
        if (Number.isFinite(done) && Number.isFinite(total) && total > 0) {
          stopIndeterminate();
          const pct = Math.max(0, Math.min(100, Math.round((done / total) * 100)));
          fill.style.width = `${pct}%`;
          pctEl.textContent = `${doneText || `${done} / ${total}`} (${pct}%)`;
        } else {
          pctEl.textContent = '';
          if (!indeterminateTimer) {
            let w = 8;
            let dir = 1;
            fill.style.width = '8%';
            indeterminateTimer = setInterval(() => {
              w += dir * 6;
              if (w >= 92) dir = -1;
              if (w <= 8) dir = 1;
              fill.style.width = `${w}%`;
            }, 120);
          }
        }
      },
      close() {
        stopIndeterminate();
        clearInterval(elapsedTimer);
        if (_active === handle) _active = null;
        try {
          root.remove();
        } catch (_) {}
      },
    };
    return handle;
  } catch (_) {
    return null;
  }
}

/**
 * Como openSyncProgress, pero la ventana solo aparece si la tarea tarda más de delayMs
 * (así las acciones rápidas no parpadean). Siempre devuelve un objeto seguro de usar.
 * Mientras está activa, los mensajes de estado de la app se copian a la ventana.
 */
export function beginProgress(title, { delayMs = 350, note } = {}) {
  let overlay = null;
  let closed = false;
  let last = { label: 'Trabajando…' };
  const timer = setTimeout(() => {
    if (closed) return;
    overlay = openSyncProgress({ title, ...(note ? { note } : {}) });
    if (overlay) {
      overlay.update(last);
      _active = handle;
    }
  }, Math.max(0, delayMs));
  const handle = {
    update(info) {
      last = { ...last, ...(info || {}) };
      overlay?.update(info || {});
    },
    close() {
      closed = true;
      clearTimeout(timer);
      overlay?.close();
      overlay = null;
      if (_active === handle) _active = null;
    },
  };
  // Se usa el mismo objeto como "activo" aunque la ventana aún no se haya mostrado.
  _active = handle;
  return handle;
}

/** Copia un mensaje de estado (setStatus) a la ventana activa, si hay. */
export function mirrorStatusToProgress(msg) {
  if (!_active || !msg) return;
  try {
    _active.update({ label: String(msg) });
  } catch (_) {}
}
