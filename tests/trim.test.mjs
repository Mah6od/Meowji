import test from 'node:test';
import assert from 'node:assert/strict';
import { moveEdge, cut, peaks, stamp } from '../js/ai/trim.js';

const create = ({ numberOfChannels, length, sampleRate }) => {
  const data = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  return { numberOfChannels, length, sampleRate, duration: length / sampleRate, getChannelData: c => data[c] };
};
const ramp = (length = 80, channels = 2) => {
  const b = create({ numberOfChannels: channels, length, sampleRate: 10 });
  for (let c = 0; c < channels; c++) b.getChannelData(c).forEach((_, i, d) => { d[i] = i + c * 1000; });
  return b;
};

test('one edge moves alone and keeps half a second selected', () => {
  const s = { start: 2, end: 6 };
  assert.deepEqual(moveEdge(s, 'start', 9, 8), { start: 5.5, end: 6 });
  assert.deepEqual(moveEdge(s, 'start', -3, 8), { start: 0, end: 6 });
  assert.deepEqual(moveEdge(s, 'end', 0, 8), { start: 2, end: 2.5 });
  assert.deepEqual(moveEdge(s, 'end', 99, 8), { start: 2, end: 8 });
  assert.deepEqual(moveEdge(s, 'end', NaN, 8), s);
});
test('cut copies exact samples of every channel and leaves the original', () => {
  const b = ramp(), out = cut(b, { start: 2, end: 3 }, create);
  assert.deepEqual([...out.getChannelData(0)], [20, 21, 22, 23, 24, 25, 26, 27, 28, 29]);
  assert.equal(out.getChannelData(1)[0], 1020);
  assert.equal(b.length, 80);
  assert.equal(b.getChannelData(0)[0], 0);
});
test('the full selection is the original buffer; tiny ones are padded to the minimum', () => {
  const b = ramp();
  assert.equal(cut(b, { start: 0, end: 8 }, create), b);
  assert.equal(cut(b, { start: 7.9, end: 8 }, create).length, 5);
  assert.equal(cut(b, { start: 7.9, end: 8 }, create).getChannelData(0)[4], 79);
});
test('waveform peaks and timestamps', () => {
  assert.deepEqual(peaks(Float32Array.of(0, -0.5, 0.25, 0), 2), [1, 0.5]);
  assert.deepEqual(peaks(new Float32Array(4), 2), [0, 0]);
  assert.equal(stamp(65.04), '1:05.0');
  assert.equal(stamp(59.96), '1:00.0');
});
