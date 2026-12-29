// Gets the free model (once, then it stays in the browser) and shares the sound between several listeners.

const HOME = 'https://huggingface.co/obadx/muaalem-fastconformer-base-v1/resolve/main/', KEEP = 'salam-detect-model-1';
const FILES = { ears: ['fastconformer_streaming_processor_f32.tflite', 1187284], brain: ['fastconformer_streaming_int8.tflite', 120192384] };
export const MODEL_MB = Math.round((FILES.ears[1] + FILES.brain[1]) / 1e6);
const STEP = 8320, PIECE = 120, BEFORE = 10; // a piece is about one minute, and listens to 5 s before it

const shelf = async () => { try { return await caches.open(KEEP); } catch { return null; } };
export async function hasModel() { const c = await shelf(); if (!c) return false; for (const [f] of Object.values(FILES)) if (!await c.match(HOME + f)) return false; return true; }

/** The two files of the model. onBytes(got, all) while they come in. */
export async function getModel(onBytes) {
  const c = await shelf(), out = {}, all = FILES.ears[1] + FILES.brain[1]; let got = 0;
  for (const [k, [f, size]] of Object.entries(FILES)) {
    const kept = c && await c.match(HOME + f); if (kept) { const b = await kept.blob(); if (b.size === size) { out[k] = b; got += size; continue; } }
    let r; try { r = await fetch(HOME + f); } catch { throw new Error('The AI model could not be downloaded. Check your internet connection, then try again.'); }
    if (!r.ok) throw new Error(`The AI model could not be downloaded (answer ${r.status} from Hugging Face). Try again in a few minutes.`);
    const parts = [], rd = r.body.getReader(); let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes?.(got + n, all); }
    if (n !== size) throw new Error('The download of the AI model stopped too early. Try again.');
    got += size; out[k] = new Blob(parts); if (c) try { await c.put(HOME + f, new Response(out[k])); } catch { /* no room: it is downloaded again next time */ }
  }
  return out;
}

const team = [];
const cores = navigator.hardwareConcurrency || 4, memory = navigator.deviceMemory || 8;
export const most = Math.max(1, Math.min(6, Math.floor(cores / 2), memory <= 4 ? 2 : 6));

function hire(model) {
  const w = new Worker(new URL('./ear.js', import.meta.url)), me = { w, on: null };
  me.ready = new Promise((ok, no) => { w.onerror = (e) => no(new Error(e.message || 'A listener could not start.')); w.onmessage = ({ data }) => { if (data.error) no(new Error(data.error)); else if (data.ready) ok(); }; });
  me.ready.then(() => { w.onmessage = ({ data }) => me.on?.(data); w.onerror = (e) => me.on?.({ error: e.message || 'A listener stopped.' }); }, () => {});
  w.postMessage(model); return me;
}
export function dismiss() { for (const m of team.splice(0)) m.w.terminate(); }

/** Listens to the whole sound (16 kHz). Gives the sound probabilities, 25 rows per second. onStep(0 to 1). */
export async function listen(model, x, onStep) {
  const total = Math.floor((Math.floor(x.length / 160) + 9) / 52) + 1, jobs = [];
  for (let k = 0; k < total; k += PIECE) { const pre = k ? BEFORE : 0, a = (k - pre) * STEP; jobs.push({ id: jobs.length, a, b: a + (pre + PIECE) * STEP + 8800, pre }); }
  const want = Math.min(most, jobs.length); while (team.length < want) team.push(hire(model));
  const out = new Array(jobs.length), steps = total + BEFORE * (jobs.length - 1); let done = 0, next = 0, live = 0, last = null;
  await Promise.all(team.slice(0, want).map(async (m) => {
    try { await m.ready; live++; } catch (e) { last = e; team.splice(team.indexOf(m), 1); m.w.terminate(); return; } // not enough memory for this one: the others do its work
    while (next < jobs.length) {
      const j = jobs[next++];
      out[j.id] = await new Promise((ok, no) => { m.on = (d) => { if (d.error) no(new Error(d.error)); else if (d.step) { done += d.step; onStep?.(Math.min(1, done / steps)); } else ok(d.L); }; const piece = x.slice(j.a, Math.min(x.length, j.b)); m.w.postMessage({ id: j.id, x: piece, pre: j.pre, steps: PIECE }, [piece.buffer]); });
    }
  }));
  if (!live) throw last || new Error('The AI could not start in this browser.');
  const L = new Float32Array(out.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of out) { L.set(p, at); at += p.length; } return L;
}
