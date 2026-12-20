// Auto-extracted from studio.html for on-demand UI mounting.

export const EDIT_MODE_HTML = `
          <!-- ========================== MODO EDICIÓN: BARRA SUPERIOR (3 CUBOS) ========================== -->
          <div id="edit-sel-bar" class="edit-sel-bar" role="toolbar" aria-label="Modo de selección de malla" hidden>
            <button type="button" class="cube-mode-btn is-active" data-edit-sel="face" title="Seleccionar Caras (3)">
              <svg viewBox="0 0 28 28" fill="none">
                <polygon points="14,3 24,8.5 14,14 4,8.5" fill="var(--accent, #f59e0b)" fill-opacity="0.82" stroke="var(--accent-ink, #fde68a)" stroke-width="1.4" />
                <polygon points="4,8.5 14,14 14,25 4,19.5" fill="rgba(255,255,255,0.06)" stroke="#9ca3af" stroke-width="1.3" />
                <polygon points="24,8.5 14,14 14,25 24,19.5" fill="rgba(255,255,255,0.04)" stroke="#9ca3af" stroke-width="1.3" />
              </svg>
            </button>
            <button type="button" class="cube-mode-btn" data-edit-sel="edge" title="Seleccionar Aristas (2)">
              <svg viewBox="0 0 28 28" fill="none">
                <polygon points="14,3 24,8.5 14,14 4,8.5" fill="rgba(255,255,255,0.04)" stroke="#71717a" stroke-width="1.2" />
                <polygon points="4,8.5 14,14 14,25 4,19.5" fill="rgba(255,255,255,0.04)" stroke="#71717a" stroke-width="1.2" />
                <polygon points="24,8.5 14,14 14,25 24,19.5" fill="rgba(255,255,255,0.04)" stroke="#71717a" stroke-width="1.2" />
                <line x1="14" y1="14" x2="14" y2="25" stroke="#facc15" stroke-width="2.8" stroke-linecap="round" />
                <line x1="4" y1="8.5" x2="14" y2="14" stroke="var(--accent, #f59e0b)" stroke-width="2.4" stroke-linecap="round" />
              </svg>
            </button>
            <button type="button" class="cube-mode-btn" data-edit-sel="vertex" title="Seleccionar Vértices (1)">
              <svg viewBox="0 0 28 28" fill="none">
                <polygon points="14,3 24,8.5 14,14 4,8.5" fill="rgba(255,255,255,0.04)" stroke="#71717a" stroke-width="1.2" />
                <polygon points="4,8.5 14,14 14,25 4,19.5" fill="rgba(255,255,255,0.04)" stroke="#71717a" stroke-width="1.2" />
                <polygon points="24,8.5 14,14 14,25 24,19.5" fill="rgba(255,255,255,0.04)" stroke="#71717a" stroke-width="1.2" />
                <circle cx="14" cy="14" r="3.4" fill="#facc15" stroke="#18181b" stroke-width="1.2" />
              </svg>
            </button>
          </div>

          <!-- ========================== MODO EDICIÓN: DOCK INFERIOR FIJO ========================== -->
          <div id="edit-tool-bar" class="float-bar float-bar-left" role="toolbar" aria-label="Herramientas de edición de malla" hidden>
            <!-- 1. Extruir (2x tap -> distancia) -->
            <div class="tool-slot">
              <button type="button" id="btn-edit-extrude" class="tool-cube-btn" title="Extruir selección (2× clic para ajustar distancia)">
                <svg viewBox="0 0 28 28" fill="none">
                  <path d="M6 12l8-4 8 4v8l-8 4-8-4v-8z" stroke="#9ca3af" stroke-width="1.3" fill="rgba(255,255,255,0.04)" />
                  <path d="M9 9V4l5-2.2L19 4v5" stroke="var(--accent, #f59e0b)" stroke-width="1.6" fill="var(--accent-soft, rgba(245,158,11,0.22))" />
                  <path d="M14 2v9" stroke="var(--accent-ink, #fde68a)" stroke-width="1.4" />
                </svg>
                <span class="tool-mini-label">Extruir</span>
              </button>
            </div>

            <!-- 2. Dividir (Toggle + sub-botones Línea, 360° y Trazo inline) -->
            <div id="cut-tool-slot" class="tool-slot">
              <button type="button" id="btn-edit-cut-toggle" class="tool-cube-btn" title="Activar/desactivar división de caras (K)">
                <svg viewBox="0 0 28 28" fill="none">
                  <polygon points="14,3 23,8 23,19 14,24 5,19 5,8" stroke="#9ca3af" stroke-width="1.3" fill="rgba(255,255,255,0.04)" />
                  <line x1="5" y1="13.5" x2="23" y2="13.5" stroke="var(--accent, #f59e0b)" stroke-width="2" stroke-dasharray="3 2" />
                </svg>
                <span class="tool-mini-label">Dividir</span>
              </button>
              <div id="edit-cut-subbar" class="cut-subbar" hidden>
                <button type="button" class="tool-cube-btn is-sub" data-edit-cut-mode="knife" title="Dividir trazando línea libre (Cuchillo)">
                  <svg viewBox="0 0 28 28" fill="none">
                    <polygon points="14,3 23,8 23,19 14,24 5,19 5,8" stroke="#9ca3af" stroke-width="1.2" fill="rgba(255,255,255,0.04)" />
                    <path d="M6.5 11.5C10 8.5 16 14 21.5 9.5" stroke="#facc15" stroke-width="2.1" stroke-linecap="round" />
                  </svg>
                  <span class="tool-mini-label">Línea</span>
                </button>
                <button type="button" class="tool-cube-btn is-sub" data-edit-cut-mode="loop" title="División completa 360° alrededor (Bucle)">
                  <svg viewBox="0 0 28 28" fill="none">
                    <polygon points="14,3 23,8 23,19 14,24 5,19 5,8" stroke="#9ca3af" stroke-width="1.2" fill="rgba(255,255,255,0.04)" />
                    <path d="M5 13.5L14 18.5L23 13.5" stroke="#38bdf8" stroke-width="2.1" stroke-linejoin="round" />
                    <path d="M5 13.5L14 8.5L23 13.5" stroke="#38bdf8" stroke-width="1.3" stroke-dasharray="2.5 2" />
                  </svg>
                  <span class="tool-mini-label">360°</span>
                </button>
                <button type="button" class="tool-cube-btn is-sub" data-edit-cut-mode="scissors" title="Trazo: coloca 2 puntos en aristas o vértices (con imán) para cortar limpio">
                  <svg viewBox="0 0 28 28" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="7" cy="21" r="3" fill="rgba(52,211,153,0.28)" />
                    <circle cx="21" cy="7" r="3" fill="rgba(52,211,153,0.28)" />
                    <line x1="9.2" y1="18.8" x2="18.8" y2="9.2" stroke-dasharray="3 2.4" />
                  </svg>
                  <span class="tool-mini-label">Trazo</span>
                </button>
              </div>
            </div>

            <!-- 3. Subdividir en cuatro (2x tap -> cortes) -->
            <div class="tool-slot">
              <button type="button" id="btn-edit-subdivide" class="tool-cube-btn" title="Dividir selección en 4 (2× clic para cambiar cortes)">
                <svg viewBox="0 0 28 28" fill="none">
                  <rect x="5" y="5" width="18" height="18" rx="1.5" stroke="#d4d4d8" stroke-width="1.5" fill="rgba(255,255,255,0.04)" />
                  <line x1="14" y1="5" x2="14" y2="23" stroke="var(--accent, #f59e0b)" stroke-width="1.6" />
                  <line x1="5" y1="14" x2="23" y2="14" stroke="var(--accent, #f59e0b)" stroke-width="1.6" />
                </svg>
                <span class="tool-mini-label">Div. ÷4</span>
              </button>
            </div>

            <!-- 4. Alisar (cubo esquinas lisas + submenu -, +, barra 1-100) -->
            <div class="tool-slot">
              <button type="button" id="btn-edit-smooth-toggle" class="tool-cube-btn" title="Alisar geometría (Subdivisión Suave)">
                <svg viewBox="0 0 28 28" fill="none">
                  <rect x="5" y="5" width="18" height="18" rx="6.5" stroke="#e4e4e7" stroke-width="1.7" fill="var(--accent-soft, rgba(245,158,11,0.12))" />
                  <circle cx="14" cy="14" r="3" stroke="var(--accent, #f59e0b)" stroke-width="1.2" />
                </svg>
                <span class="tool-mini-label">Alisar</span>
              </button>
            </div>

            <!-- 5. Fusionar (2 cubos + submenu Vértices / Mallas) -->
            <div class="tool-slot">
              <button type="button" id="btn-edit-merge-toggle" class="tool-cube-btn" title="Fusionar vértices o soldar mallas">
                <svg viewBox="0 0 28 28" fill="none">
                  <rect x="4" y="9" width="11" height="11" rx="1.2" stroke="#d4d4d8" stroke-width="1.4" fill="rgba(255,255,255,0.06)" />
                  <rect x="13" y="6" width="11" height="11" rx="1.2" stroke="var(--accent, #f59e0b)" stroke-width="1.5" fill="var(--accent-soft, rgba(245,158,11,0.18))" />
                </svg>
                <span class="tool-mini-label">Fusionar</span>
              </button>
            </div>

            <!-- 6. Más herramientas (3 puntos) -->
            <div class="tool-slot">
              <button type="button" id="btn-edit-more" class="tool-cube-btn" title="Más herramientas de edición (Biselar, Puente, Dureza, Selección)">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="5" cy="12" r="2" />
                  <circle cx="12" cy="12" r="2" />
                  <circle cx="19" cy="12" r="2" />
                </svg>
              </button>
            </div>
          </div>

          <!-- Submenús de Edición fuera del contenedor con scroll horizontal (sin recortes) -->
          <div id="pop-edit-extrude" class="side-flyout is-mode-dock-flyout" hidden>
            <div class="flyout-header">
              <span class="flyout-title">Distancia de extrusión</span>
              <button type="button" class="flyout-close-btn" data-close-flyout aria-label="Cerrar">×</button>
            </div>
            <div class="flyout-row">
              <input type="number" id="edit-extrude-dist" class="num-mini" step="0.05" value="0.25" />
              <button type="button" id="btn-edit-extrude-apply" class="mini-accent-btn">Extruir</button>
            </div>
          </div>

          <div id="pop-edit-subdivide" class="side-flyout is-mode-dock-flyout" hidden>
            <div class="flyout-header">
              <span class="flyout-title">Cortes por lado</span>
              <button type="button" class="flyout-close-btn" data-close-flyout aria-label="Cerrar">×</button>
            </div>
            <div class="flyout-row">
              <input type="number" id="edit-subdivide-cuts" class="num-mini" min="1" max="4" step="1" value="1" />
              <button type="button" id="btn-edit-subdivide-apply" class="mini-accent-btn">Dividir</button>
            </div>
          </div>

          <div id="pop-edit-smooth" class="side-flyout flyout-wide is-mode-dock-flyout" hidden>
            <div class="flyout-header">
              <span class="flyout-title">Alisar malla</span>
              <div class="flyout-header-right">
                <span id="edit-subsurf-badge" class="flyout-badge">Original</span>
                <button type="button" class="flyout-close-btn" data-close-flyout aria-label="Cerrar">×</button>
              </div>
            </div>
            <div class="subsurf-stepper-row">
              <button type="button" id="btn-edit-subsurf-dec" class="stepper-btn" aria-label="Restar suavizado">−</button>
              <span id="edit-subsurf-val" class="stepper-value">×0</span>
              <button type="button" id="btn-edit-subsurf-inc" class="stepper-btn" aria-label="Sumar suavizado">+</button>
            </div>
            <div class="flyout-slider-row">
              <span class="flyout-label">Suavidad</span>
              <input type="range" id="edit-subsurf-smoothness" min="1" max="100" step="1" value="100" />
              <input type="number" id="edit-subsurf-smoothness-num" class="num-mini" min="1" max="100" step="1" value="100" />
            </div>
            <label class="check-row-compact"><input type="checkbox" id="edit-subsurf-cage" checked /> Ver líneas al seleccionar</label>
            <label class="check-row-compact"><input type="checkbox" id="edit-subsurf-always-cage" /> Ver líneas siempre</label>
          </div>

          <div id="pop-edit-merge" class="side-flyout flyout-wide merge-panel is-mode-dock-flyout" hidden>
            <div class="flyout-header merge-panel-header">
              <div class="merge-header-left">
                <button type="button" id="btn-edit-merge-back" class="merge-back-btn" aria-label="Volver al menú de fusión" title="Volver" hidden>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </button>
                <span id="edit-merge-title" class="flyout-title">Fusionar</span>
              </div>
              <button type="button" class="flyout-close-btn" data-close-flyout aria-label="Cerrar">×</button>
            </div>

            <!-- VISTA 0: MENÚ PRINCIPAL (3 opciones) -->
            <div id="edit-merge-view-hub" class="merge-view" data-merge-view="hub">
              <button type="button" id="btn-edit-merge-open-meshes" class="merge-hub-card">
                <span class="merge-hub-icon is-meshes" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
                    <rect x="3" y="8" width="10" height="10" rx="2" fill="currentColor" fill-opacity="0.14" />
                    <rect x="11" y="5" width="10" height="10" rx="2" fill="currentColor" fill-opacity="0.22" />
                  </svg>
                </span>
                <span class="merge-hub-copy">
                  <strong>Mallas</strong>
                  <small>Unir modelos completos</small>
                </span>
                <span id="edit-merge-hub-meshes-badge" class="merge-hub-badge">0</span>
                <svg class="merge-hub-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>

              <button type="button" id="btn-edit-merge-open-vertices" class="merge-hub-card">
                <span class="merge-hub-icon is-verts" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">
                    <circle cx="5" cy="7" r="2.2" fill="currentColor" fill-opacity="0.25" />
                    <circle cx="19" cy="7" r="2.2" fill="currentColor" fill-opacity="0.25" />
                    <circle cx="12" cy="18" r="2.8" fill="currentColor" />
                    <path d="M6.8 8.8L10.4 15.3M17.2 8.8L13.6 15.3" stroke-dasharray="2.4 2" />
                  </svg>
                </span>
                <span class="merge-hub-copy">
                  <strong>Vértices</strong>
                  <small>Por distancia o al centro</small>
                </span>
                <span id="edit-merge-hub-verts-badge" class="merge-hub-badge">0</span>
                <svg class="merge-hub-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>

              <button type="button" id="btn-edit-merge-open-edges" class="merge-hub-card">
                <span class="merge-hub-icon is-edges" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 7h14v10H5z" fill="currentColor" fill-opacity="0.14" stroke="none" />
                    <line x1="5" y1="6" x2="5" y2="18" stroke-width="2.4" />
                    <line x1="19" y1="6" x2="19" y2="18" stroke-width="2.4" />
                    <line x1="5" y1="12" x2="19" y2="12" stroke-dasharray="2.5 2.5" />
                  </svg>
                </span>
                <span class="merge-hub-copy">
                  <strong>Aristas</strong>
                  <small>Crear cara, puente o soldar</small>
                </span>
                <span id="edit-merge-hub-edges-badge" class="merge-hub-badge">0</span>
                <svg class="merge-hub-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>
            </div>

            <!-- VISTA 1: MALLAS -->
            <div id="edit-merge-view-meshes" class="merge-view" data-merge-view="meshes" hidden>
              <div class="merge-section">
                <button type="button" id="btn-edit-merge-pick-meshes" class="merge-pick-btn" title="Cierra el menú temporalmente para tocar y elegir modelos en la escena">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M4 4l7.2 16 2.3-6.5L20 11.2 4 4z" />
                  </svg>
                  <span>Seleccionar en la escena</span>
                </button>

                <button type="button" id="btn-edit-merge-list-toggle" class="merge-accordion-btn" aria-expanded="false" aria-controls="edit-merge-list-wrap">
                  <span class="merge-accordion-left">
                    <span class="merge-accordion-label">Elegir de la lista</span>
                    <span id="edit-merge-meshes-count" class="flyout-badge">0</span>
                  </span>
                  <svg class="merge-accordion-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>

                <div id="edit-merge-list-wrap" class="merge-meshes-wrap" hidden>
                  <div id="edit-merge-targets-list" class="merge-targets-list"></div>
                </div>
              </div>

              <div id="edit-merge-meshes-options" class="merge-section merge-options-card">
                <div class="merge-section-label">Opciones de unión</div>

                <label class="check-row-compact merge-organic-toggle" title="Reconstruye la unión como una sola malla orgánica continua todo-quads sin costuras ni marcas de pegue">
                  <input type="checkbox" id="edit-weld-remesh" checked />
                  <span>Malla única (orgánica)</span>
                </label>

                <div id="edit-merge-organic-opts" class="merge-subopts">
                  <div class="flyout-slider-row">
                    <span class="flyout-label" title="Suaviza la transición orgánica entre piezas">Suavizar pegue</span>
                    <input type="range" id="edit-weld-seam-smooth" min="0" max="100" step="5" value="50" />
                    <input type="number" id="edit-weld-seam-smooth-num" class="num-mini" min="0" max="100" step="5" value="50" />
                  </div>
                </div>

                <div id="edit-merge-curve-opts" class="merge-subopts merge-curve-box" hidden>
                  <div class="flyout-slider-row">
                    <span class="flyout-label" title="0 = corte directo sin curva (menos polígonos) · 1 = curva bien suave en la unión">Curva suave en la unión</span>
                    <input type="range" id="edit-weld-curve-smooth" min="0" max="1" step="0.05" value="0.5" />
                    <input type="number" id="edit-weld-curve-smooth-num" class="num-mini" min="0" max="1" step="0.05" value="0.5" />
                  </div>
                  <div class="merge-preset-row">
                    <button type="button" class="merge-preset-chip" data-curve-preset="0" title="Corte directo sin curva (borde nítido)">0 · Directo</button>
                    <button type="button" class="merge-preset-chip" data-curve-preset="0.5">0.5</button>
                    <button type="button" class="merge-preset-chip" data-curve-preset="1" title="Curva bien suave">1 · Suave</button>
                  </div>
                </div>

                <div class="flyout-slider-row">
                  <span class="flyout-label" title="Qué tan consolidada y simplificada queda la unión (0% sin simplificar, 100% máxima unión)">Solidez</span>
                  <input type="range" id="edit-weld-solidity" min="0" max="100" step="5" value="80" />
                  <input type="number" id="edit-weld-solidity-num" class="num-mini" min="0" max="100" step="5" value="80" />
                </div>

                <div class="flyout-slider-row">
                  <span class="flyout-label">Distancia</span>
                  <input type="number" id="edit-merge-dist" class="num-mini" min="0.0001" step="0.005" value="0.015" />
                </div>

                <div class="merge-checks-pair">
                  <label class="check-row-compact"><input type="checkbox" id="edit-weld-interior" checked /> Quitar caras internas</label>
                  <label class="check-row-compact"><input type="checkbox" id="edit-weld-stitch" checked /> Coser costuras (T)</label>
                </div>
              </div>

              <button type="button" id="btn-edit-merge-meshes" class="merge-apply-btn">Unir</button>
            </div>

            <!-- VISTA 2: VÉRTICES -->
            <div id="edit-merge-view-vertices" class="merge-view" data-merge-view="vertices" hidden>
              <div class="merge-section">
                <button type="button" id="btn-edit-merge-pick-verts" class="merge-pick-btn" title="Cierra el menú temporalmente para tocar los vértices que quieres unir">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M4 4l7.2 16 2.3-6.5L20 11.2 4 4z" />
                  </svg>
                  <span>Seleccionar en la escena</span>
                </button>
                <div class="merge-sel-status">
                  <span id="edit-merge-verts-count" class="merge-sel-text">0 vértices seleccionados</span>
                  <button type="button" id="btn-edit-merge-verts-clear" class="merge-link-btn" hidden>Limpiar</button>
                </div>
              </div>

              <div class="merge-seg" role="tablist" aria-label="Modo de fusión de vértices">
                <button type="button" class="merge-seg-btn is-active" data-vert-merge-mode="distance">Por distancia</button>
                <button type="button" class="merge-seg-btn" data-vert-merge-mode="center">Al centro</button>
              </div>

              <div id="edit-merge-vert-dist-opts" class="merge-section merge-options-card">
                <div class="flyout-slider-row">
                  <span class="flyout-label">Distancia</span>
                  <input type="range" id="edit-merge-vert-dist-range" min="0.001" max="0.5" step="0.001" value="0.015" />
                  <input type="number" id="edit-merge-vert-dist" class="num-mini" min="0.0001" step="0.005" value="0.015" />
                </div>
                <div class="merge-preset-row">
                  <button type="button" class="merge-preset-chip" data-vert-dist="0.005">0.005</button>
                  <button type="button" class="merge-preset-chip" data-vert-dist="0.015">0.015</button>
                  <button type="button" class="merge-preset-chip" data-vert-dist="0.05">0.05</button>
                  <button type="button" class="merge-preset-chip" data-vert-dist="0.15">0.15</button>
                </div>
                <div class="merge-scope-row">
                  <span class="flyout-label">Aplicar a</span>
                  <div class="merge-seg is-compact">
                    <button type="button" class="merge-seg-btn" data-vert-merge-scope="selected">Elegidos</button>
                    <button type="button" class="merge-seg-btn is-active" data-vert-merge-scope="all">Toda la malla</button>
                  </div>
                </div>
                <div class="merge-checks-pair">
                  <label class="check-row-compact"><input type="checkbox" id="edit-merge-vert-iterative" checked /> Soldado iterativo</label>
                  <label class="check-row-compact"><input type="checkbox" id="edit-merge-vert-dedupe" checked /> Quitar duplicadas</label>
                </div>
              </div>

              <div id="edit-merge-vert-center-opts" class="merge-section merge-options-card" hidden>
                <div class="merge-hint-text" id="edit-merge-vert-center-hint">
                  Une los vértices seleccionados al punto medio sin importar la distancia.
                </div>
              </div>

              <button type="button" id="btn-edit-merge-verts-apply" class="merge-apply-btn">Unir</button>
            </div>

            <!-- VISTA 3: ARISTAS -->
            <div id="edit-merge-view-edges" class="merge-view" data-merge-view="edges" hidden>
              <div class="merge-section">
                <button type="button" id="btn-edit-merge-pick-edges" class="merge-pick-btn" title="Cierra el menú temporalmente para tocar las aristas que quieres unir">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M4 4l7.2 16 2.3-6.5L20 11.2 4 4z" />
                  </svg>
                  <span>Seleccionar en la escena</span>
                </button>
                <div class="merge-sel-status">
                  <span id="edit-merge-edges-count" class="merge-sel-text">0 aristas seleccionadas</span>
                  <button type="button" id="btn-edit-merge-edges-clear" class="merge-link-btn" hidden>Limpiar</button>
                </div>
              </div>

              <div class="merge-seg is-three" role="tablist" aria-label="Modo de unión de aristas">
                <button type="button" class="merge-seg-btn is-active" data-edge-merge-mode="join">Crear cara</button>
                <button type="button" class="merge-seg-btn" data-edge-merge-mode="bridge">Puente</button>
                <button type="button" class="merge-seg-btn" data-edge-merge-mode="weld">Soldar</button>
              </div>

              <div id="edit-merge-edge-join-opts" class="merge-section merge-options-card">
                <div class="merge-hint-text" id="edit-merge-edge-join-hint">
                  Selecciona 2 aristas para crear un triángulo o quad limpio, o un borde abierto para rellenarlo.
                </div>
                <label class="check-row-compact" title="Si no hay aristas seleccionadas, busca y rellena todos los huecos abiertos de la malla">
                  <input type="checkbox" id="edit-merge-edge-autofill" />
                  <span>Detectar huecos automáticamente</span>
                </label>
              </div>

              <div id="edit-merge-edge-bridge-opts" class="merge-section merge-options-card" hidden>
                <div class="merge-hint-text" id="edit-merge-edge-bridge-hint">
                  Selecciona 1 contorno abierto para rellenarlo o 2 bucles separados para crear un puente poligonal.
                </div>
              </div>

              <div id="edit-merge-edge-weld-opts" class="merge-section merge-options-card" hidden>
                <div class="flyout-slider-row">
                  <span class="flyout-label">Distancia</span>
                  <input type="range" id="edit-merge-edge-dist-range" min="0.001" max="0.5" step="0.001" value="0.015" />
                  <input type="number" id="edit-merge-edge-dist" class="num-mini" min="0.0001" step="0.005" value="0.015" />
                </div>
                <div class="merge-preset-row">
                  <button type="button" class="merge-preset-chip" data-edge-dist="0.005">0.005</button>
                  <button type="button" class="merge-preset-chip" data-edge-dist="0.015">0.015</button>
                  <button type="button" class="merge-preset-chip" data-edge-dist="0.05">0.05</button>
                  <button type="button" class="merge-preset-chip" data-edge-dist="0.15">0.15</button>
                </div>
                <div class="merge-checks-pair">
                  <label class="check-row-compact"><input type="checkbox" id="edit-merge-edge-iterative" checked /> Soldado iterativo</label>
                  <label class="check-row-compact"><input type="checkbox" id="edit-merge-edge-dedupe" checked /> Quitar duplicadas</label>
                </div>
              </div>

              <button type="button" id="btn-edit-merge-edges-apply" class="merge-apply-btn">Unir</button>
            </div>
          </div>

          <div id="pop-edit-more" class="side-flyout flyout-wide is-mode-dock-flyout" hidden>
            <div class="flyout-header">
              <span class="flyout-title">Herramientas extra</span>
              <button type="button" class="flyout-close-btn" data-close-flyout aria-label="Cerrar">×</button>
            </div>
            <div class="flyout-slider-row">
              <span class="flyout-label">Malla activa</span>
              <select id="edit-target-mesh" class="input-select-compact flyout-mesh-select" aria-label="Cambiar malla activa para editar"></select>
            </div>
            <div class="flyout-grid2">
              <button type="button" id="btn-edit-multi-select" class="mini-btn" title="Selección múltiple amarilla">Multi-sel</button>
              <button type="button" id="btn-edit-box-select" class="mini-btn" title="Arrastrar caja selectora">Recuadro</button>
              <button type="button" id="btn-edit-select-all" class="mini-btn">Sel. todo</button>
              <button type="button" id="btn-edit-invert" class="mini-btn">Invertir</button>
              <button type="button" id="btn-edit-clear-sel" class="mini-btn">Deselec.</button>
              <button type="button" id="btn-edit-delete" class="mini-btn is-danger">Eliminar</button>
            </div>
            <label class="check-row-compact" title="Al cortar en 360°, reajusta el corte al centro de la cara y márgenes al arrastrar; desactívalo para moverlo y cortar libremente sin correcciones"><input type="checkbox" id="edit-snap-division" checked /> Ajustar división</label>
            <label class="check-row-compact" title="Desactiva la guía por anillos de topología (quads) para cortar en cualquier dirección por plano libre"><input type="checkbox" id="edit-free-topology-cut" /> Corte libre (sin topología)</label>
            <button type="button" id="btn-edit-more-free-cut" class="mini-btn btn-full" title="Corta trazando líneas libres directamente sobre el modelo sin seguir la topología">Corte libre (Línea)</button>
            <div class="flyout-divider"></div>
            <div class="flyout-row">
              <button type="button" id="btn-edit-bevel" class="mini-accent-btn">Biselar</button>
              <input type="number" id="edit-bevel-width" class="num-mini" min="0.005" step="0.02" value="0.08" title="Ancho de bisel" />
              <input type="number" id="edit-bevel-segments" class="num-mini" min="1" max="4" step="1" value="1" title="Segmentos" />
            </div>
            <button type="button" id="btn-edit-bridge-fill" class="mini-btn btn-full">Rellenar hueco / Puente</button>
            <div class="flyout-slider-row">
              <span class="flyout-label">Dureza <span id="edit-crease-val">0%</span></span>
              <input type="range" id="edit-crease-range" min="0" max="100" step="5" value="0" />
            </div>
            <div class="flyout-row">
              <button type="button" class="mini-btn" data-edit-crease="0">Suave</button>
              <button type="button" class="mini-btn" data-edit-crease="0.5">Medio</button>
              <button type="button" class="mini-btn" data-edit-crease="1">Filo duro</button>
            </div>
            <div class="flyout-divider"></div>
            <div class="flyout-header">
              <span class="flyout-title">Densidad</span>
              <span id="edit-density-badge" class="flyout-badge">0 V</span>
            </div>
            <div class="subsurf-stepper-row">
              <button type="button" id="btn-edit-density-dec" class="stepper-btn" aria-label="Disminuir densidad de vértices" title="Disminuir vértices manteniendo la forma">−</button>
              <span id="edit-density-val" class="stepper-value">0 V</span>
              <button type="button" id="btn-edit-density-inc" class="stepper-btn" aria-label="Agrandar densidad de vértices" title="Agrandar densidad de vértices">+</button>
            </div>
            <div class="flyout-slider-row">
              <input type="range" id="edit-density-scale" min="1" max="400" step="1" value="100" title="Porcentaje objetivo de vértices respecto al original (1% a 400%)" />
              <input type="number" id="edit-density-scale-num" class="num-mini" min="1" max="400" step="1" value="100" title="Porcentaje de densidad respecto al original" />
              <button type="button" id="btn-edit-density-apply" class="mini-accent-btn">Aplicar</button>
            </div>
            <div id="edit-mesh-info" class="flyout-info"></div>
          </div>
`;
