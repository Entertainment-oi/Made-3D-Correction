/**
 * Exportador temporal del menú de inicio para descargar por separado:
 *  - Made_Original.glb (modelo original con 140 huesos, mallas skinned, texturas y clips)
 *  - Kawasaki_Ninja_ZX-10R.glb (moto negra con rig, texturas PBR y clips)
 *
 * Se ejecuta en el navegador para hornear e incrustar todas las texturas canvas dentro de cada .glb.
 */

const MODAL_ID = 'm3d-temp-glb-modal';

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

async function yieldPaint() {
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 25)));
}

export function openTempGlbExportModal() {
  const existing = document.getElementById(MODAL_ID);
  if (existing) {
    existing.remove();
  }

  const overlay = document.createElement('div');
  overlay.id = MODAL_ID;
  overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--bg,#08080e) 72%,transparent);backdrop-filter:blur(8px);padding:16px;';

  const card = document.createElement('div');
  card.style.cssText = 'width:100%;max-width:420px;border-radius:16px;background:var(--panel-solid,#161722);border:1px solid var(--border-strong,rgba(255,255,255,0.14));box-shadow:var(--shadow,0 24px 60px rgba(0,0,0,0.55));padding:22px;color:var(--text,#f1f5f9);font-family:inherit;';

  card.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;">
      <h3 style="margin:0;font-size:17px;font-weight:700;color:var(--text,#fff);">Exportar modelos (.GLB)</h3>
      <button type="button" data-close style="background:transparent;border:none;color:var(--text-dim,#94a3b8);font-size:22px;line-height:1;cursor:pointer;padding:2px 6px;" aria-label="Cerrar">&times;</button>
    </div>
    <p style="margin:0 0 16px;font-size:13px;line-height:1.45;color:var(--text-dim,#cbd5e1);">
      Descarga cada modelo por separado con su esqueleto/rig, animaciones y todas sus texturas incrustadas.
    </p>
    <div style="display:flex;flex-direction:column;gap:10px;">
      <button type="button" data-export="made" class="hub-btn" style="width:100%;justify-content:center;padding:11px 14px;border-radius:10px;background:var(--accent,#4772b3);color:var(--accent-contrast,#fff);border:1px solid var(--accent-border,rgba(255,255,255,0.16));font-weight:600;cursor:pointer;">
        Descargar Made original (.glb)
      </button>
      <button type="button" data-export="kawasaki" class="hub-btn" style="width:100%;justify-content:center;padding:11px 14px;border-radius:10px;background:var(--panel-hover,rgba(255,255,255,0.08));color:var(--text,#fff);border:1px solid var(--border-strong,rgba(255,255,255,0.16));font-weight:600;cursor:pointer;">
        Descargar Kawasaki Ninja ZX-10R (.glb)
      </button>
    </div>
    <p data-status style="margin:14px 0 0;font-size:12.5px;min-height:18px;color:var(--accent-ink,#93c5fd);text-align:center;"></p>
  `;

  overlay.appendChild(card);
  document.body.appendChild(overlay);

  const statusEl = card.querySelector('[data-status]');
  const btnClose = card.querySelector('[data-close]');
  const btnMade = card.querySelector('[data-export="made"]');
  const btnBike = card.querySelector('[data-export="kawasaki"]');
  let busy = false;

  const setBusy = (state, msg = '') => {
    busy = state;
    btnMade.disabled = state;
    btnBike.disabled = state;
    btnMade.style.opacity = state ? '0.6' : '1';
    btnBike.style.opacity = state ? '0.6' : '1';
    statusEl.textContent = msg;
  };

  const close = () => {
    if (busy) return;
    overlay.remove();
  };
  btnClose.addEventListener('click', close);
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) close();
  });

  btnMade.addEventListener('click', async () => {
    if (busy) return;
    try {
      setBusy(true, 'Generando Made original (~30 s, espera un momento)…');
      await yieldPaint();
      const [{ Scene }, { buildMadeBikerTemplate }, { GLTFExporter }] = await Promise.all([
        import('../../made3d.module.js'),
        import('../project/serializer/madeBikerTemplate.js'),
        import('../../src/exporters/GLTFExporter.js'),
      ]);
      const scene = new Scene();
      const userObjects = [];
      const base = { stage: {}, viewportCamera: {} };
      const res = buildMadeBikerTemplate({ scene, base, userObjects, doc: document });
      const madeRoot = userObjects[0];
      if (!madeRoot) throw new Error('No se pudo construir el nodo raíz de Made.');
      const madeClips = [res.clip, ...(res.extraClips || []).filter((c) => !/Kawasaki/i.test(c?.name || ''))].filter(Boolean);

      statusEl.textContent = 'Empaquetando Made_Original.glb con texturas y huesos…';
      await yieldPaint();
      const exporter = new GLTFExporter();
      const blob = await exporter.parse(madeRoot, { binary: true, returnBlob: true, animations: madeClips });
      triggerDownload(blob, 'Made_Original.glb');
      const mb = (blob.size / (1024 * 1024)).toFixed(1);
      setBusy(false, `Listo: Made_Original.glb (${mb} MB) descargado.`);
    } catch (err) {
      console.error('[TempGLBExport] Error exportando Made:', err);
      setBusy(false, `Error al exportar Made: ${err?.message || err}`);
    }
  });

  btnBike.addEventListener('click', async () => {
    if (busy) return;
    try {
      setBusy(true, 'Construyendo Kawasaki Ninja ZX-10R con texturas PBR…');
      await yieldPaint();
      const [{ buildKawasakiNinja }, { GLTFExporter }] = await Promise.all([
        import('../project/serializer/kawasakiBike.js'),
        import('../../src/exporters/GLTFExporter.js'),
      ]);
      const bike = buildKawasakiNinja({ doc: document, name: 'Kawasaki Ninja ZX-10R', leanDeg: -6 });
      statusEl.textContent = 'Empaquetando Kawasaki_Ninja_ZX-10R.glb…';
      await yieldPaint();
      const exporter = new GLTFExporter();
      const blob = await exporter.parse(bike.root, { binary: true, returnBlob: true, animations: bike.clips || [] });
      triggerDownload(blob, 'Kawasaki_Ninja_ZX-10R.glb');
      const mb = (blob.size / (1024 * 1024)).toFixed(2);
      setBusy(false, `Listo: Kawasaki_Ninja_ZX-10R.glb (${mb} MB) descargado.`);
    } catch (err) {
      console.error('[TempGLBExport] Error exportando Kawasaki:', err);
      setBusy(false, `Error al exportar Kawasaki: ${err?.message || err}`);
    }
  });
}
