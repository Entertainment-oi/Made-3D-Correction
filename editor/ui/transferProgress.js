// Barra de progreso precisa (1–100%) con MB reales, velocidad (MB/s) y tiempo restante.
// Se crea de forma autónoma (no depende del HTML de cada página) y también recibe eventos
// del puente nativo de Android (window.__made3dNativeProgress).

const OVERLAY_ID = 'm3d-transfer-progress';
let _activeController = null;
let _nativeCloseTimer = null;
let _suppressNativeCount = 0;

function clampPct(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export function formatTransferBytes(bytes = 0) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatTransferSpeed(bytesPerSec = 0) {
  const v = Math.max(0, Number(bytesPerSec) || 0);
  if (!Number.isFinite(v) || v <= 0) return '';
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(0)} KB/s`;
  return `${(v / (1024 * 1024)).toFixed(1)} MB/s`;
}

export function formatTransferEta(seconds = 0) {
  const s = Math.ceil(Number(seconds) || 0);
  if (!Number.isFinite(s) || s <= 0 || s > 36000) return '';
  if (s < 60) return `~${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `~${m}m ${rem}s`;
}

export function setNativeTransferProgressSuppressed(suppressed) {
  if (suppressed) _suppressNativeCount++;
  else _suppressNativeCount = Math.max(0, _suppressNativeCount - 1);
}

export function yieldToUI() {
  return new Promise((resolve) => {
    if (typeof setTimeout === 'function') {
      setTimeout(resolve, 0);
    } else {
      resolve();
    }
  });
}

// Helper para ceder el hilo solo cuando ya pasaron >= budgetMs (evita miles de sleeps de setTimeout).
export function createYieldBudget(budgetMs = 36) {
  let last = nowMs();
  return async (force = false) => {
    const t = nowMs();
    if (force || t - last >= budgetMs) {
      last = t;
      await yieldToUI();
      last = nowMs();
    }
  };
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
    setForcePct() {},
    beginStage() {},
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
  initialPct = 0,
  note = 'No cierres la app mientras termina el proceso.',
  accent = 'var(--accent,#4772b3)',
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
        'background:color-mix(in srgb,var(--bg,#08090c) 76%,transparent);padding:16px;box-sizing:border-box;'
    );
    root.id = OVERLAY_ID;
    root.setAttribute('role', 'alertdialog');
    root.setAttribute('aria-live', 'polite');

    const card = el(
      'div',
      'width:min(440px,100%);box-sizing:border-box;padding:20px 22px;border-radius:16px;' +
        'background:var(--panel-solid,#181a21);color:var(--text,#f2f3f7);border:1px solid var(--border-strong,rgba(255,255,255,.14));' +
        'font:14px/1.4 var(--font,system-ui,-apple-system,Segoe UI,Roboto,sans-serif);box-shadow:var(--shadow,0 20px 56px rgba(0,0,0,.55));'
    );

    const headerRow = el(
      'div',
      'display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:6px;'
    );
    const titleEl = el('div', 'font-weight:700;font-size:15.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', title);
    const startPct = clampPct(initialPct);
    const pctBadge = el(
      'div',
      `font-weight:700;font-size:15px;color:${accent};font-variant-numeric:tabular-nums;flex-shrink:0;`,
      `${startPct}%`
    );
    headerRow.append(titleEl, pctBadge);

    const labelEl = el(
      'div',
      'font-size:13px;opacity:.9;margin-bottom:12px;word-break:break-word;min-height:18px;',
      label
    );

    const track = el(
      'div',
      'height:12px;border-radius:999px;background:color-mix(in srgb,var(--text,#f2f3f7) 14%,transparent);overflow:hidden;position:relative;'
    );
    const fill = el(
      'div',
      `height:100%;width:${startPct}%;border-radius:999px;background:linear-gradient(90deg,${accent},var(--accent-ink,#93c5fd));` +
        'transition:width .06s linear;'
    );
    track.appendChild(fill);

    const metaRow = el(
      'div',
      'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;' +
        'font-size:12px;opacity:.8;font-variant-numeric:tabular-nums;min-height:16px;'
    );
    const bytesEl = el('div', '', '');
    const speedEl = el('div', 'text-align:right;white-space:nowrap;', '');
    metaRow.append(bytesEl, speedEl);

    const noteEl = el('div', 'margin-top:10px;font-size:11.5px;opacity:.62;', note || '');

    card.append(headerRow, labelEl, track, metaRow, noteEl);
    root.appendChild(card);
    document.body.appendChild(root);

    let closed = false;
    let currentPct = startPct;
    let closeTimer = null;
    let speedStartMs = nowMs();
    let speedStartBytes = 0;
    let lastTotalBytes = 0;
    let lastSpeedBps = 0;

    const resetSpeedWindow = (doneBytes = 0, totalBytes = 0) => {
      speedStartMs = nowMs();
      speedStartBytes = Math.max(0, Number(doneBytes) || 0);
      lastTotalBytes = Math.max(0, Number(totalBytes) || 0);
      lastSpeedBps = 0;
    };

    const applyUpdate = ({
      pct,
      label: nextLabel,
      doneBytes,
      totalBytes,
      detail,
      title: nextTitle,
      reset = false,
      allowDecrease = false,
    } = {}) => {
      if (closed) return;
      if (nextTitle != null) titleEl.textContent = String(nextTitle);
      if (nextLabel != null && nextLabel !== '') labelEl.textContent = String(nextLabel);

      const hasDone = Number.isFinite(Number(doneBytes));
      const hasTotal = Number.isFinite(Number(totalBytes)) && Number(totalBytes) > 0;
      const doneNum = hasDone ? Math.max(0, Number(doneBytes)) : null;
      const totalNum = hasTotal ? Number(totalBytes) : null;

      if (reset) {
        currentPct = 0;
        resetSpeedWindow(doneNum || 0, totalNum || 0);
      }

      if (pct != null && Number.isFinite(Number(pct))) {
        const nextPct = clampPct(pct);
        currentPct = reset || allowDecrease ? nextPct : Math.max(currentPct, nextPct);
      } else if (hasDone && hasTotal) {
        const computed = clampPct((doneNum / totalNum) * 100);
        currentPct = reset || allowDecrease ? computed : Math.max(currentPct, computed);
      }

      fill.style.width = `${currentPct}%`;
      pctBadge.textContent = `${currentPct}%`;

      if (detail != null) {
        bytesEl.textContent = String(detail);
        speedEl.textContent = '';
      } else if (hasDone && hasTotal) {
        const shownDone = Math.min(doneNum, totalNum);
        bytesEl.textContent = `${formatTransferBytes(shownDone)} / ${formatTransferBytes(totalNum)}`;

        // Si cambió el tamaño total (nueva fase/archivo), reiniciamos la ventana de velocidad.
        if (Math.abs(totalNum - lastTotalBytes) > 1024 || shownDone < speedStartBytes) {
          resetSpeedWindow(shownDone, totalNum);
        }
        const elapsedSec = (nowMs() - speedStartMs) / 1000;
        if (elapsedSec >= 0.25 && shownDone > speedStartBytes) {
          const inst = (shownDone - speedStartBytes) / elapsedSec;
          lastSpeedBps = lastSpeedBps > 0 ? lastSpeedBps * 0.4 + inst * 0.6 : inst;
        }
        const speedText = formatTransferSpeed(lastSpeedBps);
        const remaining = lastSpeedBps > 0 && shownDone < totalNum ? (totalNum - shownDone) / lastSpeedBps : 0;
        const etaText = formatTransferEta(remaining);
        speedEl.textContent = speedText ? (etaText ? `${speedText} · ${etaText}` : speedText) : '';
      } else if (hasDone && doneNum > 0) {
        bytesEl.textContent = formatTransferBytes(doneNum);
        speedEl.textContent = '';
      }
    };

    const controller = {
      update: applyUpdate,
      setForcePct(pct, extra = {}) {
        if (closed) return;
        applyUpdate({ ...extra, pct, allowDecrease: true });
      },
      beginStage(nextLabel, { doneBytes = 0, totalBytes = 0, pct = 0, title: nextTitle } = {}) {
        if (closed) return;
        applyUpdate({
          title: nextTitle,
          label: nextLabel,
          doneBytes,
          totalBytes,
          pct,
          reset: true,
        });
      },
      setPhase(start, end, phaseLabel) {
        const s = Math.max(0, Math.min(100, Number(start) || 0));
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
        fill.style.width = '100%';
        pctBadge.textContent = '100%';
        labelEl.textContent = String(doneLabel);
        speedEl.textContent = '';
      },
      fail(errMsg = 'Ocurrió un error') {
        if (closed) return;
        fill.style.background = 'linear-gradient(90deg,#ef4444,#f87171)';
        pctBadge.style.color = '#f87171';
        labelEl.textContent = String(errMsg);
        speedEl.textContent = '';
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
    if (_suppressNativeCount > 0) return;

    const { kind = 'save', name = '', done = 0, total = 0, pct = null } = info;
    const computedPct = pct != null ? clampPct(pct) : (total > 0 ? clampPct((done / total) * 100) : 0);
    const labelMap = {
      download: name ? `Guardando en Descargas: ${name}` : 'Guardando en Descargas…',
      read: name ? `Leyendo del dispositivo: ${name}` : 'Leyendo archivo…',
      write: name ? `Escribiendo en carpeta: ${name}` : 'Guardando archivo…',
      save: name ? `Guardando: ${name}` : 'Guardando archivo…',
    };
    const label = labelMap[kind] || labelMap.save;

    if (_activeController && _activeController.isOpen()) {
      // Si ya hay un overlay abierto, mostramos el progreso REAL en bytes sin quedarnos clavados en 100%.
      const allowDecrease = kind === 'download' || kind === 'write' || kind === 'read';
      const isDone = total > 0 && done >= total;
      _activeController.update({
        pct: total > 0 ? computedPct : undefined,
        label: isDone && kind === 'read' ? 'Archivo leído' : label,
        doneBytes: done,
        totalBytes: total,
        allowDecrease: allowDecrease && total > 0 && done < total,
      });
      if ((kind === 'download' || kind === 'write' || kind === 'read') && isDone) {
        if (_nativeCloseTimer) clearTimeout(_nativeCloseTimer);
        const targetCtrl = _activeController;
        _nativeCloseTimer = setTimeout(() => {
          if (targetCtrl && targetCtrl.isOpen() && targetCtrl.getPct() >= 100) {
            targetCtrl.close();
          }
        }, 380);
      }
      return;
    }

    // Si hay una ventana de vinculación de carpeta abierta, no la tapamos con otro overlay.
    if (typeof document !== 'undefined' && document.getElementById('m3d-sync-progress')) {
      try {
        window.__made3dSyncNativeProgress?.({ kind, name, done, total, pct: computedPct });
      } catch (_) {}
      return;
    }

    if (kind === 'download' || kind === 'write' || kind === 'read') {
      const ctrl = openTransferProgress({
        title: kind === 'read' ? 'Leyendo archivo' : 'Guardando exportación',
        label,
        initialPct: computedPct,
        note: 'Transfiriendo datos en el dispositivo…',
      });
      ctrl.update({ pct: computedPct, label, doneBytes: done, totalBytes: total, allowDecrease: true });
      if (total > 0 && done >= total) {
        ctrl.complete(kind === 'read' ? 'Archivo leído' : `Guardado: ${name || 'archivo'}`);
        ctrl.closeLater(480);
      }
    }
  };
}

// Auto-instalar al importar el módulo en navegador
installNativeTransferProgressHook();
