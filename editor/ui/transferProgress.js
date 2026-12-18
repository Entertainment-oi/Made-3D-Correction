// Barra de progreso precisa (1–100%) para importar y exportar modelos y proyectos en Made3D.
// Se crea de forma autónoma (no depende del HTML de cada página) y también recibe eventos
// del puente nativo de Android (window.__made3dNativeProgress).

const OVERLAY_ID = 'm3d-transfer-progress';
let _activeController = null;
let _nativeCloseTimer = null;

function clampPct(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(100, Math.round(n)));
}

export function formatTransferBytes(bytes = 0) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function yieldToUI() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    } else if (typeof setTimeout === 'function') {
      setTimeout(resolve, 0);
    } else {
      resolve();
    }
  });
}

function el(tag, css, text) {
  const node = document.createElement(tag);
  if (css) node.style.cssText = css;
  if (text != null) node.textContent = text;
  return node;
}

function createNoopController() {
  return {
    update() {},
    setPhase() {
      return () => {};
    },
    complete() {},
    fail() {},
    close() {},
    closeLater() {},
    isOpen: () => false,
    getPct: () => 0,
  };
}

export function getActiveTransferProgress() {
  return _activeController;
}

export function openTransferProgress({
  title = 'Procesando…',
  label = 'Preparando…',
  initialPct = 1,
  note = 'No cierres la app mientras termina el proceso.',
  accent = '#5aa2ff',
} = {}) {
  if (typeof document === 'undefined' || !document.body || typeof document.createElement !== 'function') {
    return createNoopController();
  }

  try {
    if (_nativeCloseTimer) {
      clearTimeout(_nativeCloseTimer);
      _nativeCloseTimer = null;
    }
    document.getElementById(OVERLAY_ID)?.remove();

    const root = el(
      'div',
      'position:fixed;inset:0;z-index:2147483100;display:flex;align-items:center;justify-content:center;' +
        'background:rgba(8,9,12,.76);padding:16px;box-sizing:border-box;backdrop-filter:blur(4px);'
    );
    root.id = OVERLAY_ID;
    root.setAttribute('role', 'alertdialog');
    root.setAttribute('aria-live', 'polite');

    const card = el(
      'div',
      'width:min(430px,100%);box-sizing:border-box;padding:20px 22px;border-radius:16px;' +
        'background:#181a21;color:#f2f3f7;border:1px solid rgba(255,255,255,.14);' +
        'font:14px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 20px 56px rgba(0,0,0,.55);'
    );

    const headerRow = el(
      'div',
      'display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:6px;'
    );
    const titleEl = el('div', 'font-weight:700;font-size:15.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', title);
    const pctBadge = el(
      'div',
      `font-weight:700;font-size:15px;color:${accent};font-variant-numeric:tabular-nums;flex-shrink:0;`,
      `${clampPct(initialPct)}%`
    );
    headerRow.append(titleEl, pctBadge);

    const labelEl = el(
      'div',
      'font-size:13px;opacity:.88;margin-bottom:12px;word-break:break-word;min-height:18px;',
      label
    );

    const track = el(
      'div',
      'height:12px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden;position:relative;'
    );
    const startPct = clampPct(initialPct);
    const fill = el(
      'div',
      `height:100%;width:${startPct}%;border-radius:999px;background:linear-gradient(90deg,${accent},#7dc3ff);` +
        'transition:width .08s linear;'
    );
    track.appendChild(fill);

    const metaRow = el(
      'div',
      'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;' +
        'font-size:12px;opacity:.75;font-variant-numeric:tabular-nums;min-height:16px;'
    );
    const bytesEl = el('div', '', '');
    const stepTextEl = el('div', 'text-align:right;', `${startPct} / 100`);
    metaRow.append(bytesEl, stepTextEl);

    const noteEl = el('div', 'margin-top:10px;font-size:11.5px;opacity:.62;', note || '');

    card.append(headerRow, labelEl, track, metaRow, noteEl);
    root.appendChild(card);
    document.body.appendChild(root);

    let closed = false;
    let currentPct = startPct;
    let closeTimer = null;

    const applyUpdate = ({ pct, label: nextLabel, doneBytes, totalBytes, detail, title: nextTitle } = {}) => {
      if (closed) return;
      if (nextTitle != null) titleEl.textContent = String(nextTitle);
      if (nextLabel != null && nextLabel !== '') labelEl.textContent = String(nextLabel);

      if (pct != null && Number.isFinite(Number(pct))) {
        // Evitamos retroceder visualmente durante la misma operación salvo que se pase forceReset.
        currentPct = Math.max(currentPct, clampPct(pct));
      } else if (Number.isFinite(doneBytes) && Number.isFinite(totalBytes) && totalBytes > 0) {
        currentPct = Math.max(currentPct, clampPct((doneBytes / totalBytes) * 100));
      }

      fill.style.width = `${currentPct}%`;
      pctBadge.textContent = `${currentPct}%`;
      stepTextEl.textContent = `${currentPct} / 100`;

      if (detail != null) {
        bytesEl.textContent = String(detail);
      } else if (Number.isFinite(doneBytes) && Number.isFinite(totalBytes) && totalBytes > 0) {
        bytesEl.textContent = `${formatTransferBytes(doneBytes)} / ${formatTransferBytes(totalBytes)}`;
      } else if (Number.isFinite(doneBytes) && doneBytes > 0) {
        bytesEl.textContent = formatTransferBytes(doneBytes);
      }
    };

    const controller = {
      update: applyUpdate,
      setForcePct(pct, extra = {}) {
        if (closed) return;
        currentPct = clampPct(pct);
        applyUpdate({ ...extra, pct: currentPct });
      },
      setPhase(start, end, phaseLabel) {
        const s = Math.max(1, Math.min(100, Number(start) || 1));
        const e = Math.max(s, Math.min(100, Number(end) || s));
        applyUpdate({ pct: s, label: phaseLabel });
        return (ratio, subLabel, doneBytes, totalBytes) => {
          const r = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
          const mapped = s + (e - s) * r;
          applyUpdate({
            pct: mapped,
            label: subLabel || phaseLabel,
            doneBytes,
            totalBytes,
          });
        };
      },
      complete(doneLabel = 'Completado') {
        if (closed) return;
        currentPct = 100;
        fill.style.background = 'linear-gradient(90deg,#34d399,#6ee7b7)';
        pctBadge.style.color = '#34d399';
        applyUpdate({ pct: 100, label: doneLabel });
      },
      fail(errMsg = 'Ocurrió un error') {
        if (closed) return;
        fill.style.background = 'linear-gradient(90deg,#ef4444,#f87171)';
        pctBadge.style.color = '#f87171';
        labelEl.textContent = String(errMsg);
      },
      close() {
        if (closed) return;
        closed = true;
        if (closeTimer) {
          clearTimeout(closeTimer);
          closeTimer = null;
        }
        if (_activeController === controller) {
          _activeController = null;
        }
        try {
          root.remove();
        } catch (_) {}
      },
      closeLater(ms = 320) {
        if (closed) return;
        if (closeTimer) clearTimeout(closeTimer);
        closeTimer = setTimeout(() => controller.close(), ms);
      },
      isOpen: () => !closed,
      getPct: () => currentPct,
    };

    _activeController = controller;
    return controller;
  } catch (_) {
    return createNoopController();
  }
}

// Conexión automática para progreso nativo desde made3d_native_bridge.js (Android WebView / SAF / Descargas)
export function installNativeTransferProgressHook() {
  if (typeof window === 'undefined' || window.__made3dNativeProgressInstalled) return;
  window.__made3dNativeProgressInstalled = true;
  window.__made3dNativeProgress = function (info) {
    if (!info || typeof info !== 'object') return;
    const { kind = 'save', name = '', done = 0, total = 0, pct = null } = info;
    const computedPct = pct != null ? clampPct(pct) : (total > 0 ? clampPct((done / total) * 100) : 1);
    const labelMap = {
      download: name ? `Guardando en Descargas: ${name}` : 'Guardando en Descargas…',
      read: name ? `Leyendo desde el dispositivo: ${name}` : 'Leyendo archivo…',
      write: name ? `Guardando en carpeta: ${name}` : 'Guardando archivo…',
      save: name ? `Guardando: ${name}` : 'Guardando archivo…',
    };
    const label = labelMap[kind] || labelMap.save;

    if (_activeController && _activeController.isOpen()) {
      // Si ya hay un overlay abierto (por ej. import/export), actualizamos la etiqueta y bytes sin romper la fase.
      if (kind === 'download' || kind === 'write') {
        _activeController.update({
          pct: Math.max(_activeController.getPct(), computedPct),
          label,
          doneBytes: done,
          totalBytes: total,
        });
      } else if (kind === 'read' && total > 0) {
        _activeController.update({
          label,
          doneBytes: done,
          totalBytes: total,
        });
      }
      if ((kind === 'download' || kind === 'write') && total > 0 && done >= total) {
        _nativeCloseTimer = setTimeout(() => {
          if (_activeController && _activeController.isOpen() && _activeController.getPct() >= 100) {
            _activeController.close();
          }
        }, 450);
      }
      return;
    }

    // Si no había overlay abierto (ej. descarga directa en Android), abrimos uno temporal.
    if (kind === 'download' || kind === 'write' || kind === 'read') {
      const ctrl = openTransferProgress({
        title: kind === 'read' ? 'Leyendo archivo' : 'Guardando exportación',
        label,
        initialPct: computedPct,
        note: 'Transfiriendo datos en el dispositivo…',
      });
      ctrl.update({ pct: computedPct, label, doneBytes: done, totalBytes: total });
      if (total > 0 && done >= total) {
        ctrl.complete(kind === 'read' ? 'Archivo leído' : `Guardado: ${name || 'archivo'}`);
        ctrl.closeLater(550);
      }
    }
  };
}

// Auto-instalar al importar el módulo en navegador
installNativeTransferProgressHook();
