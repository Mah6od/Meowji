export const MIN_SECONDS = 0.5;
export const TOO_SHORT = 'That clip is too short. Use at least half a second of sound.';
export function validateFile(file) {
  if (!/\.(wav|mp3|m4a|ogg|webm)$/i.test(file.name)) return 'Choose a WAV, MP3, M4A, OGG or WebM file.';
  if (!file.size) return 'That file is empty.';
  return file.size > 10 * 1024 * 1024 ? 'That file is larger than 10 MB.' : '';
}
// Decode WAV files at their native rate, so the browser doesn't resample before we do.
function wavRate(bytes) {
  const view = new DataView(bytes);
  const tag = at => String.fromCharCode(...new Uint8Array(bytes, at, 4));
  if (bytes.byteLength < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return 0;
  for (let at = 12; at + 16 <= bytes.byteLength; at += 8 + view.getUint32(at + 4, true) + (view.getUint32(at + 4, true) & 1))
    if (tag(at) === 'fmt ') return view.getUint32(at + 12, true);
  return 0;
}
export async function decode(blob) {
  try {
    const bytes = await blob.arrayBuffer();
    return await new OfflineAudioContext(1, 1, wavRate(bytes) || 48000).decodeAudioData(bytes);
  } catch { throw new Error('This browser couldn’t read that audio. Try WAV or MP3.'); }
}

// Everything below is a port of training/preprocessing.py (written by notebook 03).
export function resample(x, from, c) {
  const to = c.sample_rate;
  if (from === to) return x;
  const cutoff = Math.min(1, to / from) * c.resampler.rolloff;
  const half = c.resampler.zero_crossings / cutoff;
  const out = new Float64Array(Math.floor(x.length * to / from));
  for (let i = 0; i < out.length; i++) {
    const t = i * from / to, first = Math.ceil(t - half);
    for (let k = first; k <= first + Math.floor(2 * half); k++) {
      const d = t - k;
      if (k < 0 || k >= x.length || Math.abs(d) > half) continue;
      const a = Math.PI * cutoff * d;
      out[i] += x[k] * cutoff * (a ? Math.sin(a) / a : 1) * (0.5 + 0.5 * Math.cos(Math.PI * d / half));
    }
  }
  return out;
}
function fixLength(x, c) {
  const n = c.num_samples;
  if (x.length > n) {
    const energy = new Float64Array(x.length + 1);
    x.forEach((v, i) => { energy[i + 1] = energy[i] + v * v; });
    let start = 0, best = -1;
    for (let i = 0; i + n <= x.length; i++)
      if (energy[i + n] - energy[i] > best) { best = energy[i + n] - energy[i]; start = i; }
    x = x.subarray(start, start + n);
  }
  const mean = x.reduce((a, v) => a + v, 0) / x.length;
  const centred = x.map(v => v - mean);
  const peak = centred.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
  if (!(peak >= c.silence_peak_threshold)) throw new Error('Audio is silent or too quiet to analyze.');
  const out = new Float64Array(n);
  out.set(centred.map(v => v / peak), Math.floor((n - centred.length) / 2));
  return out;
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let size = 2; size <= n; size *= 2) {
    for (let k = 0; k < size / 2; k++) {
      const wr = Math.cos(-2 * Math.PI * k / size), wi = Math.sin(-2 * Math.PI * k / size);
      for (let i = k; i < n; i += size) {
        const j = i + size / 2;
        const r = re[j] * wr - im[j] * wi, m = re[j] * wi + im[j] * wr;
        re[j] = re[i] - r; im[j] = im[i] - m;
        re[i] += r; im[i] += m;
      }
    }
  }
}
function filterbank(c) {
  const toMel = f => 2595 * Math.log10(1 + f / 700);
  const low = toMel(c.fmin), step = (toMel(c.fmax) - low) / (c.n_mels + 1);
  const edges = Array.from({ length: c.n_mels + 2 }, (_, i) => 700 * (10 ** ((low + i * step) / 2595) - 1));
  return Array.from({ length: c.n_mels }, (_, m) => Float64Array.from({ length: c.n_fft / 2 + 1 }, (_, i) => {
    const f = i * c.sample_rate / c.n_fft;
    return Math.max(0, Math.min((f - edges[m]) / (edges[m + 1] - edges[m]), (edges[m + 2] - f) / (edges[m + 2] - edges[m + 1])));
  }));
}
// channels: array of Float32Array. Output layout: [1, mel, time, 1].
export function extractLogMel(channels, rate, c) {
  if (channels[0].length / rate < MIN_SECONDS) throw new Error(TOO_SHORT);
  const mono = Float64Array.from(channels[0], (_, i) => channels.reduce((a, ch) => a + ch[i], 0) / channels.length);
  const segment = fixLength(resample(mono, rate, c), c);
  const frames = 1 + Math.floor((segment.length - c.n_fft) / c.hop_length);
  const window = Float64Array.from({ length: c.n_fft }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / c.n_fft));
  const bank = filterbank(c), db = new Float64Array(c.n_mels * frames);
  for (let t = 0; t < frames; t++) {
    const re = window.map((w, i) => w * segment[t * c.hop_length + i]), im = new Float64Array(c.n_fft);
    fft(re, im);
    bank.forEach((filter, m) => {
      const power = filter.reduce((a, w, i) => a + w * (re[i] ** 2 + im[i] ** 2), 0);
      db[m * frames + t] = 10 * Math.log10(Math.max(power, c.amin));
    });
  }
  const max = db.reduce((a, v) => Math.max(a, v));
  return { data: Float32Array.from(db, v => (Math.max(v - max, -c.top_db) + c.top_db) / c.top_db), dims: [1, c.n_mels, frames, 1] };
}
