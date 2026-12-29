// Turns the sounds into ayahs, away from the page so it never freezes.
import { Quran, read, loudness, NV } from './match.js';

let q, L, E;
const book = fetch(new URL('../data/quran.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error('The Quran text could not be loaded.'); return r.json(); }).then((d) => { q = new Quran(d); });
book.catch(() => {});

const word = (w) => ({ w, s: q.s[w], a: q.a[w], i: q.i[w] + 1, ar: q.ar[w], last: w < q.nq && (w + 1 === q.nq || q.a[w] !== q.a[w + 1] || q.s[w] !== q.s[w + 1]) });

self.onmessage = async ({ data: m }) => {
  try {
    await book;
    if (m.x) { E = loudness(m.x); postMessage({ loud: E }); return; }
    if (m.L) L = m.L;
    const r = read(q, L, L.length / NV, E, m.how);
    const parts = r.parts.map((p) => ({ kind: p.kind, start: p.start, end: p.end, sure: p.sure, back: !!p.back,
      skip: p.skip ? Array.from({ length: p.skip[1] - p.skip[0] + 1 }, (_, i) => word(p.skip[0] + i)) : null,
      words: p.words.map(([w, start, end, sure]) => ({ ...word(w), start, end, sure })) }));
    postMessage({ parts, names: q.names });
  } catch (e) { postMessage({ error: String(e?.message || e) }); }
};
