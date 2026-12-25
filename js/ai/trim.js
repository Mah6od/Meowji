// Selection maths and sample-accurate cutting. No DOM, so it can be tested in Node.
import { MIN_SECONDS } from './audioProcessor.js';

// Moving one edge never moves the other: it stops MIN_SECONDS short of it.
export function moveEdge({ start, end }, edge, time, duration) {
  if (!Number.isFinite(time)) return { start, end };
  return edge === 'start'
    ? { start: Math.max(0, Math.min(time, end - MIN_SECONDS)), end }
    : { start, end: Math.min(duration, Math.max(time, start + MIN_SECONDS)) };
}
// The whole recording is returned as is; otherwise a copy at the same rate and channel count.
export function cut(buffer, { start, end }, create = options => new AudioBuffer(options)) {
  const { sampleRate, numberOfChannels, length } = buffer;
  const wanted = Math.round(end * sampleRate) - Math.round(start * sampleRate);
  const size = Math.min(length, Math.max(wanted, Math.ceil(MIN_SECONDS * sampleRate)));
  const from = Math.max(0, Math.min(Math.round(start * sampleRate), length - size));
  if (from === 0 && size === length) return buffer;
  const out = create({ numberOfChannels, length: size, sampleRate });
  for (let c = 0; c < numberOfChannels; c++) out.getChannelData(c).set(buffer.getChannelData(c).subarray(from, from + size));
  return out;
}
export function peaks(samples, count) {
  const step = samples.length / count;
  const out = Array.from({ length: count }, (_, i) => {
    let peak = 0;
    for (let j = Math.floor(i * step); j < (i + 1) * step && j < samples.length; j++) peak = Math.max(peak, Math.abs(samples[j]));
    return peak;
  });
  // Scaled for display only, so quiet recordings are still visible.
  const top = Math.max(...out, 0.05);
  return out.map(p => p / top);
}
export function stamp(seconds) {
  const tenths = Math.round(seconds * 10);
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
}
