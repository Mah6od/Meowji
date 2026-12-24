import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { judge } from '../js/ai/catScore.js';

const dir = new URL('../models/yamnet/', import.meta.url);
const read = name => readFileSync(new URL(name, dir), 'utf8');
const config = JSON.parse(read('detector.json'));
const frames = (...cat) => cat.flatMap(v => [0.9, v]);
const toy = { class_index: 1, threshold: 0.5 };

test('score is the mean of the Cat class over frames, inclusive threshold', () => {
  assert.deepEqual(judge(frames(0.9, 0.1), 2, toy), { is_cat: true, cat_score: 0.5 });
  assert.deepEqual(judge(frames(0.99, 0, 0), 2, toy), { is_cat: false, cat_score: 0.33 });
  assert.equal(judge(frames(0.49999), 2, toy).is_cat, false);
});
test('configured index is YAMNet’s Cat class, at 0.5', () => {
  assert.equal(read('yamnet_class_map.csv').split(/\r?\n/)[config.class_index + 1].split(',')[2], config.class_name);
  assert.equal(config.class_name, 'Cat');
  assert.equal(config.threshold, 0.5);
});
test('every weight shard is present and complete', () => {
  for (const group of JSON.parse(read('model.json')).weightsManifest) {
    const expected = group.weights.reduce((sum, w) => sum + w.shape.reduce((a, b) => a * b, 1) * 4, 0);
    assert.equal(group.paths.reduce((sum, p) => sum + statSync(new URL(p, dir)).size, 0), expected);
  }
});
