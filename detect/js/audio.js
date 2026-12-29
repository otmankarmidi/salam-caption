// Opens a sound or video file, and gives its sound as the model wants it: one channel, 16000 samples per second.

const RATE = 16000, LONG = 600; // an mp3 longer than this (seconds) is opened in pieces, so a whole khatma part fits in memory
const BIT = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]], HZ = [44100, 48000, 32000];

/** The frames of an mp3 file, or null when it is not a clean mp3. */
function frames(b) {
  let p = 0; if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) p = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127));
  while (p < b.length - 4 && !(b[p] === 0xFF && (b[p + 1] & 0xE6) === 0xE2) && p < 1e6) p++;
  const at = []; let hz = 0, per = 0;
  while (p + 4 < b.length && b[p] === 0xFF && (b[p + 1] & 0xE6) === 0xE2) {
    const v = (b[p + 1] >> 3) & 3, k = BIT[v === 3 ? 0 : 1][b[p + 2] >> 4], r = (b[p + 2] >> 2) & 3; if (v === 1 || !k || r === 3) break;
    const f = HZ[r] / (v === 3 ? 1 : v === 2 ? 2 : 4), n = v === 3 ? 1152 : 576; if (hz && f !== hz) break; hz = f; per = n; at.push(p); p += Math.floor(n / 8 * k * 1000 / f) + ((b[p + 2] >> 1) & 1);
  }
  if (at.length < 50 || p < b.length * 0.98 - 200000) return null;
  let tag = false; for (let i = at[0] + 4; i < at[0] + 48; i++) { const s = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]); if (s === 'Xing' || s === 'Info') tag = true; }
  if (tag) at.shift(); return { at, end: p, hz, per, tag };
}

const open = async (buf) => {
  const a = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(buf), x = a.getChannelData(0).slice();
  if (a.numberOfChannels > 1) { const y = a.getChannelData(1); for (let i = 0; i < x.length; i++) x[i] = (x[i] + y[i]) / 2; } return x;
};

export async function toSound(file, onStep) {
  let buf; try { buf = await file.arrayBuffer(); } catch { throw new Error('This file is too big for the browser. Save only its sound as MP3, then open that.'); }
  const m = frames(new Uint8Array(buf));
  if (m && m.at.length * m.per / m.hz > LONG) {
    const { at, hz, per } = m, size = Math.round(LONG * hz / per), over = 12, skip = m.tag ? 1105 : 0, out = new Float32Array(Math.max(0, Math.floor((at.length * per - skip) / hz * RATE)));
    for (let k = 0; k < at.length; k += size) {
      const a = Math.max(0, k - over), z = Math.min(at.length, k + size + 2), x = await open(buf.slice(at[a], z < at.length ? at[z] : m.end)), lost = Math.round((z - a) * per / hz * RATE) - x.length; // the browser can drop the first samples
      const t0 = Math.round((k * per - skip) / hz * RATE), s0 = Math.round((a * per - skip) / hz * RATE) + lost, from = Math.max(0, t0, s0), to = Math.min(out.length, Math.round(((k + size) * per - skip) / hz * RATE));
      for (let i = from; i < to && i - s0 < x.length; i++) out[i] = x[i - s0]; onStep?.(Math.min(1, (k + size) / at.length));
    }
    return out;
  }
  try { return await open(buf); } catch { throw new Error('This file could not be opened. Use MP3, WAV, M4A, OGG, FLAC, MP4 or WEBM. If it is a long video, save only its sound as MP3 first.'); }
}

/** A light WAV of the same sound, for the player: jumping to a time is exact in it, which is not always so in an MP3. */
export function toWav(x) {
  const b = new DataView(new ArrayBuffer(44)), put = (p, s) => { for (let i = 0; i < 4; i++) b.setUint8(p + i, s.charCodeAt(i)); }, n = x.length * 2;
  put(0, 'RIFF'); b.setUint32(4, 36 + n, true); put(8, 'WAVE'); put(12, 'fmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); put(36, 'data'); b.setUint32(40, n, true);
  const s = new Int16Array(x.length); for (let i = 0; i < x.length; i++) s[i] = Math.max(-1, Math.min(1, x[i])) * 32767; return new Blob([b, s], { type: 'audio/wav' });
}

/** Records the microphone. Returns stop(), which gives the recording. */
export async function record(onTime) {
  let mic; try { mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true } }); } catch { throw new Error('The microphone is blocked or missing. Allow it for this page in the browser, then try again.'); }
  const r = new MediaRecorder(mic), parts = [], t0 = Date.now(), tick = setInterval(() => onTime((Date.now() - t0) / 1000), 250); r.ondataavailable = (e) => parts.push(e.data); r.start(1000);
  return () => new Promise((ok) => { r.onstop = () => { clearInterval(tick); mic.getTracks().forEach((t) => t.stop()); ok(new File(parts, 'recording.webm', { type: r.mimeType })); }; r.stop(); });
}
