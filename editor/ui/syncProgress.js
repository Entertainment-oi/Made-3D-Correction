// Ventana de progreso para la vinculación/sincronización de la carpeta del dispositivo.
// Se crea sola (no depende del HTML de cada página) y se quita al terminar.

const OVERLAY_ID = 'm3d-sync-progress';

function el(tag, css, text) {
  const node = document.createElement(tag);
  if (css) node.style.cssText = css;
  if (text != null) node.textContent = text;
  return node;
}

export function openSyncProgress({ title = 'Vinculando carpeta…' } = {}) {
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
    const noteEl = el(
      'div',
      'margin-top:10px;font-size:12px;opacity:.7;',
      'Si tienes proyectos pesados puede tardar. No cierres ni salgas de esta pantalla hasta que termine.'
    );
    card.append(titleEl, stepEl, labelEl, track, pctEl, noteEl);
    root.appendChild(card);
    document.body.appendChild(root);

    let indeterminateTimer = null;
    const stopIndeterminate = () => {
      if (indeterminateTimer) {
        clearInterval(indeterminateTimer);
        indeterminateTimer = null;
      }
    };

    return {
      update({ step = 0, steps = 0, label = '', done = null, total = null } = {}) {
        if (steps > 0) stepEl.textContent = `Paso ${Math.min(step, steps)} de ${steps}`;
        if (label) labelEl.textContent = label;
        if (Number.isFinite(done) && Number.isFinite(total) && total > 0) {
          stopIndeterminate();
          const pct = Math.max(0, Math.min(100, Math.round((done / total) * 100)));
          fill.style.width = `${pct}%`;
          pctEl.textContent = `${done} / ${total} (${pct}%)`;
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
        try {
          root.remove();
        } catch (_) {}
      },
    };
  } catch (_) {
    return null;
  }
}
