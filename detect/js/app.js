import { toSound, toWav, record } from './audio.js';
import { getModel, hasModel, listen, dismiss, most, MODEL_MB } from './listen.js';
import { srt, captionFile, download } from './save.js';

const $ = (id) => document.getElementById(id), audio = $('audio');
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const store = { get(k) { try { return localStorage.getItem('salam-detect-' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('salam-detect-' + k, v); } catch { /* private window */ } } };
const clock = (t, f = 0) => { t = Math.max(0, t); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = f ? (Math.floor(t * 10) / 10 % 60).toFixed(1).padStart(4, '0') : String(Math.floor(t % 60)).padStart(2, '0'); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + s; };
const NAMES = { "Isti'adha": "Isti'adha", Basmala: 'Basmala', Amin: 'Amin', Takbir: 'Takbir', Tahmeed: "Sami'a Allahu liman hamidah", Tasleem: 'Tasleem', Sadaqa: 'Sadaqa Allahu al-azim' };
const NORMAL = { pause: 0.4, left: 0.1, right: 0.2 };
const how = { ...NORMAL }; for (const k of Object.keys(NORMAL)) { const v = parseFloat(store.get(k)); if (v >= 0 && v <= 1) how[k] = v; }

let parts = [], words = [], names = [], loud = null, file = null, length = 0, run = 0, url = null;

// ---------- pages ----------
const show = (id) => { for (const p of ['start', 'work', 'result']) $(p).hidden = p !== id; $('again').hidden = id !== 'result'; if (id !== 'result') audio.pause(); scrollTo(0, 0); };
const say = (t) => { $('msg').firstElementChild.textContent = t; $('msg').hidden = !t; };
$('msg').lastElementChild.onclick = () => say('');
const step = (title, note = '', part = null) => { $('step').textContent = title; $('note').textContent = note; $('fill').style.width = part === null ? '0' : (part * 100).toFixed(1) + '%'; };
$('wave').innerHTML = Array.from({ length: 64 }, (_, i) => { const h = (Math.sin(i * 0.33) * 0.5 + 0.6) * (Math.sin(i * 1.7) * 0.3 + 0.7) * (i % 21 > 18 ? 0.08 : 1) * 40 + 3; return `<path d="M${i * 10 + 5} ${48 - h}V${48 + h}"/>`; }).join('');

// ---------- the reader ----------
let reader = null, answer = null, line = Promise.resolve();
/** Asks the reader; one question at a time. */
const ask = (m, move) => (line = line.catch(() => {}).then(() => new Promise((ok, no) => {
  if (!reader) { reader = new Worker(new URL('./reader.js', import.meta.url), { type: 'module' }); reader.onmessage = ({ data }) => data.error ? answer.no(new Error(data.error)) : answer.ok(data); reader.onerror = (e) => answer.no(new Error(e.message || 'The reader stopped.')); }
  answer = { ok, no }; reader.postMessage(m, move || []);
})));

// ---------- one recording ----------
async function start(f) {
  if (!store.get('agreed')) { $('notice').showModal(); await new Promise((ok) => { $('notice').onclose = ok; }); if (!store.get('agreed') && !agreed) return; }
  const me = ++run, off = () => me !== run; file = f; say(''); show('work'); step('Opening the recording', f.name);
  try {
    const kept = await hasModel(), getting = kept ? null : getModel((got, all) => { if (off()) return; step('Downloading the AI model', `${Math.round(got / 1e6)} of ${MODEL_MB} MB. Only this first time; then it stays in this browser.`, got / all); }), quiet = getting?.catch(() => {});
    const x = await toSound(f, (p) => { if (!off() && kept) step('Opening the recording', f.name, p); }); if (off()) return; length = x.length / 16000;
    if (length < 1) throw new Error('This recording is too short.');
    let top = 0; for (let i = 0; i < x.length; i += 7) top = Math.max(top, Math.abs(x[i])); if (top < 0.001) throw new Error('This recording is silent.');
    await quiet; const model = await (getting || getModel()); if (off()) return;
    const wav = toWav(x), copy = x.slice(); loud = (await ask({ x: copy }, [copy.buffer])).loud; if (off()) return;
    let t0 = 0; step('Starting the AI', `Recording of ${clock(length)}.`);
    const L = await listen(model, x, (p) => { if (off()) return; t0 ||= performance.now(); const gone = (performance.now() - t0) / 1000, left = p > 0.05 ? gone / p - gone : 0; step('Listening to the recitation', `Recording of ${clock(length)}.` + (left > 1 ? ` About ${left < 90 ? Math.ceil(left / 5) * 5 + ' seconds' : Math.round(left / 60) + ' minutes'} left.` : ''), p); });
    if (off()) return; step('Finding the ayahs', '', 1);
    if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(wav); audio.src = url;
    take(await ask({ L, how }, [L.buffer])); if (off()) return; show('result'); draw();
    if (!parts.some((p) => p.words.length)) { show('start'); say('No recitation of the Quran was recognised in this recording.'); }
  } catch (e) { if (!off()) { dismiss(); show('start'); say(e.message || String(e)); } }
}
$('stop').onclick = () => { run++; dismiss(); show('start'); };
$('again').onclick = () => show('start');

const ref = (p) => { const a = p.words[0], z = p.words.at(-1), all = a.i === 1 && z.last; return p.kind !== 'ayah' ? NAMES[p.kind] || p.kind : `${names[a.s - 1]?.[1] || 'Surah ' + a.s} ${a.s}:${a.a}${z.a !== a.a || z.s !== a.s ? `–${z.s !== a.s ? z.s + ':' : ''}${z.a}` : ''}${all ? '' : `, word${a.w === z.w ? ' ' + a.i : `s ${a.i}–${z.i}`}`}`; };
const marks = '٠١٢٣٤٥٦٧٨٩';

function take(d) {
  parts = d.parts; names = d.names; words = []; const own = parts.filter((p) => p.kind === 'ayah'), list = $('list'); list.textContent = '';
  parts.forEach((p, k) => {
    const go = el('button', { title: 'Play this part' }); go.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'; go.setAttribute('aria-label', 'Play this part'); go.onclick = () => play(p.start, p.end);
    const n = Math.round(p.sure * 100), head = el('div', { className: 'head' }, el('b', { textContent: p.words.length ? ref(p) : 'Not recognised' }), el('span', { className: 't', textContent: `${clock(p.start, 1)} to ${clock(p.end, 1)}` }), p.back ? el('span', { className: 'flag', textContent: 'Repeated' }) : null, p.skip ? el('span', { className: 'flag bad', textContent: 'Words missing before this' }) : null, p.words.length ? el('span', { className: 'sure' + (n < 70 ? ' low' : n < 90 ? ' mid' : ''), textContent: n + '% sure' }) : null);
    const box = el('article', { className: 'part' }, go, head); p.box = box; p.n = k;
    if (p.words.length) {
      const ar = el('div', { className: 'ar', lang: 'ar' });
      for (const w of p.words) { const s = el('span', { textContent: w.ar, title: `${clock(w.start, 1)}, ${Math.round(w.sure * 100)}% sure` }); if (w.sure < 0.4) s.className = 'low'; s.onclick = () => play(w.start); w.box = s; w.part = p; words.push(w); ar.append(w.last && p.kind === 'ayah' ? el('span', { className: 'end' }, s, el('i', { textContent: String(w.a).replace(/\d/g, (c) => marks[c]) })) : s, ' '); }
      box.append(ar);
    }
    if (p.skip) box.append(el('div', { className: 'gone' }, 'Not heard: ', el('span', { lang: 'ar', textContent: p.skip.map((w) => w.ar).join(' ') })));
    list.append(box);
  });
  const all = own.flatMap((p) => p.words), a = all[0], z = all.at(-1), surahs = [...new Set(all.map((w) => w.s))];
  $('title').textContent = !a ? 'Result' : surahs.length === 1 ? `Surah ${names[a.s - 1][1]}, ayah${a.a === z.a ? ' ' + a.a : `s ${Math.min(...all.map((w) => w.a))} to ${Math.max(...all.map((w) => w.a))}`}` : `${surahs.length} surahs, from ${names[surahs[0] - 1][1]} to ${names[surahs.at(-1) - 1][1]}`;
  const back = parts.filter((p) => p.back).length, gone = parts.reduce((n, p) => n + (p.skip?.length || 0), 0), check = parts.filter((p) => !p.words.length || p.sure < 0.9).length;
  $('sum').textContent = `${own.length} phrases and ${all.length} words in ${clock(length)}. ${back ? back + ' repeated. ' : ''}${gone ? gone + ' words not heard. ' : 'No missing words. '}${check ? check + ' to check.' : ''}`;
}

// ---------- the player ----------
let until = null, lit = null, now = null;
const play = (t, to = null) => { until = to; audio.currentTime = Math.min(length, Math.max(0, t)); audio.play().catch(() => {}); draw(); };
const toggle = () => { until = null; if (audio.paused) audio.play().catch(() => {}); else audio.pause(); };
$('play').onclick = toggle;
audio.onplay = audio.onpause = () => { const on = !audio.paused; $('play').lastElementChild.textContent = on ? 'Pause' : 'Play'; $('play').querySelector('path').setAttribute('d', on ? 'M8 5v14M16 5v14' : 'M7 4v16l13-8z'); if (on) requestAnimationFrame(tick); };
audio.onseeked = () => draw();
const tick = () => { if (until !== null && audio.currentTime >= until) { until = null; audio.pause(); } draw(); if (!audio.paused) requestAnimationFrame(tick); };
const at = (l, t) => { let a = 0, b = l.length - 1, r = -1; while (a <= b) { const m = (a + b) >> 1; if (l[m].start <= t) { r = m; a = m + 1; } else b = m - 1; } return r; };

function draw() {
  if ($('result').hidden) return; const t = audio.currentTime || 0, w = words[at(words, t)], on = w && t < w.end ? w : null, k = at(parts, t), p = k >= 0 && t < parts[k].end ? parts[k] : null;
  if (on !== lit) { lit?.box.classList.remove('on'); on?.box.classList.add('on'); lit = on; }
  if (p !== now) { now?.box.classList.remove('now'); p?.box.classList.add('now'); now = p; if (p && !audio.paused && $('follow').checked) p.box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  $('time').textContent = `${clock(t, 1)} of ${clock(length)}`; near(t); whole(t);
}
const board = (c) => { const r = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = +c.getAttribute('height'); if (!c.h) { c.h = h; c.style.height = h + 'px'; } if (c.width !== Math.round(w * r) || c.style.height !== c.h + 'px') { c.width = Math.round(w * r); } if (c.R !== c.width) { c.height = Math.round(c.h * r); c.R = c.width; } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, c.h); return [g, w, c.h]; };
const colour = (p) => !p.words.length ? '#6d7f83' : p.sure < 0.7 ? '#ff9a8a' : p.kind !== 'ayah' ? '#7cc7ff' : p.back || p.sure < 0.9 ? '#ffd58a' : '#4be0b0';
let base = null; const level = (i) => { if (base?.of !== loud) { const s = Array.from(loud).filter((_, j) => j % 11 === 0).sort((a, b) => a - b); base = { of: loud, hi: s[Math.floor(s.length * 0.97)] || 0 }; } return Math.max(0.02, Math.min(1, 1 + (loud[i] - base.hi) / 38)); };

let span = 16;
/** 16 seconds around the present moment: the sound, the parts and their words. */
function near(t) {
  const [g, W, H] = board($('near')); span = Math.max(6, Math.min(16, W / 62)); const t0 = t - span * 0.35, X = (s) => (s - t0) / span * W, mid = H - 46, top = 34; g.fillStyle = '#061d23'; g.fillRect(0, 0, W, H);
  for (let i = Math.max(0, at(parts, t0)); i < parts.length && parts[i].start < t0 + span; i++) { const p = parts[i], a = X(p.start), b = X(p.end); if (b < 0) continue; g.fillStyle = colour(p) + (p === now ? '40' : '22'); g.beginPath(); g.roundRect(a, 4, b - a, H - 8, 8); g.fill(); }
  g.fillStyle = '#9fc4bd'; for (let x = 0; x < W; x += 3) { const i = Math.floor((t0 + x / W * span) * 100); if (i < 0 || i >= loud.length) continue; const h = level(i) * top; g.fillRect(x, mid - h, 2, h * 2); }
  g.textAlign = 'center'; g.direction = 'rtl'; g.textBaseline = 'middle';
  for (let i = Math.max(0, at(words, t0)); i < words.length && words[i].start < t0 + span; i++) { const w = words[i], a = X(w.start), b = X(w.end); if (b < 0) continue; g.fillStyle = '#ffffff50'; g.fillRect(a, 46, 1, H - 54); g.fillStyle = w === lit ? '#4be0b0' : '#f1f7f4'; g.font = '21px Hafs'; const n = g.measureText(w.ar).width; if (n > b - a - 4) g.font = `${Math.max(11, 21 * (b - a - 4) / n)}px Hafs`; g.fillText(w.ar, (a + b) / 2, 26); }
  g.fillStyle = '#fff'; g.fillRect(W * 0.35 - 1, 0, 2, H);
}
/** The whole recording. */
function whole(t) {
  const [g, W, H] = board($('all')); g.fillStyle = '#0b2f36'; g.fillRect(0, 0, W, H); for (const p of parts) { g.fillStyle = colour(p); g.fillRect(p.start / length * W, 12, Math.max(1, (p.end - p.start) / length * W - (p.end - p.start) / length * W * 0.06), H - 24); } g.fillStyle = '#fff'; g.fillRect(Math.min(W - 3, t / length * W - 1), 0, 3, H);
}
$('all').onclick = (e) => { const r = $('all').getBoundingClientRect(), t = (e.clientX - r.left) / r.width * length; until = null; audio.currentTime = t; parts[Math.max(0, at(parts, t))]?.box.scrollIntoView({ block: 'nearest' }); };
$('near').onclick = (e) => { const r = $('near').getBoundingClientRect(); until = null; audio.currentTime = Math.max(0, audio.currentTime + ((e.clientX - r.left) / r.width - 0.35) * span); };
new ResizeObserver(() => draw()).observe($('near')); document.fonts.load('21px Hafs').then(draw, () => {});

// ---------- settings ----------
let late = 0;
const label = () => { for (const k of Object.keys(NORMAL)) { $(k).value = how[k]; $(k + 'V').textContent = how[k].toFixed(2) + ' s'; } };
const change = () => { label(); for (const k of Object.keys(NORMAL)) store.set(k, how[k]); clearTimeout(late); late = setTimeout(async () => { const me = run; try { const d = await ask({ how }); if (me === run) { lit = now = null; take(d); draw(); } } catch (e) { say(e.message); } }, 200); };
for (const k of Object.keys(NORMAL)) $(k).oninput = () => { how[k] = +$(k).value; change(); };
$('reset').onclick = () => { Object.assign(how, NORMAL); change(); }; label();

// ---------- saving ----------
const name = () => (file?.name || 'recitation').replace(/\.[^.]+$/, ''), PER = { phrase: '', ayah: ' ayahs', word: ' words' };
$('srt').onclick = () => download(name() + PER[$('per').value] + '.srt', srt(parts, $('per').value, $('numbers').checked), 'application/x-subrip');
$('qc').onclick = () => download(name() + ' - Quran Caption.json', captionFile(parts), 'application/json');

// ---------- opening ----------
$('pick').onclick = () => $('file').click();
$('file').onchange = () => { const f = $('file').files[0]; $('file').value = ''; if (f) start(f); };
const drop = $('drop'); let over = 0;
addEventListener('dragover', (e) => { e.preventDefault(); if (!$('start').hidden) { drop.classList.add('over'); clearTimeout(over); over = setTimeout(() => drop.classList.remove('over'), 200); } });
addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && $('work').hidden) start(f); });
let stopMic = null;
$('mic').onclick = async () => {
  const b = $('mic'), t = b.lastElementChild; if (stopMic) { const s = stopMic; stopMic = null; b.classList.remove('on'); t.textContent = 'Record with the microphone'; start(await s()); return; }
  try { say(''); stopMic = await record((s) => { if (stopMic) t.textContent = `Stop and find the ayahs (${clock(s)})`; }); b.classList.add('on'); t.textContent = 'Stop and find the ayahs (0:00)'; } catch (e) { say(e.message); }
};

let agreed = false; $('agree').onclick = () => { agreed = true; store.set('agreed', '1'); $('notice').close(); };
$('about').onclick = () => $('help').showModal(); $('closeHelp').onclick = () => $('help').close();
addEventListener('keydown', (e) => { if ($('result').hidden || /^(INPUT|SELECT|BUTTON|SUMMARY)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return; if (e.code === 'Space') { e.preventDefault(); toggle(); } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); until = null; audio.currentTime += e.code === 'ArrowLeft' ? -2 : 2; } });
if (!store.get('agreed')) $('notice').showModal();
if (typeof WebAssembly === 'undefined' || typeof OfflineAudioContext === 'undefined') say('This browser is too old for this tool. Use a recent Chrome, Edge, Firefox or Safari.');
window.salam = { start, get parts() { return parts; }, most };
