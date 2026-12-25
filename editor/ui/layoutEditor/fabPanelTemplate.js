import { escapeHtml } from '../../dom.js';
import { APP_WORKSPACES, RIG_SUBMODES, RIG_SUBMODE_LABELS } from '../layoutConfig.js';
import { SNAP_GRID_CELLS, WORKSPACE_SHORT_LABELS } from './constants.js';

export function buildFabPanelHtml({ profileName, modeLabel }) {
  const activeProfile = { name: profileName };
  return `
    <div class="le-fab-head" id="le-fab-head">
      <div class="le-fab-title-wrap">
        <strong id="le-fab-profile-title">${escapeHtml(activeProfile.name)}</strong>
        <small id="le-fab-subtitle">Editor · ${modeLabel} · Modo Objeto</small>
      </div>
      <div class="le-fab-head-actions">
        <button type="button" id="le-editor-undo" class="le-head-icon-btn" title="Deshacer edición (Ctrl+Z)" aria-label="Deshacer edición" disabled>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 14L4 9l5-5" />
            <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
          </svg>
        </button>
        <button type="button" id="le-editor-redo" class="le-head-icon-btn" title="Rehacer edición (Ctrl+Y)" aria-label="Rehacer edición" disabled>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M15 14l5-5-5-5" />
            <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
          </svg>
        </button>
        <button type="button" id="le-fab-close" class="xyz-panel-close" aria-label="Cerrar menú">×</button>
      </div>
    </div>

    <div class="le-fab-mode-strip">
      <div class="le-fab-mode-row" role="group" aria-label="Modo de trabajo">
        ${APP_WORKSPACES.map(
          (ws) =>
            `<button type="button" class="le-mode-pill${ws === 'pose' ? ' is-active' : ''}" data-le-switch-mode="${ws}">${WORKSPACE_SHORT_LABELS[ws]}</button>`
        ).join('')}
      </div>
      <div class="le-fab-submode-row" id="le-fab-rig-subs" hidden role="group" aria-label="Submodo de esqueleto">
        ${RIG_SUBMODES.map(
          (sub) =>
            `<button type="button" class="le-sub-pill${sub === 'fk' ? ' is-active' : ''}" data-le-rig-sub="${sub}">${RIG_SUBMODE_LABELS[sub]}</button>`
        ).join('')}
      </div>
    </div>

    <div class="le-fab-tabs" role="tablist" aria-label="Secciones del editor">
      <button type="button" role="tab" class="le-fab-tab is-active" data-le-tab="botones" aria-selected="true">Botones</button>
      <button type="button" role="tab" class="le-fab-tab" data-le-tab="posicion" aria-selected="false">Posición</button>
      <button type="button" role="tab" class="le-fab-tab" data-le-tab="preferencias" aria-selected="false">Preferencias</button>
    </div>

    <div class="le-fab-scroll" id="le-fab-scroll">
      <!-- ==================== TAB 1: BOTONES ==================== -->
      <div class="le-tab-pane" data-le-pane="botones">
        <!-- POSE SCOPE -->
        <div class="le-scope-block" data-le-scope="pose">
          <div class="le-fab-sec">
            <div class="le-sec-head">
              <span>Botón seleccionado</span>
              <span id="le-selected-badge" class="le-badge">Ninguno</span>
            </div>
            <select id="le-item-select" class="le-select" aria-label="Elegir botón a editar"></select>
            <div id="le-item-editor" class="le-item-editor" hidden>
              <div class="le-field-row">
                <span>Tamaño</span>
                <strong id="le-scale-val">100%</strong>
              </div>
              <input type="range" id="le-scale-range" min="0.65" max="1.55" step="0.05" value="1" />

              <div class="le-field-row">
                <span id="le-length-label">Largo ↔ (horizontal)</span>
                <strong id="le-length-val">100%</strong>
              </div>
              <input type="range" id="le-length-range" min="0.7" max="2.2" step="0.05" value="1" />

              <div class="le-field-row">
                <span>Opacidad</span>
                <strong id="le-opacity-val">100%</strong>
              </div>
              <input type="range" id="le-opacity-range" min="0.25" max="1" step="0.05" value="1" />
            </div>
            <p id="le-item-empty-hint" class="le-empty-hint">
              Toca o mantén pulsado un botón (o elígelo arriba) para ajustar su tamaño, largo según la barra y opacidad.
            </p>
          </div>

          <div class="le-fab-sec">
            <div class="le-sec-head">
              <span>Barra / Contenedor</span>
              <span id="le-container-orient-badge" class="le-badge">Horizontal</span>
            </div>
            <select id="le-container-select" class="le-select" aria-label="Elegir barra o contenedor"></select>
            <div class="le-field-row">
              <span>Tamaño de la barra</span>
              <strong id="le-bar-scale-val">100%</strong>
            </div>
            <input type="range" id="le-bar-scale-range" min="0.75" max="1.35" step="0.05" value="1" />
            <div id="le-dock-collapse-wrap" class="le-item-editor">
              <div class="le-field-row">
                <span>Menú contraíble</span>
                <strong id="le-dock-collapse-state">No</strong>
              </div>
              <div class="le-seg-row" role="group" aria-label="Contraer barra del Gizmo">
                <button type="button" class="le-seg-btn" data-le-dock-collapsible="auto">Auto</button>
                <button type="button" class="le-seg-btn" data-le-dock-collapsible="on">Siempre</button>
                <button type="button" class="le-seg-btn" data-le-dock-collapsible="off">No</button>
              </div>
              <label class="le-check-row" id="le-dock-collapsed-row">
                <input type="checkbox" id="le-dock-collapsed" />
                <span>Iniciar contraído</span>
              </label>
            </div>
            <div class="le-item-actions">
              <span class="le-inline-note">Escala la barra sin deformar sus botones</span>
              <button type="button" id="le-container-reset" class="le-mini-btn">Restablecer barra</button>
            </div>
          </div>
        </div>

        <!-- MODE STUDIO SCOPE -->
        <div class="le-scope-block" data-le-scope="mode" hidden>
          <div class="le-fab-sec" id="le-mode-item-sec">
            <div class="le-sec-head">
              <span>Control del modo</span>
              <span id="le-mode-selected-badge" class="le-badge">Ninguno</span>
            </div>
            <select id="le-mode-item-select" class="le-select" aria-label="Elegir control del modo"></select>
            <div id="le-mode-item-editor" class="le-item-editor" hidden>
              <div class="le-field-row">
                <span>Tamaño</span>
                <strong id="le-mode-scale-val">100%</strong>
              </div>
              <input type="range" id="le-mode-scale-range" min="0.65" max="1.55" step="0.05" value="1" />

              <div class="le-field-row">
                <span id="le-mode-length-label">Largo del control</span>
                <strong id="le-mode-length-val">100%</strong>
              </div>
              <input type="range" id="le-mode-length-range" min="0.7" max="2.2" step="0.05" value="1" />

              <div class="le-field-row">
                <span>Opacidad</span>
                <strong id="le-mode-opacity-val">100%</strong>
              </div>
              <input type="range" id="le-mode-opacity-range" min="0.25" max="1" step="0.05" value="1" />
            </div>
            <p id="le-mode-item-empty-hint" class="le-empty-hint">
              Toca cualquier botón o deslizador en pantalla (o elígelo arriba) para personalizar su tamaño y opacidad.
            </p>
          </div>

          <div class="le-fab-sec">
            <div class="le-sec-head">
              <span>Barra / Widget del modo</span>
              <span id="le-mode-bar-orient-badge" class="le-badge">Vertical</span>
            </div>
            <select id="le-mode-bar-select" class="le-select" aria-label="Elegir barra o widget del modo"></select>

            <div id="le-mode-bar-orient-row" class="le-field-row">
              <span>Orientación</span>
              <div class="le-seg-row le-seg-2" role="group" aria-label="Orientación de la barra">
                <button type="button" class="le-seg-btn" data-le-mode-orient="vertical">Vertical</button>
                <button type="button" class="le-seg-btn" data-le-mode-orient="horizontal">Horizontal</button>
              </div>
            </div>

            <div class="le-field-row">
              <span>Tamaño de barra</span>
              <strong id="le-mode-bar-scale-val">100%</strong>
            </div>
            <input type="range" id="le-mode-bar-scale-range" min="0.7" max="1.35" step="0.05" value="1" />

            <div class="le-field-row">
              <span>Opacidad de barra</span>
              <strong id="le-mode-bar-opacity-val">100%</strong>
            </div>
            <input type="range" id="le-mode-bar-opacity-range" min="0.25" max="1" step="0.05" value="1" />

            <div id="le-mode-bar-collapse-wrap" class="le-item-editor">
              <div class="le-field-row">
                <span>Menú contraíble</span>
                <strong id="le-mode-bar-collapse-state">No</strong>
              </div>
              <div class="le-seg-row" role="group" aria-label="Contraer barra del modo">
                <button type="button" class="le-seg-btn" data-le-mode-collapsible="auto">Auto</button>
                <button type="button" class="le-seg-btn" data-le-mode-collapsible="on">Siempre</button>
                <button type="button" class="le-seg-btn" data-le-mode-collapsible="off">No</button>
              </div>
              <label class="le-check-row" id="le-mode-bar-collapsed-row">
                <input type="checkbox" id="le-mode-bar-collapsed" />
                <span>Iniciar contraído</span>
              </label>
            </div>

            <div class="le-item-actions">
              <span class="le-inline-note">Arrastra su pestaña o elígela arriba</span>
              <button type="button" id="le-mode-bar-reset" class="le-mini-btn">Restablecer barra</button>
            </div>
          </div>
        </div>
      </div>

      <!-- ==================== TAB 2: POSICIÓN ==================== -->
      <div class="le-tab-pane" data-le-pane="posicion" hidden>
        <!-- POSE SCOPE -->
        <div class="le-scope-block" data-le-scope="pose">
          <div class="le-fab-sec">
            <div class="le-sec-head">
              <span>Posición barra del Gizmo</span>
              <span id="le-dock-pos-badge" class="le-badge">Abajo · Centro</span>
            </div>
            <div class="le-pos-grid" id="le-pos-grid">
              ${SNAP_GRID_CELLS.map((cell) =>
                cell.pos
                  ? `<button type="button" class="le-pos-btn" data-le-dock-pos="${cell.pos}" title="${cell.label}">${cell.arrow}</button>`
                  : `<div class="le-pos-center" aria-hidden="true">${cell.arrow}</div>`
              ).join('')}
            </div>
          </div>

          <div class="le-fab-sec">
            <div class="le-sec-head">
              <span>Ubicar botón</span>
              <span id="le-pos-item-badge" class="le-badge">Ninguno</span>
            </div>
            <select id="le-item-select-pos" class="le-select" aria-label="Elegir botón para mover"></select>
            <div id="le-pos-item-controls" class="le-item-editor" hidden>
              <div class="le-field-row">
                <span>Mover a barra</span>
              </div>
              <div class="le-move-grid" id="le-move-grid">
                <button type="button" class="le-mini-btn" data-le-move-to="topbar-left">Sup. Izq</button>
                <button type="button" class="le-mini-btn" data-le-move-to="topbar-right">Sup. Der</button>
                <button type="button" class="le-mini-btn" data-le-move-to="bottom-dock">Gizmo</button>
                <button type="button" class="le-mini-btn" data-le-move-to="undo-redo-bar">Deshacer</button>
              </div>
              <div class="le-field-row">
                <span>Orden dentro de su barra</span>
              </div>
              <div class="le-order-row">
                <button type="button" id="le-order-prev" class="le-mini-btn">← Anterior</button>
                <button type="button" id="le-order-next" class="le-mini-btn">Siguiente →</button>
              </div>
            </div>
            <p id="le-pos-empty-hint" class="le-empty-hint">
              Elige un botón arriba o arrástralo directamente entre barras para reordenarlo.
            </p>
          </div>
        </div>

        <!-- MODE STUDIO SCOPE -->
        <div class="le-scope-block" data-le-scope="mode" hidden>
          <div class="le-fab-sec">
            <div class="le-sec-head">
              <span id="le-mode-pos-title">Anclaje en pantalla</span>
              <span id="le-mode-pos-badge" class="le-badge">Izquierda</span>
            </div>
            <select id="le-mode-bar-select-pos" class="le-select" aria-label="Elegir barra para ubicar"></select>
            <div class="le-pos-grid" id="le-mode-pos-grid">
              ${SNAP_GRID_CELLS.map((cell) =>
                cell.pos
                  ? `<button type="button" class="le-pos-btn" data-le-mode-bar-pos="${cell.pos}" title="${cell.label}">${cell.arrow}</button>`
                  : `<div class="le-pos-center" aria-hidden="true">${cell.arrow}</div>`
              ).join('')}
            </div>

            <div class="le-field-row">
              <span>Desplazar X</span>
              <strong id="le-mode-ox-val">0 px</strong>
            </div>
            <input type="range" id="le-mode-ox-range" min="-140" max="140" step="2" value="0" />

            <div class="le-field-row">
              <span>Desplazar Y</span>
              <strong id="le-mode-oy-val">0 px</strong>
            </div>
            <input type="range" id="le-mode-oy-range" min="-140" max="140" step="2" value="0" />

            <div class="le-item-actions">
              <button type="button" id="le-mode-flip-sides" class="le-mini-btn is-accent" title="Intercambia izquierda y derecha en 1 toque">Invertir lados ↔</button>
              <button type="button" id="le-mode-zero-offset" class="le-mini-btn">Centrar (0,0)</button>
            </div>
          </div>

          <div class="le-fab-sec">
            <div class="le-sec-head">
              <span>Orden dentro de la barra</span>
              <span id="le-mode-pos-item-badge" class="le-badge">Ninguno</span>
            </div>
            <select id="le-mode-item-select-pos" class="le-select" aria-label="Elegir control para ordenar"></select>
            <div id="le-mode-pos-item-controls" class="le-item-editor" hidden>
              <div class="le-order-row">
                <button type="button" id="le-mode-order-prev" class="le-mini-btn">← Anterior</button>
                <button type="button" id="le-mode-order-next" class="le-mini-btn">Siguiente →</button>
              </div>
              <p id="le-mode-order-note" class="le-empty-hint"></p>
            </div>
            <p id="le-mode-pos-empty-hint" class="le-empty-hint">
              También puedes arrastrar directamente cualquier botón dentro de su barra para cambiar su orden.
            </p>
          </div>
        </div>
      </div>

      <!-- ==================== TAB 3: PREFERENCIAS ==================== -->
      <div class="le-tab-pane" data-le-pane="preferencias" hidden>
        <!-- POSE SCOPE -->
        <div class="le-scope-block" data-le-scope="pose">
          <div class="le-fab-sec">
            <div class="le-sec-head">
              <span>Nombre y visibilidad</span>
              <span id="le-pref-item-badge" class="le-badge">Ninguno</span>
            </div>
            <select id="le-item-select-pref" class="le-select" aria-label="Elegir botón para preferencias"></select>
            <div id="le-pref-item-controls" class="le-item-editor" hidden>
              <div class="le-field-row">
                <span>Nombre en el botón</span>
              </div>
              <div class="le-seg-row" id="le-label-seg" role="group" aria-label="Nombre del botón">
                <button type="button" class="le-seg-btn" data-le-label-mode="show">Mostrar</button>
                <button type="button" class="le-seg-btn" data-le-label-mode="auto">Auto</button>
                <button type="button" class="le-seg-btn" data-le-label-mode="hide">Ocultar</button>
              </div>
              <p class="le-empty-hint">
                El texto se ajusta automáticamente para caber dentro de la barra donde esté el botón.
              </p>
              <div class="le-item-actions">
                <label class="le-check-row">
                  <input type="checkbox" id="le-item-hidden" />
                  <span>Ocultar botón</span>
                </label>
                <button type="button" id="le-item-reset" class="le-mini-btn">Restablecer botón</button>
              </div>
            </div>
            <p id="le-pref-empty-hint" class="le-empty-hint">
              Selecciona un botón arriba para activar o desactivar su nombre, ocultarlo o restablecerlo.
            </p>
          </div>
        </div>

        <!-- MODE STUDIO SCOPE -->
        <div class="le-scope-block" data-le-scope="mode" hidden>
          <div class="le-fab-sec">
            <div class="le-sec-head">
              <span>Control del modo</span>
              <span id="le-mode-pref-item-badge" class="le-badge">Ninguno</span>
            </div>
            <select id="le-mode-item-select-pref" class="le-select" aria-label="Elegir control para preferencias"></select>
            <div id="le-mode-pref-item-controls" class="le-item-editor" hidden>
              <div id="le-mode-label-wrap">
                <div class="le-field-row">
                  <span>Nombre en el botón</span>
                </div>
                <div class="le-seg-row" id="le-mode-label-seg" role="group" aria-label="Nombre del control">
                  <button type="button" class="le-seg-btn" data-le-mode-label-mode="show">Mostrar</button>
                  <button type="button" class="le-seg-btn" data-le-mode-label-mode="auto">Auto</button>
                  <button type="button" class="le-seg-btn" data-le-mode-label-mode="hide">Ocultar</button>
                </div>
              </div>
              <div class="le-item-actions">
                <label class="le-check-row">
                  <input type="checkbox" id="le-mode-item-hidden" />
                  <span>Ocultar control</span>
                </label>
                <button type="button" id="le-mode-item-reset" class="le-mini-btn">Restablecer control</button>
              </div>
            </div>
            <p id="le-mode-pref-empty-hint" class="le-empty-hint">
              Elige un botón o slider arriba para ocultar su texto, ocultarlo o restablecerlo.
            </p>
          </div>

          <div class="le-fab-sec" id="le-mode-bar-hide-sec" hidden>
            <div class="le-sec-head">
              <span>Visibilidad del widget</span>
              <span id="le-mode-bar-hide-badge" class="le-badge">Visible</span>
            </div>
            <label class="le-check-row">
              <input type="checkbox" id="le-mode-bar-hidden" />
              <span id="le-mode-bar-hidden-label">Ocultar widget en este modo</span>
            </label>
          </div>
        </div>

        <div class="le-fab-sec">
          <div class="le-sec-head">
            <span>Restablecer</span>
          </div>
          <button type="button" id="le-reset-current-mode" class="le-action-btn" hidden>Restablecer este modo</button>
          <button type="button" id="le-reset-all" class="le-action-btn is-danger">Restablecer todo</button>
        </div>
      </div>
    </div>

    <div class="le-fab-foot">
      <button type="button" id="le-exit-editor" class="le-action-btn is-primary">Salir de editar</button>
    </div>
  `;
}
