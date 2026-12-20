// Lazy-mounted Compositor Node Editor panel matching the Shaders mode visual language.

export const COMPOSITOR_RESTORE_PILL_HTML = `
          <button type="button" id="btn-comp-restore-panel" class="shader-restore-pill is-restore-nodes" title="Volver a mostrar editor de nodos del compositor" hidden>⇄ Volver Nodos</button>
`;

export const COMPOSITOR_EDITOR_HTML = `
        <div id="comp-split-resizer" class="shader-split-resizer" role="separator" aria-label="Redimensionar paneles del compositor" hidden>
          <span class="shader-split-grip" aria-hidden="true"></span>
        </div>

        <section id="comp-editor-panel" class="shader-editor-panel" aria-label="Editor de Compositor por nodos" hidden>
          <div id="comp-topbar" class="shader-topbar">
            <div class="shader-topbar-group shader-topbar-left">
              <span class="shader-active-label is-static">Compositor</span>
              <button type="button" id="btn-comp-use-nodes" class="shader-btn is-active" title="Activar o desactivar salida del Compositor en el visor">Usar nodos</button>
              <button type="button" id="btn-comp-viewer" class="shader-btn" title="Alternar vista entre salida Composite y nodo Viewer">Viewer</button>
            </div>
            <div class="shader-topbar-group shader-topbar-actions">
              <button type="button" id="btn-comp-toggle-preview" class="shader-btn is-active" title="Mostrar u ocultar vista previa 3D">3D</button>
              <button type="button" id="btn-comp-swap-sides" class="shader-btn" title="Intercambiar lado de la vista 3D y nodos">⇄ Mover</button>
              <button type="button" id="btn-comp-toggle-panel" class="shader-btn is-active" title="Ocultar editor de nodos para ver 3D completo">Nodos</button>
            </div>
          </div>

          <div class="shader-subbar">
            <div class="shader-topbar-group">
              <button type="button" id="btn-comp-add-node" class="shader-btn is-primary" title="Agregar nodo al compositor">+ Nodo</button>
              <button type="button" id="btn-comp-templates" class="shader-btn" title="Cargar un preset listo de compositor">Plantillas</button>
              <button type="button" id="btn-comp-undo" class="shader-btn is-icon" title="Deshacer cambio (Ctrl+Z)" aria-label="Deshacer" disabled>↶</button>
              <button type="button" id="btn-comp-redo" class="shader-btn is-icon" title="Rehacer cambio (Ctrl+Y)" aria-label="Rehacer" disabled>↷</button>
              <button type="button" id="btn-comp-del-node" class="shader-btn is-danger" title="Eliminar nodo o cable seleccionado" disabled>Quitar</button>
              <div class="shader-zoom-group" role="group" aria-label="Zoom de nodos del compositor">
                <button type="button" id="btn-comp-zoom-out" class="shader-btn is-icon" title="Alejar nodos">−</button>
                <button type="button" id="btn-comp-fit" class="shader-btn" title="Centrar y ajustar grafo">Centrar</button>
                <button type="button" id="btn-comp-zoom-in" class="shader-btn is-icon" title="Acercar nodos">+</button>
              </div>
            </div>
            <div class="shader-topbar-group shader-topbar-actions">
              <button type="button" id="btn-comp-keyframe" class="shader-btn" title="Guardar o quitar keyframe del nodo seleccionado en el tiempo actual de la línea de tiempo">◆ Key</button>
              <span id="comp-status-badge" class="shader-status-pill">0n</span>
              <button type="button" id="btn-comp-reset" class="shader-btn" title="Restablecer al grafo cinematográfico base">Base</button>
            </div>
          </div>

          <div class="sn-stage-wrap">
            <div id="compositor-node-stage" class="sn-stage" aria-label="Lienzo de nodos del compositor"></div>

            <button type="button" id="btn-comp-restore-preview" class="shader-restore-pill is-restore-3d" title="Volver a mostrar vista previa 3D" hidden>⇄ Volver 3D</button>

            <div id="pop-comp-add-node" class="sn-popover" hidden>
              <div class="sn-popover-head" data-drag-popover="comp-add-node" title="Arrastra para mover este panel">
                <span class="sn-popover-drag-title">Añadir nodo</span>
                <button type="button" class="sn-popover-close" aria-label="Cerrar panel">×</button>
              </div>
              <input type="search" id="comp-add-search" class="sn-picker-search" placeholder="Buscar nodo (Glare, Viñeta, Grano, Blur...)" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" writingsuggestions="false" />
              <div id="comp-add-node-list" class="sn-picker-scroll"></div>
            </div>

            <div id="pop-comp-templates" class="sn-popover sn-popover-right" hidden>
              <div class="sn-popover-head" data-drag-popover="comp-templates" title="Arrastra para mover este panel">
                <span class="sn-popover-drag-title">Plantillas de Compositor</span>
                <button type="button" class="sn-popover-close" aria-label="Cerrar panel">×</button>
              </div>
              <div class="comp-preset-save-row">
                <input type="text" id="comp-preset-name-input" class="sn-picker-search" placeholder="Nombre de tu preset..." maxlength="36" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
                <button type="button" id="btn-comp-save-preset" class="shader-btn is-primary" title="Guardar look actual como preset personal">Guardar</button>
              </div>
              <div id="comp-templates-list" class="sn-picker-scroll"></div>
            </div>
          </div>
        </section>
`;
