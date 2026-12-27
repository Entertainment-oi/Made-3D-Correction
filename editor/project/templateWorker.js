// Canvas dentro del worker: OffscreenCanvas + un toDataURL síncrono (PNG sin comprimir).
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const be = (n) => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
function chunk(type, data) {
  const body = new Uint8Array(4 + data.length);
  body.set([...type].map((c) => c.charCodeAt(0))); body.set(data, 4);
  let c = 0xffffffff;
  for (const b of body) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return [new Uint8Array(be(data.length)), body, new Uint8Array(be((c ^ 0xffffffff) >>> 0))];
}
function toDataURL() {
  const { width: w, height: h } = this;
  const px = this.getContext('2d').getImageData(0, 0, w, h).data;
  const raw = new Uint8Array((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) raw.set(px.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  let a = 1, b = 0;
  for (const v of raw) { a = (a + v) % 65521; b = (b + a) % 65521; }
  const z = [0x78, 0x01];
  const parts = [new Uint8Array(z)];
  for (let i = 0; i < raw.length; i += 65535) {
    const s = raw.subarray(i, i + 65535), n = s.length;
    parts.push(new Uint8Array([i + n >= raw.length ? 1 : 0, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255]), s);
  }
  parts.push(new Uint8Array(be(((b << 16) | a) >>> 0)));
  const idat = new Uint8Array(parts.reduce((t, p) => t + p.length, 0));
  parts.reduce((o, p) => { idat.set(p, o); return o + p.length; }, 0);
  const png = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    ...chunk('IHDR', new Uint8Array([...be(w), ...be(h), 8, 6, 0, 0, 0])), ...chunk('IDAT', idat), ...chunk('IEND', new Uint8Array(0))];
  const bytes = new Uint8Array(png.reduce((t, p) => t + p.length, 0));
  png.reduce((o, p) => { bytes.set(p, o); return o + p.length; }, 0);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return 'data:image/png;base64,' + btoa(bin);
}

self.onmessage = async (e) => {
  try {
    self.document = {
      createElement: () => Object.assign(new OffscreenCanvas(1, 1), { toDataURL }),
    };
    const { createBlankProjectSceneData } = await import('./serializer/templates.js');
    self.postMessage({ data: createBlankProjectSceneData(e.data) });
  } catch (err) {
    self.postMessage({ error: String(err?.stack || err) });
  }
};
