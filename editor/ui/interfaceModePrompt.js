import {
  DEFAULT_INTERFACE_MODE,
  INTERFACE_MODES,
  applyInterfaceModeToDocument,
  hasChosenInterfaceMode,
  markInterfaceModeChosen,
  normalizeInterfaceMode,
} from './interfaceModePreferences.js';

const STYLE_ID = 'made3d-ifmode-prompt-styles';
const MODAL_ID = 'm3d-ifmode-welcome-modal';

let _styleInjected = false;
let _modalEl = null;

function isPreloadSearch(win = typeof window !== 'undefined' ? window : null) {
  try {
    return new URLSearchParams(win?.location?.search || '').get('made3d_preload') === '1';
  } catch (_) {
    return false;
  }
}

function injectStyles(doc = document) {
  if (_styleInjected || !doc?.head || typeof doc.createElement !== 'function') return;
  if (doc.getElementById?.(STYLE_ID)) {
    _styleInjected = true;
    return;
  }
  _styleInjected = true;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .m3d-ifmode-modal {
      position: fixed;
      inset: 0;
      z-index: 220;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: calc(16px + var(--safe-top, 0px)) calc(16px + var(--safe-right, 0px)) calc(16px + var(--safe-bottom, 0px)) calc(16px + var(--safe-left, 0px));
      background: var(--ui-scrim);
      backdrop-filter: var(--ui-backdrop);
      -webkit-backdrop-filter: var(--ui-backdrop);
      font-family: var(--font, -apple-system, BlinkMacSystemFont, sans-serif);
    }
    .m3d-ifmode-modal[hidden] {
      display: none;
    }
    .m3d-ifmode-card {
      width: 100%;
      max-width: min(640px, calc(var(--app-vw, 100vw) - 24px - var(--safe-left, 0px) - var(--safe-right, 0px)));
      max-height: calc(var(--app-vh, 100vh) - 24px - var(--safe-top, 0px) - var(--safe-bottom, 0px));
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 20px 20px 18px;
      border-radius: var(--ui-r-panel);
      background: var(--ui-panel-bg);
      border: 1px solid var(--ui-border-strong);
      box-shadow: var(--ui-highlight), var(--ui-shadow);
      backdrop-filter: var(--ui-backdrop);
      -webkit-backdrop-filter: var(--ui-backdrop);
      color: var(--text, #eef0f4);
      text-align: center;
    }
    .m3d-ifmode-head {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .m3d-ifmode-title {
      margin: 0;
      font-family: var(--font-display, var(--font, sans-serif));
      font-size: 19px;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: var(--text, #eef0f4);
      line-height: 1.2;
    }
    .m3d-ifmode-sub {
      margin: 0;
      font-size: 13px;
      line-height: 1.4;
      color: var(--text-dim, #a6adb9);
    }
    .m3d-ifmode-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      text-align: left;
    }
    .m3d-ifmode-opt {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 9px;
      border-radius: var(--radius-md, 10px);
      border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
      background: var(--ui-surface-subtle);
      color: inherit;
      cursor: pointer;
      font-family: inherit;
      transition: transform 130ms ease, border-color 140ms ease, background 140ms ease, box-shadow 140ms ease;
    }
    .m3d-ifmode-opt:hover {
      background: var(--ui-surface-hover);
      border-color: var(--ui-border-strong);
    }
    .m3d-ifmode-opt:active {
      transform: scale(0.985);
    }
    .m3d-ifmode-opt.is-selected {
      border-color: var(--accent, #4772b3);
      background: color-mix(in srgb, var(--accent, #4772b3) 14%, transparent);
      box-shadow: 0 0 0 1px var(--accent, #4772b3);
    }
    .m3d-ifmode-opt .ifmode-preview {
      height: 68px;
    }
    .m3d-ifmode-opt-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .m3d-ifmode-opt-head strong {
      font-size: 13.5px;
      font-weight: 700;
      color: var(--text, #eef0f4);
    }
    .m3d-ifmode-opt small {
      display: block;
      font-size: 11.5px;
      line-height: 1.35;
      color: var(--text-dim, #a6adb9);
    }
    .m3d-ifmode-opt-check {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: var(--accent, #4772b3);
      color: var(--accent-contrast, #ffffff);
      opacity: 0;
      transform: scale(0.75);
      transition: opacity 140ms ease, transform 140ms ease;
      flex: 0 0 auto;
    }
    .m3d-ifmode-opt-check svg {
      width: 11px;
      height: 11px;
    }
    .m3d-ifmode-opt.is-selected .m3d-ifmode-opt-check {
      opacity: 1;
      transform: scale(1);
    }
    .m3d-ifmode-foot {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      margin-top: 2px;
    }
    .m3d-ifmode-confirm {
      min-width: 180px;
      height: 38px;
      padding: 0 20px;
      border: 1px solid var(--accent-border, var(--accent, #4772b3));
      border-radius: var(--radius-sm, 8px);
      background: var(--accent, #4772b3);
      color: var(--accent-contrast, #ffffff);
      font: 600 13px/1 var(--font, sans-serif);
      cursor: pointer;
      transition: filter 140ms ease, transform 120ms ease;
    }
    .m3d-ifmode-confirm:hover {
      filter: brightness(1.08);
    }
    .m3d-ifmode-confirm:active {
      transform: scale(0.97);
    }
    @media (max-width: 560px) {
      .m3d-ifmode-card {
        padding: 16px 14px 14px;
      }
      .m3d-ifmode-grid {
        grid-template-columns: 1fr;
      }
      .m3d-ifmode-opt {
        flex-direction: row;
        align-items: center;
        gap: 11px;
      }
      .m3d-ifmode-opt .ifmode-preview {
        width: 82px;
        height: 54px;
        flex: 0 0 82px;
      }
      .m3d-ifmode-confirm {
        width: 100%;
      }
    }
  `;
  doc.head.appendChild(style);
}

export function ensureInitialInterfaceModePrompt({
  onSelect = null,
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
  force = false,
} = {}) {
  if (!doc?.body || !win || isPreloadSearch(win)) return null;
  if (!force && hasChosenInterfaceMode(storage)) return null;

  const existing = doc.getElementById?.(MODAL_ID);
  if (existing && !existing.hidden) {
    _modalEl = existing;
    return existing;
  }

  injectStyles(doc);

  let selectedMode = DEFAULT_INTERFACE_MODE;
  applyInterfaceModeToDocument(selectedMode, doc);

  const modal = doc.createElement('div');
  modal.id = MODAL_ID;
  modal.className = 'm3d-ifmode-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'm3d-ifmode-welcome-title');

  const cardsHtml = INTERFACE_MODES.map((mode) => {
    const isSel = mode.id === selectedMode;
    return `
      <button
        type="button"
        class="m3d-ifmode-opt${isSel ? ' is-selected' : ''}"
        role="radio"
        aria-checked="${isSel ? 'true' : 'false'}"
        data-welcome-ifmode="${mode.id}"
      >
        <span class="ifmode-preview is-${mode.id}" aria-hidden="true">
          <span class="ifmode-prev-bar"><i></i><i></i><i class="is-accent"></i></span>
          <span class="ifmode-prev-body"><span class="ifmode-prev-stage"></span><span class="ifmode-prev-side"></span></span>
        </span>
        <span class="ifmode-copy">
          <span class="m3d-ifmode-opt-head">
            <strong>${mode.label}</strong>
            <span class="m3d-ifmode-opt-check" aria-hidden="true">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="3 8.5 6.5 12 13 4.5" /></svg>
            </span>
          </span>
          <small>${mode.description}</small>
        </span>
      </button>
    `;
  }).join('');

  modal.innerHTML = `
    <div class="m3d-ifmode-card">
      <div class="m3d-ifmode-head">
        <h2 id="m3d-ifmode-welcome-title" class="m3d-ifmode-title">¿Qué tema prefieres usar?</h2>
        <p class="m3d-ifmode-sub">Puedes probarlos ahora mismo en vivo y cambiarlo cuando quieras en Configuración.</p>
      </div>
      <div class="m3d-ifmode-grid" role="radiogroup" aria-label="Elegir tema de interfaz">
        ${cardsHtml}
      </div>
      <div class="m3d-ifmode-foot">
        <button type="button" class="m3d-ifmode-confirm" id="btn-welcome-ifmode-confirm">Usar tema Clásico</button>
      </div>
    </div>
  `;

  const confirmBtn = modal.querySelector('#btn-welcome-ifmode-confirm');
  const optionButtons = Array.from(modal.querySelectorAll('[data-welcome-ifmode]'));

  const syncSelection = (modeId) => {
    selectedMode = normalizeInterfaceMode(modeId);
    applyInterfaceModeToDocument(selectedMode, doc);
    for (const btn of optionButtons) {
      const active = btn.dataset.welcomeIfmode === selectedMode;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    }
    const info = INTERFACE_MODES.find((m) => m.id === selectedMode) || INTERFACE_MODES[0];
    if (confirmBtn) {
      confirmBtn.textContent = `Usar tema ${info.shortLabel}`;
    }
  };

  for (const btn of optionButtons) {
    btn.addEventListener('click', () => {
      syncSelection(btn.dataset.welcomeIfmode);
    });
  }

  const finishChoice = () => {
    const chosen = markInterfaceModeChosen(selectedMode, storage);
    applyInterfaceModeToDocument(chosen, doc);
    try {
      win.dispatchEvent(new CustomEvent('made3d:interfacemodechange', { detail: { mode: chosen } }));
    } catch (_) {
      /* ignore */
    }
    modal.remove?.();
    if (_modalEl === modal) _modalEl = null;
    try {
      onSelect?.(chosen);
    } catch (_) {
      /* ignore */
    }
  };

  confirmBtn?.addEventListener('click', finishChoice);

  doc.body.appendChild(modal);
  _modalEl = modal;
  return modal;
}
