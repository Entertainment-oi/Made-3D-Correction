// PANEL DE DIAGNÓSTICO TEMPORAL (quitar cuando se resuelva el problema de la barra marrón).
// Muestra, en una esquina, los valores reales de pantalla mientras se desliza la barra del sistema.
export const DEBUG_VIEWPORT_BUILD = 'diag-9';
const DEBUG_VIEWPORT_ENABLED = true;

let _installed = false;

export function installViewportDebug() {
  if (_installed || !DEBUG_VIEWPORT_ENABLED) return;
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    let top = window;
    try {
      top = window.top && window.top.document ? window.top : window;
    } catch (_) {
      top = window;
    }
    const tdoc = top.document;
    if (!tdoc || !tdoc.body || typeof tdoc.createElement !== 'function') return;
    if (tdoc.getElementById('m3d-debug-vp')) {
      _installed = true;
      return;
    }
    _installed = true;
    const el = tdoc.createElement('pre');
    el.id = 'm3d-debug-vp';
    el.style.cssText =
      'position:fixed;left:6px;bottom:6px;z-index:2147483647;margin:0;padding:4px 6px;' +
      'background:rgba(0,0,0,.78);color:#7CFC9A;font:9px/1.2 monospace;white-space:pre;' +
      'pointer-events:none;border-radius:4px;max-width:70vw;max-height:96vh;overflow:hidden;';
    tdoc.body.appendChild(el);

    const events = [];
    const log = (name) => {
      const d = new Date();
      const ts = `${String(d.getSeconds()).padStart(2, '0')}.${String(d.getMilliseconds()).padStart(3, '0')}`;
      let fe = 0;
      try { fe = tdoc.fullscreenElement ? 1 : 0; } catch (_) {}
      events.push(`${ts} ${name} ${ori(top).replace('landscape', 'L').replace('portrait', 'P').replace('-primary', '1').replace('-secondary', '2')} h${top.innerHeight} fs${fe}`);
      if (events.length > 9) events.shift();
      checkPortrait(name);
    };
    const mode = (w) => {
      for (const m of ['fullscreen', 'standalone', 'minimal-ui', 'browser']) {
        try {
          if (w.matchMedia(`(display-mode: ${m})`).matches) return m;
        } catch (_) {}
      }
      return '?';
    };
    const ori = (w) => {
      try {
        const o = w.screen && w.screen.orientation;
        return o ? `${o.type}/${o.angle}` : 'n/a';
      } catch (_) {
        return 'err';
      }
    };
    const fmt = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : '?');
    const frameInfo = (w, label) => {
      const d = w.document;
      const vv = w.visualViewport;
      const rect = d.documentElement.getBoundingClientRect();
      const cs = w.getComputedStyle(d.documentElement);
      return (
        `${label} in ${w.innerWidth}x${w.innerHeight} out ${w.outerWidth}x${w.outerHeight}\n` +
        ` vv ${fmt(vv?.width)}x${fmt(vv?.height)} off ${fmt(vv?.offsetLeft)},${fmt(vv?.offsetTop)} pg ${fmt(vv?.pageTop)}\n` +
        ` html top ${fmt(rect.top)} h ${fmt(rect.height)} scrollY ${fmt(w.scrollY)}\n` +
        ` envTop ${cs.getPropertyValue('--safe-env-top').trim() || '-'} safeBar ${cs.getPropertyValue('--safe-bar-top').trim() || '-'}\n` +
        ` appvh ${cs.getPropertyValue('--app-vh').trim() || '-'} appvw ${cs.getPropertyValue('--app-vw').trim() || '-'}`
      );
    };
    let lastBad = '';
    let portraitHit = '';
    let portraitHits = 0;
    const checkPortrait = (why) => {
      try {
        const isP = /portrait/.test(ori(top)) || top.innerWidth < top.innerHeight;
        if (!isP) return;
        const d = new Date();
        const ts = `${String(d.getSeconds()).padStart(2, '0')}.${String(d.getMilliseconds()).padStart(3, '0')}`;
        portraitHits += 1;
        portraitHit =
          `PORTRAIT #${portraitHits} @${ts} (${why}) ori ${ori(top)} in ${top.innerWidth}x${top.innerHeight} vis ${tdoc.visibilityState} focus ${tdoc.hasFocus()} fsEl ${tdoc.fullscreenElement ? 1 : 0}\n` +
          'ev ' + events.join('\n   ') + '\n' +
          'lock ' + ((top.__m3dLockList || []).join('\n     ') || '-');
      } catch (_) {}
    };
    const isBad = (w) => {
      const s = w.screen;
      const scrH = Math.min(s.width, s.height);
      const scrW = Math.max(s.width, s.height);
      const land = w.innerWidth > w.innerHeight;
      const dpr = w.devicePixelRatio || 1;
      const rawH = land ? Math.min(s.width, s.height) : Math.max(s.width, s.height);
      const H = rawH > w.innerHeight * 1.4 ? rawH / dpr : rawH;
      void scrH; void scrW;
      const vv = w.visualViewport;
      const rect = w.document.documentElement.getBoundingClientRect();
      const reasons = [];
      if (w.innerHeight < H - 8) reasons.push('innerH<screenH');
      if (vv && (vv.offsetTop > 0.5 || vv.pageTop > 0.5)) reasons.push('vv-offset');
      if (Math.abs(rect.top) > 0.5) reasons.push('html-top');
      if (w.scrollY > 0.5) reasons.push('scrollY');
      if (mode(w) !== 'fullscreen') reasons.push('mode!=fs');
      return reasons;
    };
    const render = () => {
      try {
        const s = top.screen;
        let text = `BUILD ${DEBUG_VIEWPORT_BUILD}  dpr ${top.devicePixelRatio}\n`;
        text += `screen ${s.width}x${s.height} avail ${s.availWidth}x${s.availHeight}\n`;
        text += `ori ${ori(top)}  locks ${top.__m3dLockCount || 0}\n`;
        text += 'lock ' + ((top.__m3dLockList || []).join('\n     ') || '-') + '\n';
        text += `mode ${mode(top)}  fsEl ${tdoc.fullscreenElement ? 'YES' : 'no'}  vis ${tdoc.visibilityState}\n`;
        text += frameInfo(top, 'TOP') + '\n';
        if (window !== top) {
          const fr = tdoc.getElementById('m3d-shell-frame');
          const r = fr ? fr.getBoundingClientRect() : null;
          text += `frame top ${fmt(r?.top)} h ${fmt(r?.height)}\n`;
          text += frameInfo(window, 'CHILD') + '\n';
        }
        text += 'ev ' + events.join('\n   ') + '\nfs ' + (top.__m3dFs || '-') + '\ngate ' + (top.__m3dGate || '-');
        const why = isBad(top);
        const cs0 = top.getComputedStyle(top.document.documentElement);
        text += `\nreal innerH ${top.innerHeight} vs appvh ${cs0.getPropertyValue('--app-vh').trim() || '-'}`;
        if (why.length) {
          const t = new Date();
          lastBad = `BAD ${t.getMinutes()}:${String(t.getSeconds()).padStart(2, '0')} [${why.join(',')}]\n` + text.split('\n').slice(1, 12).join('\n');
        }
        el.textContent = (portraitHit ? portraitHit + '\n=====\n' : '') + (why.length ? '!! BAD AHORA: ' + why.join(',') + '\n' : 'ok\n') + text + (lastBad ? '\n-----\n' + lastBad : '');
      } catch (e) {
        el.textContent = 'debug error: ' + e;
      }
    };

    const wins = window === top ? [top] : [top, window];
    for (const w of wins) {
      for (const n of ['resize', 'blur', 'focus', 'orientationchange', 'pageshow', 'scroll']) {
        w.addEventListener(n, () => {
          log(`${w === top ? 'T' : 'C'}.${n}`);
          render();
        }, { passive: true, capture: n === 'scroll' });
      }
      w.visualViewport?.addEventListener?.('resize', () => {
        log(`${w === top ? 'T' : 'C'}.vvresize`);
        render();
      });
      w.visualViewport?.addEventListener?.('scroll', () => {
        log(`${w === top ? 'T' : 'C'}.vvscroll`);
        render();
      });
      for (const n of ['pointercancel', 'touchcancel', 'touchstart', 'fullscreenchange', 'visibilitychange']) {
        w.document.addEventListener(n, () => {
          log(`${w === top ? 'T' : 'C'}.${n}`);
          render();
        }, { passive: true, capture: true });
      }
    }
    try {
      top.screen.orientation.addEventListener('change', () => {
        log('T.oc');
        render();
      });
    } catch (_) {}
    top.setInterval(() => checkPortrait('poll'), 30);
    top.setInterval(render, 400);
    render();
  } catch (_) {
    /* el diagnóstico nunca debe romper la app */
  }
}
