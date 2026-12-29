// One listener. It runs the AI model on a piece of the sound and gives back the probability of every sound, every 40 ms.
// Several of these work side by side, each on its own piece.

const STEP = 8320, ROWS = 13, NV = 44, PHONEMES = 4, LEVELS = 11; // samples and rows in one step of the model
let core, ears, brain;

self.onmessage = async ({ data: m }) => {
  try { if (m.brain) await load(m); else await hear(m); } catch (e) { postMessage({ error: String(e?.message || e) }); }
};

// the engine is kept packed (.wasm.gz): a third of the size
const get = self.fetch.bind(self);
self.fetch = async (u, o) => { const at = String(u?.url || u); if (!at.endsWith('.wasm')) return get(u, o); const r = await get(at + '.gz'); return r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('gzip')), { headers: { 'content-type': 'application/wasm' } }) : r; };

async function load(m) {
  core = await import('../litert/index.js');
  const home = new URL('../litert/', self.location.href).href; self.Module = { locateFile: (f) => home + f }; await core.loadLiteRt(home);
  const how = { accelerator: 'wasm', cpuOptions: { numThreads: 1 } }, bytes = async (b) => new Uint8Array(await b.arrayBuffer());
  ears = await core.loadAndCompile(await bytes(m.ears), how);
  brain = await core.loadAndCompile(await bytes(m.brain), how);
  postMessage({ ready: true });
}

/** The sound as the model wants it: 80 bands, one column every 10 ms, 8 empty columns in front. */
async function bands(x) {
  const T = Math.floor((x.length + 120) / 160) + 1, W = 8 + T + 60, out = new Float32Array(80 * W), times = Math.max(1, Math.floor((x.length - 8560) / STEP) + 2); let at = 8;
  for (let k = 0; k < times; k++) {
    const s = new Float32Array(8680); s.set(x.subarray(k * STEP, k * STEP + 8560), 120);
    const a = new core.Tensor(s, [1, 8680]), b = new core.Tensor(new Int32Array([8680]), [1]), o = await ears.run([a, b]); a.delete(); b.delete();
    const v = await o[0].data(), from = k ? 2 : 0, to = k === times - 1 ? 55 : 54;
    for (let t = from; t < to && at < 8 + T; t++, at++) for (let j = 0; j < 80; j++) out[j * W + at] = v[j * 55 + t];
    for (const z of o) z.delete();
  }
  return { mel: out, W, T };
}

async function hear({ id, x, pre, steps }) {
  const { mel, W, T } = await bands(x), all = Math.min(pre + steps, Math.ceil((T + 3) / 52)), L = new Float32Array(Math.max(0, all - pre) * ROWS * NV);
  let memory = brain.getInputDetails().slice(1).map((d) => { const n = d.shape.reduce((a, b) => a * b, 1); return new core.Tensor(d.dtype === 'int32' ? new Int32Array(n) : new Float32Array(n), Array.from(d.shape)); });
  for (let k = 0; k < all; k++) {
    const m = new Float32Array(80 * 57); for (let j = 0; j < 80; j++) m.set(mel.subarray(j * W + k * 52, j * W + k * 52 + 57), j * 57);
    const a = new core.Tensor(m, [1, 80, 57]), o = await brain.run([a, ...memory]); a.delete(); for (const z of memory) z.delete();
    if (k >= pre) {
      const v = await o[PHONEMES].data();
      for (let r = 0; r < ROWS; r++) { let top = -1e9, sum = 0; for (let i = 0; i < NV; i++) top = Math.max(top, v[r * NV + i]); for (let i = 0; i < NV; i++) sum += Math.exp(v[r * NV + i] - top); const s = top + Math.log(sum), to = ((k - pre) * ROWS + r) * NV; for (let i = 0; i < NV; i++) L[to + i] = v[r * NV + i] - s; }
    }
    for (let i = 0; i <= LEVELS; i++) o[i].delete(); memory = o.slice(LEVELS + 1, LEVELS + 4);
    if (k % 4 === 3) postMessage({ step: 4 });
  }
  for (const z of memory) z.delete();
  postMessage({ id, L }, [L.buffer]);
}
