// Finds which words of the Quran were recited, and when.
// In: the sound probabilities of the model (one row every 40 ms). Out: the parts between the stops, with their words.
// The AI only hears sounds. Every word shown comes from the Quran text in data/quran.json.

export const NV = 44, FPS = 25; // sounds in the model, rows per second
const K = 6, HASH = 1 << 19;

/** Phrases that are not part of the surah, in sounds. */
export const SPECIAL = [
  ["Isti'adha", 'أَعُوذُ بِٱللَّهِ مِنَ ٱلشَّيۡطَٰنِ ٱلرَّجِيمِ', ['ءَعُۥذُ', 'بِلَاهِ', 'مِنَ', 'شَيطَانِ', 'رَجِۦم']],
  ['Basmala', 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ', ['بِسمِ', 'لَاهِ', 'رَحمَانِ', 'رَحِۦم']],
  ['Amin', 'ءَامِين', ['ءَامِۦن']],
  ['Takbir', 'ٱللَّهُ أَكۡبَرُ', ['ءَلَاهُ', 'ءَكبَر']],
  ['Tahmeed', 'سَمِعَ ٱللَّهُ لِمَنۡ حَمِدَهُ', ['سَمِعَ', 'لَاهُ', 'لِمَن', 'حَمِدَه']],
  ['Tasleem', 'ٱلسَّلَامُ عَلَيۡكُمۡ وَرَحۡمَةُ ٱللَّهِ', ['ءَسَلَامُ', 'عَلَيكُم', 'وَرَحمَتُ', 'لَاه']],
  ['Sadaqa', 'صَدَقَ ٱللَّهُ ٱلۡعَظِيمُ', ['صَدَقَ', 'لَاهُ', 'لعَظِۦم']]
];

export class Quran {
  constructor(d) {
    this.sym = d.sym; this.names = d.s; this.first = []; // first[s][a]: number of the first word of ayah a (from 0) of surah s (from 1)
    const code = (t) => Uint8Array.from(t, (c) => d.sym[c]);
    this.ar = []; this.s = []; this.a = []; this.i = []; this.C = []; this.P = []; this.S = []; const seen = new Map();
    const form = (t) => { let q = seen.get(t); if (!q) seen.set(t, q = code(t)); return q; };
    d.w.forEach((ay, s) => {
      this.first[s + 1] = [];
      ay.forEach((txt, a) => {
        const ar = txt.split(' '), p = d.p[s][a].split(' '); this.first[s + 1].push(this.ar.length);
        ar.forEach((w, i) => { const [c, x, y] = p[i].split('|'); this.ar.push(w); this.s.push(s + 1); this.a.push(a + 1); this.i.push(i); this.C.push(form(c)); this.P.push(form(x || c)); this.S.push(form(y || c)); });
      });
    });
    this.nq = this.ar.length; // the words from here on are the special phrases
    this.sp = SPECIAL.map(([kind, text, ph]) => { const w0 = this.ar.length, ar = text.split(' '); ph.forEach((t, i) => { this.ar.push(ar[i]); this.s.push(0); this.a.push(kind); this.i.push(i); for (const f of [this.C, this.P, this.S]) f.push(form(t)); }); return { kind, text, w0, w1: this.ar.length - 1 }; });
    const n = this.ar.length; this.t0 = new Int32Array(n + 1);
    for (let w = 0; w < n; w++) this.t0[w + 1] = this.t0[w] + this.C[w].length;
    this.T = new Uint8Array(this.t0[n]); this.tw = new Int32Array(this.t0[n] + 1);
    for (let w = 0; w < n; w++) { this.T.set(this.C[w], this.t0[w]); this.tw.fill(w, this.t0[w], this.t0[w + 1]); } this.tw[this.t0[n]] = n;
    this.tq = this.t0[this.nq];
    // where every run of six sounds is found
    const T = this.T, N = this.tq - K, head = new Int32Array(HASH + 1), key = new Int32Array(N);
    for (let j = 0; j < N; j++) { key[j] = hash(T, j); head[key[j] + 1]++; }
    for (let h = 0; h < HASH; h++) head[h + 1] += head[h];
    const at = head.slice(), pos = new Int32Array(N); for (let j = 0; j < N; j++) pos[at[key[j]]++] = j;
    this.head = head; this.pos = pos;
    this.sub = costs(d.sym);
  }
  /** 0: first word of a surah, 1: first word of an ayah, 2: another word. */
  rank(w) { return this.i[w] ? 2 : this.a[w] === 1 ? 0 : 1; }
}
const hash = (T, j) => { let h = 0; for (let i = 0; i < K; i++) h = (Math.imul(h, 45) + T[j + i]) | 0; return (Math.imul(h, 0x9E3779B1) >>> 13) & (HASH - 1); };

/** How far two sounds are from each other: 0 the same, 1 different. */
function costs(sym) {
  const m = new Float32Array(NV * NV).fill(1), set = (l, c) => { for (const x of l) for (const y of l) if (x !== y && sym[x] && sym[y]) m[sym[x] * NV + sym[y]] = Math.min(m[sym[x] * NV + sym[y]], c); };
  for (let i = 0; i < NV; i++) m[i * NV + i] = 0;
  set('َاٲ', 0.35); set('ُۥؙ', 0.35); set('ِۦ۪', 0.35); set('نںم۾', 0.5); set('ۥو', 0.5); set('ۦي', 0.5); set('َُِ', 0.8);
  for (const p of ['سص', 'زس', 'تط', 'دت', 'دط', 'ضد', 'ضظ', 'ظذ', 'ذز', 'ذد', 'ثس', 'قك', 'هح', 'ءع', 'غخ', 'رل', 'صز', 'حخ', 'ثذ']) set(p, 0.6);
  return m;
}

/** The sounds the model heard, with their times. The same sound twice in a row is one sound, unless there is a gap. */
export function decode(L, n) {
  const id = [], a = [], b = [], p = []; let was = -1;
  for (let t = 0; t < n; t++) {
    let k = 0, v = -1e9; for (let i = 0; i < NV; i++) if (L[t * NV + i] > v) { v = L[t * NV + i]; k = i; }
    if (k > 1) { if (id.length && id[id.length - 1] === k && t - b[b.length - 1] < 7) { b[b.length - 1] = t; if (v > p[p.length - 1]) p[p.length - 1] = v; } else if (k !== was) { id.push(k); a.push(t); b.push(t); p.push(v); } }
    was = k;
  }
  return { id: Uint8Array.from(id), a, b, p };
}

/** Places of the Quran that sound like these sounds: [column of the first sound, votes]. */
function seeds(q, id, from, to) {
  const votes = new Map();
  for (let i = from; i + K <= to; i++) { const h = hash(id, i), e = q.head[h + 1]; if (e - q.head[h] > 3000) continue; for (let x = q.head[h]; x < e; x++) { const d = (q.pos[x] - (i - from)) >> 3; votes.set(d, (votes.get(d) || 0) + 1); } }
  const l = []; for (const [d, v] of votes) { const n = v + (votes.get(d + 1) || 0); if (n >= 3) l.push([Math.max(0, d * 8), n]); }
  l.sort((x, y) => y[1] - x[1]); return l.slice(0, 10).filter((x) => x[1] >= l[0][1] * 0.45);
}

const INS = 0.9, DEL = 0.9, KEEP = 160, WIDE = 12;

/**
 * Follows the recitation through the Quran. The reciter can go on, go back and repeat, or start somewhere else,
 * but only where there is a gap in the sounds.
 */
export function follow(q, d, onStep) {
  const { id, a, b } = d, n = id.length; if (!n) return [];
  const one = [], oneAt = new Int32Array(n + 1); for (let i = 0; i < n; i++) { oneAt[i] = one.length; if (!i || id[i] !== id[i - 1]) one.push(id[i]); } oneAt[n] = one.length;
  const cut = [0]; for (let i = 1; i < n; i++) if (a[i] - b[i - 1] >= 7) cut.push(i); cut.push(n);
  const T = q.T, t0 = q.t0, tw = q.tw, sub = q.sub, spC0 = q.tq, spC1 = T.length, isEnd = (c) => c > 0 && t0[tw[c - 1] + 1] === c;
  let beam = [{ c: -1, cost: 0, prev: null }]; const spStart = new Map(q.sp.map((s) => [t0[s.w0], s])), spEnd = new Map(q.sp.map((s) => [t0[s.w1 + 1], s]));

  for (let k = 0; k + 1 < cut.length; k++) {
    const i0 = cut[k], i1 = cut[k + 1], m = i1 - i0; if (onStep && !(k % 50)) onStep(k / cut.length);
    // the parts of the Quran to look at
    const win = []; const best = beam[0].cost;
    let near = 0; for (const s of beam) { if (s.c < 0 || s.c >= spC0 || near > 60) continue; near++; const w = tw[Math.max(0, s.c - 1)]; win.push([t0[Math.max(0, w - 45)], Math.min(spC0, s.c + Math.ceil(m * 1.5) + 24)]); }
    const look = seeds(q, one, oneAt[i0], Math.min(one.length, oneAt[i0] + Math.max(m, 48)));
    for (const [c] of look) win.push([t0[tw[Math.max(0, c - 8)]], Math.min(spC0, c + Math.ceil(m * 1.4) + 30)]);
    win.sort((x, y) => x[0] - y[0]); const W = []; for (const v of win) { const z = W[W.length - 1]; if (z && v[0] <= z[1] + 4) z[1] = Math.max(z[1], v[1]); else W.push(v.slice()); }

    const at = new Map(); let far = null, sp = null, begin = null;
    for (const s of beam) { if (s.c < 0) { begin = s; continue; } if (!at.has(s.c)) at.set(s.c, s); const x = s.c > spC0 && spEnd.has(s.c); if (x) { if (!sp || s.cost < sp.cost) sp = s; } else { const e = s.cost + (isEnd(s.c) ? 0 : 1.2); if (!far || e < far.e) far = { e, s }; } }
    const ends = beam.filter((s) => s.c > 0 && s.c <= spC0);
    /** The cheapest way to start at word w here. */
    const enter = (w) => {
      const r = q.rank(w); let c = 1e9, s = null; const put = (v, z) => { if (v < c) { c = v; s = z; } };
      if (begin) put(begin.cost + [0, 0.5, 1.5][r], begin);
      if (sp) put(sp.cost + [0, 0.5, 2][r], sp);
      if (far) put(far.e + [3, 4.5, 6][r], far.s);
      for (const z of ends) { const l = tw[z.c - 1], g = l - w, half = isEnd(z.c) ? 0 : 1.2; if (g >= 0 && g <= 45) put(z.cost + half + 1.2 + 0.012 * g, z); else if (g < -1 && g >= -16) put(z.cost + half + 2 - 0.1 * g, z); }
      return s && { cost: c, s };
    };
    const out = [], spX = new Array(m + 1).fill(null);

    // the special phrases first: the surah can start right after them, without a gap
    {
      const len = spC1 - spC0, D = [new Float32Array(len + 1), new Float32Array(len + 1)], O = [new Array(len + 1), new Array(len + 1)], base = begin ? begin.cost : 1e9;
      let p = D[0], po = O[0]; p.fill(1e9);
      for (const [c, s] of at) if (c > spC0 && c <= spC1 && !spStart.has(c)) { p[c - spC0] = s.cost; po[c - spC0] = { c, row: 0, prev: s }; }
      for (const [c, s] of spStart) { let v = base + (s.kind === "Isti'adha" ? 0.3 : 1), z = begin; if (far && far.e + 1.5 < v) { v = far.e + 1.5; z = far.s; } if (sp && sp.cost + 0.6 < v) { v = sp.cost + 0.6; z = sp; } if (v < p[c - spC0]) { p[c - spC0] = v; po[c - spC0] = { c, row: 0, prev: z, jump: 1 }; } }
      const relax = (r, ro) => { for (let j = 1; j <= len; j++) { if (spStart.has(spC0 + j)) continue; const v = r[j - 1] + DEL; if (v < r[j]) { r[j] = v; ro[j] = ro[j - 1]; } } }; relax(p, po);
      for (let i = 0; ; i++) {
        let x = null; for (const c of spEnd.keys()) if (p[c - spC0] < 1e8 && po[c - spC0].c !== c && (!x || p[c - spC0] < x.cost)) x = { cost: p[c - spC0], c, o: po[c - spC0] }; spX[i] = x;
        if (i === m) break;
        const r = D[(i + 1) & 1], ro = O[(i + 1) & 1], h = id[i0 + i] * NV, ins = i0 + i && id[i0 + i] === id[i0 + i - 1] ? 0 : INS; r[0] = 1e9;
        for (let j = 0; j <= len; j++) { let v = p[j] + ins, o = po[j]; if (j) { const y = p[j - 1] + sub[h + T[spC0 + j - 1]]; if (y < v) { v = y; o = po[j - 1]; } } r[j] = v; ro[j] = o; }
        if (x) for (const c of spStart.keys()) if (x.cost + 0.6 < r[c - spC0]) { r[c - spC0] = x.cost + 0.6 + INS; ro[c - spC0] = { c, row: i, prev: null, via: x, jump: 1 }; }
        relax(r, ro); p = r; po = ro;
      }
      for (let j = 1; j <= len; j++) if (p[j] < 1e8) out.push({ c: spC0 + j, cost: p[j], o: po[j] });
    }

    for (const [c0, c1] of W) {
      const len = c1 - c0, D = [new Float32Array(len + 1), new Float32Array(len + 1)], O = [new Int32Array(len + 1), new Int32Array(len + 1)], from = [null];
      let p = D[0], po = O[0]; p.fill(1e9); const starts = [];
      for (let c = c0; c <= c1; c++) {
        const s = at.get(c); if (s) { p[c - c0] = s.cost; po[c - c0] = from.push({ c, row: 0, prev: s }) - 1; }
        if (c < spC0 && t0[tw[c]] === c) { const e = enter(tw[c]); starts.push(c - c0); if (e && e.cost < p[c - c0]) { p[c - c0] = e.cost; po[c - c0] = from.push({ c, row: 0, prev: e.s, jump: 1 }) - 1; } }
      }
      const same = new Uint8Array(len + 1); for (let j = 1; j <= len; j++) same[j] = c0 + j - 1 > 0 && T[c0 + j - 1] === T[c0 + j - 2] ? 1 : 0;
      for (let j = 1; j <= len; j++) { const v = p[j - 1] + (same[j] ? 0 : DEL); if (v < p[j]) { p[j] = v; po[j] = po[j - 1]; } }
      for (let i = 0; i < m; i++) {
        const r = D[(i + 1) & 1], ro = O[(i + 1) & 1], h = id[i0 + i] * NV, x = i + 1 < m ? spX[i + 1] : null, ins = i0 + i && id[i0 + i] === id[i0 + i - 1] ? 0 : INS; r[0] = p[0] + ins; ro[0] = po[0];
        for (let j = 1; j <= len; j++) {
          let v = p[j - 1] + sub[h + T[c0 + j - 1]], o = po[j - 1]; const y = p[j] + ins; if (y < v) { v = y; o = po[j]; }
          const z = r[j - 1] + (same[j] ? 0 : DEL); if (z < v) { v = z; o = ro[j - 1]; } r[j] = v; ro[j] = o;
        }
        if (x) for (const j of starts) { const v = x.cost + [0, 0.5, 2][q.rank(tw[c0 + j])]; if (v < r[j]) { r[j] = v; ro[j] = from.push({ c: c0 + j, row: i + 1, prev: null, via: x, jump: 1 }) - 1; } }
        p = r; po = ro;
      }
      for (let j = 0; j <= len; j++) if (p[j] < 1e8) out.push({ c: c0 + j, cost: p[j], o: from[po[j]] });
    }
    // noise: nothing of the Quran was heard here
    for (const s of beam.slice(0, 12)) out.push({ c: s.c, cost: s.cost + 1 + 0.75 * m, o: { c: s.c, row: 0, prev: s, noise: 1 } });
    out.sort((x, y) => x.cost - y.cost); const next = [], seen = new Set();
    for (const s of out) { if (s.cost > out[0].cost + WIDE || next.length >= KEEP) break; if (seen.has(s.c)) continue; seen.add(s.c); next.push({ c: s.c, cost: s.cost, k, o: s.o, prev: s.o.prev || s.o.via.o.prev }); }
    beam = next;
  }
  let z = beam[0]; for (const s of beam) if (s.cost + (s.c > 0 && !isEnd(s.c) ? 1 : 0) < z.cost + (z.c > 0 && !isEnd(z.c) ? 1 : 0)) z = s;
  // the way back: [first sound, last sound + 1, first column, last column + 1, jumped here]
  const steps = [];
  for (; z && z.o; z = z.prev) {
    const i0 = cut[z.k], i1 = cut[z.k + 1]; let o = z.o, c1 = z.c, r1 = i1;
    if (o.noise) { steps.push({ i0, i1, noise: true, cost: 0 }); continue; }
    const cost = z.cost - (z.prev ? z.prev.cost : 0);
    for (;;) { steps.push({ i0: i0 + o.row, i1: r1, c0: o.c, c1, jump: !!o.jump, cost: cost * (r1 - i0 - o.row) / (i1 - i0) }); if (!o.via) break; r1 = i0 + o.row; c1 = o.via.c; o = o.via.o; }
  }
  return steps.reverse();
}

/**
 * Puts the sounds of known words on the time line. seq: sounds; rows f0 to f1.
 * Between two sounds there can be silence, and a long sound can be written several times.
 */
export function place(L, f0, f1, seq) {
  const n = seq.length, S = 2 * n + 1, F = f1 - f0; if (F < 1 || !n) return null;
  let p = new Float32Array(S).fill(-1e9), r = new Float32Array(S); const B = new Uint8Array(F * S), lp = (t, v) => Math.max(-11, L[(f0 + t) * NV + v]);
  p[0] = lp(0, 0); p[1] = lp(0, seq[0]);
  for (let t = 1; t < F; t++) {
    const pad = lp(t, 0);
    for (let s = 0; s < S; s++) {
      let v = p[s], b = 0;
      if (s & 1) {
        if (p[s - 1] > v) { v = p[s - 1]; b = 1; } if (s > 1 && p[s - 2] > v) { v = p[s - 2]; b = 2; } if (p[s + 1] > v) { v = p[s + 1]; b = 3; }
        if (s > 2 && p[s - 3] - 7 > v) { v = p[s - 3] - 7; b = 4; }
        r[s] = v + lp(t, seq[s >> 1]);
      } else { if (s && p[s - 1] > v) { v = p[s - 1]; b = 1; } r[s] = v + pad; }
      B[t * S + s] = b;
    }
    [p, r] = [r, p];
  }
  let s = p[S - 1] > p[S - 2] ? S - 1 : S - 2; const score = p[s], a = new Int32Array(n).fill(-1), b = new Int32Array(n).fill(-1);
  for (let t = F - 1; t >= 0; t--) {
    if (s & 1) { const i = s >> 1; a[i] = f0 + t; if (b[i] < 0) b[i] = f0 + t; }
    const k = B[t * S + s]; s = k === 0 ? s : k === 1 ? s - 1 : k === 2 ? s - 2 : k === 3 ? s + 1 : s - 3;
  }
  for (let i = 0; i < n; i++) if (a[i] < 0) { a[i] = b[i] = i ? b[i - 1] : f0; }
  return { score, a, b };
}

/** Loudness every 10 ms, in dB. x: 16 kHz sound, from -1 to 1. */
export function loudness(x) {
  const n = Math.floor(x.length / 160), e = new Float32Array(n), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * 160; j < i * 160 + 160; j++) s += x[j] * x[j]; e[i] = 10 * Math.log10(s / 160 + 1e-9); }
  for (let i = 0; i < n; i++) o[i] = (e[Math.max(0, i - 1)] + e[i] + e[Math.min(n - 1, i + 1)]) / 3; return o;
}

// the model writes a sound a little after it starts: measured on real recitation
const LATE = 30; // in 10 ms
const lateOf = (sym) => { const o = new Float32Array(NV).fill(0.3); for (const c of 'سشصز') o[sym[c]] = 0.37; o[sym['ء']] = 0.35; return o; };

/** How badly the heard sounds h fit the start of the text t. free: the first heard sound may be the rest of the one before. */
function fit(q, h, t, free) {
  const n = h.length, m = Math.min(t.length, n + 3); let p = new Float32Array(m + 1), r = new Float32Array(m + 1); for (let j = 0; j <= m; j++) p[j] = j * DEL;
  for (let i = 0; i < n; i++) { const ins = !i && free ? 0 : INS; r[0] = p[0] + ins; for (let j = 1; j <= m; j++) r[j] = Math.min(p[j - 1] + q.sub[h[i] * NV + t[j - 1]], p[j] + ins, r[j - 1] + DEL); [p, r] = [r, p]; }
  return Math.min(...p);
}
/** There is a gap before the sound j, where the text is near the column c1: the word boundary that belongs there (its column), or 0 when the gap is inside a word. */
function border(q, d, c1, j, i0, i1, c0, low) {
  const N = 5, T = q.T, back = (l) => Array.from(l).reverse(), once = (l) => l.filter((x, i) => !i || x !== l[i - 1]).slice(0, N), before = once(back(d.id.subarray(Math.max(i0, j - 3 * N), j))), after = once(Array.from(d.id.subarray(j, Math.min(i1, j + 3 * N)))) /* a held sound counts once */, again = d.id[j] === d.id[j - 1];
  const upTo = (c) => back(T.subarray(Math.max(0, c - 9), c)), from = (c) => T.subarray(c, c + 9); let inside = 1e9, best = 1e9, at = 0;
  for (const o of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const c = c1 + o; if (c <= c0 || c >= T.length) continue; const x = fit(q, before, upTo(c)), y = fit(q, after, from(c)); inside = Math.min(inside, x + Math.min(y, again ? fit(q, after, from(c), true) : 1e9));
    const w = q.tw[c]; if (q.t0[w] !== c) continue;
    const z = Math.min(x, fit(q, before, [...back(q.P[w - 1]), ...upTo(q.t0[w - 1])])) + Math.min(y, fit(q, after, [...q.S[w], ...from(q.t0[w + 1])])); if (z < best - 1e-4) { best = z; at = c; }
  }
  return best <= inside + (low >= 0.42 ? 1.3 : 0.01) ? at : 0;
}

/**
 * The whole reading. L: the sound probabilities, n: rows, E: loudness.
 * Returns the parts between two stops: {kind, w0, w1, start, end, words: [[word, start, end, how sure]], sure, back, skip}
 */
export function read(q, L, n, E, { pause = 0.4, left = 0.1, right = 0.2, onStep } = {}) {
  const late = lateOf(q.sym), d = decode(L, n), steps = follow(q, d, onStep), out = [], T = n / FPS;
  /** How long the voice is away between two rows: {low, l, r} in seconds. */
  const away = (b, a) => {
    const g0 = Math.max(0, b * 4 - LATE), g1 = a === null ? Math.min(E.length, g0 + 300) : a * 4 - LATE + 4;
    const near = Array.from(E.subarray(Math.max(0, g0 - 300), Math.min(E.length, g1 + 300))).sort((x, y) => x - y), lv = near[Math.floor(near.length * 0.85)] || 0; let mi = 1e9, at = g0;
    for (let y = g0; y < Math.min(E.length, g1); y++) if (E[y] < mi) { mi = E[y]; at = y; }
    let l = at, r = at; if (mi < lv - 8) { while (l > Math.max(0, g0 - 45) && E[l - 1] < lv - 8) l--; /* the last sound may be written late, in the quiet */ while (r < g1 && r + 1 < E.length && E[r + 1] < lv - 8) r++; }
    return { low: (r - l) / 100, l: l / 100, r: r / 100, deep: lv - mi };
  };
  // 1. pieces that surely start and end at a word
  const chunks = []; let cur = null;
  const close = () => { if (cur) { if (cur.c1 <= cur.c0) { const p = chunks.at(-1); if (p && !p.noise) { p.i1 = cur.i1; p.link = false; } cur = null; return; } cur.w0 = q.tw[cur.c0]; const l = q.tw[cur.c1 - 1]; cur.w1 = cur.c1 - q.t0[l] >= (q.t0[l + 1] - q.t0[l]) * 0.4 || l === cur.w0 ? l : l - 1; chunks.push(cur); cur = null; } };
  steps.forEach((s, k) => {
    if (s.noise) { close(); if (s.i1 - s.i0 > 3) chunks.push({ noise: true, i0: s.i0, i1: s.i1 }); return; }
    if (cur && s.jump) close();
    if (!cur) cur = { c0: s.c0, i0: s.i0, jump: s.jump, cost: 0 };
    cur.c1 = s.c1; cur.i1 = s.i1; cur.cost += s.cost;
    const nx = steps[k + 1]; if (!nx || nx.noise || nx.jump) return close();
    if (d.a[nx.i0] - d.b[s.i1 - 1] < 7) return;
    let to = nx.i1; for (let j = k + 2; to < nx.i0 + 5 && steps[j] && !steps[j].noise && !steps[j].jump && d.a[steps[j].i0] - d.b[steps[j].i0 - 1] < 12; j++) to = steps[j].i1; // the sounds before and after, also over smaller gaps
    const low = away(d.b[s.i1 - 1], d.a[nx.i0]).low, nn = steps[k + 2];
    if (low < 0.42 && nx.i1 - nx.i0 <= 2 && nn && !nn.noise && !nn.jump && away(d.b[nx.i1 - 1], d.a[nn.i0]).low >= 0.42) return; // the real pause comes a sound or two later
    const c = border(q, d, s.c1, nx.i0, cur.i0, to, cur.c0, low);
    if (c) { const v = cur; v.w0 = q.tw[v.c0]; v.w1 = q.tw[c] - 1; v.link = true; chunks.push(v); cur = { c0: c, i0: nx.i0, cost: 0 }; }
  });
  close();
  // 2. the exact place of every sound, and whether the reciter stopped after each piece
  const forms = (w0, w1, first, last) => { const seq = [], at = []; for (let w = w0; w <= w1; w++) { let f = w === w0 ? first : w === w1 ? last : q.C[w]; if (w === w0 && w0 === w1) f = first === q.S[w] ? both(q, w, last === q.P[w]) : last; let k = 0; if (seq.length && f[0] === seq[seq.length - 1] && f.length > 1) k = 1; at.push(seq.length - (k && f.length === 1 ? 1 : 0)); for (; k < f.length; k++) seq.push(f[k]); } return { seq, at }; };
  chunks.forEach((c, k) => {
    const pv = chunks[k - 1], nx = chunks[k + 1]; c.f0 = Math.max(0, pv ? d.b[pv.i1 - 1] + 1 : d.a[c.i0] - 12); c.f1 = Math.min(n, nx ? d.a[nx.i0] : d.b[c.i1 - 1] + 12); if (c.noise) return;
    const gap = nx ? (d.a[nx.i0] - d.b[c.i1 - 1]) / FPS : 9; Object.assign(c, away(d.b[c.i1 - 1], nx ? d.a[nx.i0] : null));
    const P = q.P[c.w1], C = q.C[c.w1], start = !pv || !pv.link || pv.stop ? q.S[c.w0] : q.C[c.w0], fp = forms(c.w0, c.w1, start, P), rp = place(L, c.f0, c.f1, fp.seq); let best = rp, form = fp, tell = 0;
    if (c.link && P !== C) { const fc = forms(c.w0, c.w1, start, C), rc = place(L, c.f0, c.f1, fc.seq); if (rc && rp) { tell = rp.score - rc.score; if (tell < 0) { best = rc; form = fc; } } }
    c.tell = tell; const end = nx && !nx.noise && c.link && q.a[c.w1] !== q.a[c.w1 + 1], mark = /[\u06D6-\u06DB]/.test(q.ar[c.w1]);
    c.stop = !c.link || Math.min(2, (c.low - pause) * 10) + Math.max(-8, Math.min(8, tell)) / (tell < 0 ? 3 : 5) + Math.max(-1.2, Math.min(0, (c.deep - 17) / 4)) + Math.max(-1, Math.min(2.5, (gap - 0.45) * 3)) + (end ? 1 : mark ? 0.5 : 0) > 0;
    c.gap = gap; if (!best) return; c.words = [];
    for (let w = c.w0; w <= c.w1; w++) { const i = form.at[w - c.w0], j = w < c.w1 ? form.at[w + 1 - c.w0] : form.seq.length; let p = 0, m = 0; for (let x = i; x < Math.max(j, i + 1); x++) { let v = -20; for (let t = best.a[x]; t <= best.b[x]; t++) v = Math.max(v, L[t * NV + form.seq[x]]); p += Math.exp(v); m++; } c.words.push([w, Math.max(0, best.a[i] / FPS - late[form.seq[i]]), 0, p / m]); }
  });
  // 3. the parts between the stops
  let seg = null; const end = (t) => { if (seg) { seg.end = Math.max(t, seg.words.at(-1)[1] + 0.1); seg.words.forEach((w, i, l) => { w[2] = i + 1 < l.length ? l[i + 1][1] : seg.end; }); out.push(seg); seg = null; } };
  chunks.forEach((c, k) => {
    const pv = chunks[k - 1];
    if (c.noise) { end(pv ? pv.l : 0); out.push({ kind: 'noise', start: d.a[c.i0] / FPS, end: d.b[c.i1 - 1] / FPS, words: [], sure: 0 }); return; }
    if (!c.words) return; const kind = c.w0 >= q.nq ? q.a[c.w0] : 'ayah';
    if (seg && (pv.stop || !pv.link)) end(pv.low > 0.06 ? pv.l : pv.link || pv.gap > 0.3 ? c.words[0][1] : c.words[0][1]);
    if (!seg) {
      const t = c.words[0][1], r = pv && !pv.noise && pv.low > 0.06 && pv.r < t + 0.15 && pv.r > t - 0.2 ? pv.r : t; c.words[0][1] = Math.max(0, Math.min(t, r));
      seg = { kind, w0: c.w0, start: c.words[0][1], words: [] }; const old = [...out].reverse().find((s) => s.kind === 'ayah');
      if (kind === 'ayah' && old) { if (c.w0 <= old.w1 && c.w0 > old.w1 - 60) seg.back = true; else if (c.w0 > old.w1 + 1 && c.w0 <= old.w1 + 60 && q.s[c.w0] === q.s[old.w1]) seg.skip = [old.w1 + 1, c.w0 - 1]; }
    }
    seg.words.push(...c.words); seg.w1 = c.w1;
    if (k === chunks.length - 1) end(c.low > 0.06 ? c.l : Math.min(T, d.b[c.i1 - 1] / FPS + 0.2));
  });
  for (const s of out) if (s.words.length) { let a = 0, m = 0; for (const w of s.words) { const k = q.C[w[0]].length; a += w[3] * k; m += k; } s.sure = a / m; }
  // a part never runs past the start of the next one
  out.forEach((s, i) => { const nx = out[i + 1]; if (!nx || s.end <= nx.start) return; s.end = Math.max(s.start + 0.05, nx.start); const w = s.words.at(-1); if (w) { w[1] = Math.min(w[1], s.end - 0.05); w[2] = s.end; if (s.words.length > 1) s.words.at(-2)[2] = Math.min(s.words.at(-2)[2], w[1]); } });
  // a little air around every part, never over its neighbour
  const air = out.map((s, i) => [Math.min(left, i ? Math.max(0, (s.start - out[i - 1].end) / 3) : s.start), Math.min(right, i + 1 < out.length ? Math.max(0, (out[i + 1].start - s.end) * 2 / 3) : Math.max(0, T - s.end))]);
  out.forEach((s, i) => { s.start -= air[i][0]; s.end += air[i][1]; });
  return { parts: out, heard: d.id.length, chunks, d };
}
/** A word said alone: it starts as after a stop, and ends as before one. */
function both(q, w, stop) {
  const S = q.S[w], C = q.C[w], P = q.P[w]; if (!stop) return S; if (P === C) return S; if (S === C) return P;
  let k = 0; while (k < S.length && k < C.length && S[S.length - 1 - k] === C[C.length - 1 - k]) k++; return Uint8Array.from([...S.slice(0, S.length - k), ...P.slice(C.length - k)]);
}
