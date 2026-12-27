// Plantillas pesadas (Made): se calculan en un Web Worker y se guardan en IndexedDB.
const VERSION = 'v1'; // súbela cuando cambie el modelo
let busy = null;

function db(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('made3d-templates', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('t');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('t', mode), req = run(tx.objectStore('t'));
      tx.oncomplete = () => { open.result.close(); resolve(req.result); };
      tx.onabort = () => { open.result.close(); reject(tx.error); };
    };
  });
}

function inWorker(key) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./templateWorker.js', import.meta.url), { type: 'module' });
    const end = (fn, value) => { worker.terminate(); fn(value); };
    worker.onmessage = (e) => (e.data.error ? end(reject, new Error(e.data.error)) : end(resolve, e.data.data));
    worker.onerror = (e) => end(reject, e);
    worker.postMessage(key);
  });
}

export async function getTemplateData(key, create) {
  if (!/^made_biker/.test(key)) return create(key);
  if (busy) return busy;
  const note = document.createElement('div');
  note.textContent = 'Preparando a Made… solo tarda la primera vez';
  note.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;background:var(--ui-panel-bg);backdrop-filter:var(--ui-backdrop);-webkit-backdrop-filter:var(--ui-backdrop);color:var(--text,#fff);border:1px solid var(--ui-border-strong);box-shadow:var(--ui-highlight),var(--ui-shadow);padding:10px 16px;border-radius:var(--ui-r-panel);font:14px var(--font,sans-serif)';
  document.body.appendChild(note);
  busy = (async () => {
    const id = key + ':' + VERSION;
    const saved = await db('readonly', (s) => s.get(id)).catch(() => null);
    if (saved) return saved;
    const data = await inWorker(key).catch((err) => { console.warn('Worker de plantillas:', err); return create(key); });
    await db('readwrite', (s) => s.put(data, id)).catch(() => {});
    return data;
  })();
  try { return await busy; } finally { busy = null; note.remove(); }
}
