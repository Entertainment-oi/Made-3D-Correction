// Ventana de progreso para la vinculación/sincronización de la carpeta del dispositivo.
// Muestra MB reales, porcentaje exacto (0–100%), velocidad (MB/s) y nunca salta a 100% antes de terminar.

const OVERLAY_ID = 'm3d-sync-progress';

function el(tag, css, text) {
  const node = document.createElement(tag);
  if (css) node.style.cssText = css;
  if (text != null) node.textContent = text;
  return node;
}

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function formatMb(bytes = 0) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function formatSpeed(bps = 0) {
  if (!Number.isFinite(bps) || bps <= 0) return '';
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(0)} KB/s`;
  return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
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
        'background:color-mix(in srgb,var(--bg,#08090c) 76%,transparent);padding:16px;box-sizing:border-box;'
    );
    root.id = OVERLAY_ID;
    root.setAttribute('role', 'alertdialog');
    root.setAttribute('aria-live', 'polite');

    const card = el(
      'div',
      'width:min(440px,100%);box-sizing:border-box;padding:18px 20px;border-radius:16px;' +
        'background:var(--panel-solid,#181a21);color:var(--text,#f2f3f7);border:1px solid var(--border-strong,rgba(255,255,255,.12));' +
        'font:14px/1.4 var(--font,system-ui,-apple-system,Segoe UI,Roboto,sans-serif);box-shadow:var(--shadow,0 18px 50px rgba(0,0,0,.5));'
    );

    const headRow = el('div', 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:4px;');
    const titleEl = el('div', 'font-weight:700;font-size:16px;', title);
    const pctBadge = el('div', 'font-weight:700;font-size:14.5px;color:var(--accent-ink,#93c5fd);font-variant-numeric:tabular-nums;', '0%');
    headRow.append(titleEl, pctBadge);

    const stepEl = el('div', 'opacity:.72;font-size:12px;margin-bottom:8px;', '');
    const labelEl = el('div', 'margin-bottom:10px;word-break:break-word;font-size:13px;', 'Preparando…');
    const track = el('div', 'height:11px;border-radius:999px;background:color-mix(in srgb,var(--text,#f2f3f7) 14%,transparent);overflow:hidden;');
    const fill = el('div', 'height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,var(--accent-strong,#365e9c),var(--accent,#4772b3));transition:width .08s linear;');
    track.appendChild(fill);

    const metaRow = el(
      'div',
      'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:7px;' +
        'font-size:12px;opacity:.8;font-variant-numeric:tabular-nums;min-height:16px;'
    );
    const bytesEl = el('div', '', '');
    const speedEl = el('div', 'text-align:right;white-space:nowrap;', '');
    metaRow.append(bytesEl, speedEl);

    const noteEl = el(
      'div',
      'margin-top:10px;font-size:11.5px;opacity:.68;',
      'Mostrando MB reales del proceso. No cierres esta pantalla hasta que termine.'
    );
    card.append(headRow, stepEl, labelEl, track, metaRow, noteEl);
    root.appendChild(card);
    document.body.appendChild(root);

    let speedStartMs = nowMs();
    let speedStartBytes = 0;
    let lastTotalBytes = 0;
    let lastSpeedBps = 0;

    const applyBytes = (doneBytes, totalBytes) => {
      const done = Math.max(0, Number(doneBytes) || 0);
      const total = Math.max(0, Number(totalBytes) || 0);
      if (total <= 0) return;
      if (Math.abs(total - lastTotalBytes) > 1024 || done < speedStartBytes) {
        speedStartMs = nowMs();
        speedStartBytes = done;
        lastTotalBytes = total;
        lastSpeedBps = 0;
      }
      const shownDone = Math.min(done, total);
      const pct = Math.max(0, Math.min(100, Math.round((shownDone / total) * 100)));
      fill.style.width = `${pct}%`;
      pctBadge.textContent = `${pct}%`;
      bytesEl.textContent = `${formatMb(shownDone)} / ${formatMb(total)}`;

      const elapsed = (nowMs() - speedStartMs) / 1000;
      if (elapsed >= 0.25 && shownDone > speedStartBytes) {
        const inst = (shownDone - speedStartBytes) / elapsed;
        lastSpeedBps = lastSpeedBps > 0 ? lastSpeedBps * 0.4 + inst * 0.6 : inst;
      }
      speedEl.textContent = formatSpeed(lastSpeedBps);
    };

    // Recibir progreso nativo de bytes desde Android cuando no hay overlay de transferencia.
    const prevHook = typeof window !== 'undefined' ? window.__made3dSyncNativeProgress : null;
    if (typeof window !== 'undefined') {
      window.__made3dSyncNativeProgress = ({ kind, name, done, total }) => {
        if (total > 0) {
          const verb = kind === 'read' ? 'Leyendo' : 'Escribiendo';
          labelEl.textContent = name ? `${verb}: ${name}` : `${verb}…`;
          applyBytes(done, total);
        }
      };
    }

    return {
      update({
        step = 0,
        steps = 0,
        label = '',
        done = null,
        total = null,
        doneBytes = null,
        totalBytes = null,
        pct = null,
      } = {}) {
        if (steps > 0) {
          const extraCount =
            Number.isFinite(done) && Number.isFinite(total) && total > 0
              ? ` · Archivo ${Math.min(done, total)} de ${total}`
              : '';
          stepEl.textContent = `Paso ${Math.min(step, steps)} de ${steps}${extraCount}`;
        }
        if (label) labelEl.textContent = label;

        if (Number.isFinite(doneBytes) && Number.isFinite(totalBytes) && totalBytes > 0) {
          applyBytes(doneBytes, totalBytes);
          return;
        }
        if (Number.isFinite(pct)) {
          const p = Math.max(0, Math.min(100, Math.round(Number(pct))));
          fill.style.width = `${p}%`;
          pctBadge.textContent = `${p}%`;
          return;
        }
        if (Number.isFinite(done) && Number.isFinite(total) && total > 0) {
          const p = Math.max(0, Math.min(100, Math.round((done / total) * 100)));
          fill.style.width = `${p}%`;
          pctBadge.textContent = `${p}%`;
          bytesEl.textContent = `${done} / ${total}`;
          speedEl.textContent = '';
        }
      },
      close() {
        if (typeof window !== 'undefined') {
          if (prevHook) window.__made3dSyncNativeProgress = prevHook;
          else delete window.__made3dSyncNativeProgress;
        }
        try {
          root.remove();
        } catch (_) {}
      },
    };
  } catch (_) {
    return null;
  }
}
