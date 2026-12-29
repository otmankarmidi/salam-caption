// The files to save: SRT captions, and the file Quran Caption makes its captions from.

const pad = (n, k = 2) => String(n).padStart(k, '0');
const stamp = (t) => { const m = Math.max(0, Math.round(t * 1000)); return `${pad(Math.floor(m / 3600000))}:${pad(Math.floor(m / 60000) % 60)}:${pad(Math.floor(m / 1000) % 60)},${pad(m % 1000, 3)}`; };
const digits = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
/** The words as written in the mushaf, with the ayah number after the last word of an ayah. No brackets: the Quran fonts draw their own frame around the number. */
export const text = (words, numbers) => words.map((w) => w.ar + (numbers && w.last ? ' ' + digits(w.a) : '')).join(' ');

/** One caption per 'phrase' (between two stops), 'ayah' or 'word': [{start, end, words}] */
export function cues(parts, per) {
  const said = parts.filter((p) => p.words.length); if (per === 'phrase') return said;
  if (per === 'word') return said.flatMap((p) => p.words.map((w) => ({ start: w.start, end: w.end, words: [w] })));
  const out = []; let was = null;
  for (const p of said) p.words.forEach((w, i) => {
    const key = w.s + ':' + w.a, start = i ? w.start : p.start, end = i + 1 < p.words.length ? w.end : p.end;
    if (key !== was) out.push({ start, end, words: [] }); was = key; const c = out.at(-1); c.end = end; if (!c.words.some((o) => o.w === w.w)) c.words.push(w); // a repeated phrase is written once
  });
  for (const c of out) c.words.sort((a, b) => a.w - b.w); return out;
}
export const srt = (parts, per, numbers) => cues(parts, per).map((c, i) => `${i + 1}\r\n${stamp(c.start)} --> ${stamp(Math.max(c.end, c.start + 0.001))}\r\n${text(c.words, numbers)}\r\n`).join('\r\n');

/** For Quran Caption: Auto-segment, Cloud, Import Hugging Face JSON. Word times count from the start of their phrase. */
export function captionFile(parts) {
  const r = (n) => Math.round(n * 1000) / 1000, segments = [];
  for (const p of parts) {
    if (!p.words.length) continue; const groups = []; for (const w of p.words) { if (!groups.length || groups.at(-1)[0].s !== w.s) groups.push([]); groups.at(-1).push(w); }
    groups.forEach((g, k) => {
      const a = k ? g[0].start : p.start, z = k + 1 < groups.length ? g.at(-1).end : p.end, own = p.kind === 'ayah', ref = (w) => `${w.s}:${w.a}:${w.i}`;
      segments.push({ segment: segments.length + 1, time_from: r(a), time_to: r(z), ref_from: own ? ref(g[0]) : '', ref_to: own ? ref(g.at(-1)) : '', matched_text: text(g), confidence: r(p.sure), has_missing_words: !!p.skip && !k, error: null, ...(own ? {} : { special_type: p.kind }),
        words: own ? g.map((w) => ({ location: ref(w), start: r(w.start - a), end: r(w.end - a), word: w.ar })) : [] });
    });
  }
  return JSON.stringify({ audio_id: 'salam-detect', segments }, null, 1);
}

export function download(name, content, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
