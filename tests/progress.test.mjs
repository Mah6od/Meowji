import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, load, save, migrate } from '../js/storage/userProgress.js';
import { record, levelFor, doneToday } from '../js/gamification/progression.js';
import { extractLogMel } from '../js/ai/audioProcessor.js';

const memory = (init = {}) => ({ data: init, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } });
const day = n => new Date(2026, 11, n, 12);

test('levels', () => assert.deepEqual([0, 99, 100, 300, 1000].map(levelFor), [1, 1, 2, 3, 5]));
test('mission once a day, analysis XP capped, reset next day', () => {
  const s = record(fresh(), 'analyze', day(1));
  assert.equal(s.xp, 10 + 20 + 25);
  for (let i = 0; i < 6; i++) record(s, 'analyze', day(1));
  assert.equal(s.xp, 95);
  assert.deepEqual(doneToday(s, day(2)), []);
  record(s, 'analyze', day(2));
  assert.equal(s.xp, 125);
});
test('streak achievement, and a gap resets the streak', () => {
  const s = fresh();
  [1, 2, 3].forEach(n => record(s, 'journal', day(n)));
  assert.ok(s.achievements.includes('daily'));
  assert.equal(record(s, 'journal', day(9)).streak, 1);
});
test('persistence, corrupt, damaged and newer data', () => {
  const store = memory();
  save(store, record(fresh(), 'analyze', day(1)));
  assert.equal(load(store).state.xp, 55);
  const bad = memory({ 'meowji.progress': '{oops' });
  assert.equal(load(bad).state.xp, 0);
  assert.equal(bad.data['meowji.progress.corrupt'], '{oops');
  assert.equal(migrate({ xp: -4, journal: 'x' }).journal.length, 0);
  assert.equal(load(memory({ 'meowji.progress': '{"version":9}' })).writable, false);
});
test('short audio is refused', () => assert.throws(() => extractLogMel([new Float32Array(400)], 8000, {}), /too short/));
