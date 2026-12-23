import test from 'node:test';
import assert from 'node:assert/strict';
import { checkName, loadName, saveName, MAX_NAME } from '../js/storage/userName.js';
import { fresh, load, save, migrate } from '../js/storage/userProgress.js';
import { awardGame } from '../js/gamification/progression.js';

const memory = (init = {}) => ({ data: init, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } });

test('first visit, save, restore and update', () => {
  const store = memory();
  assert.equal(loadName(store).name, '');
  assert.equal(saveName(store, checkName('  Mahbod ').name), true);
  assert.equal(loadName(store).name, 'Mahbod');
  saveName(store, 'Sara');
  assert.equal(loadName(store).name, 'Sara');
});
test('empty and invisible input is refused', () => {
  for (const input of ['', '   ', '\n\t', '\u200c\u200c', '\u202e\u200b', null, 7])
    assert.equal(checkName(input).error, 'empty', JSON.stringify(input));
});
test('maximum length counts characters, not UTF-16 units', () => {
  assert.equal(checkName('a'.repeat(MAX_NAME)).name.length, MAX_NAME);
  assert.equal(checkName('a'.repeat(MAX_NAME + 1)).error, 'long');
  assert.ok(checkName('🐱'.repeat(MAX_NAME)).name);
});
test('Persian and English names, spacing and control characters', () => {
  assert.equal(checkName('مه‌بد').name, 'مه‌بد');
  assert.equal(checkName('  علی   رضا ').name, 'علی رضا');
  assert.equal(checkName("Mary-Jane O'Neil").name, "Mary-Jane O'Neil");
  assert.equal(checkName('Sa\u202era\u0000').name, 'Sara');
});
test('corrupt, invalid, newer or blocked storage', () => {
  for (const value of ['{oops', 'null', '"Sara"', '{"name":5}', '{"name":"   "}'])
    assert.equal(loadName(memory({ 'meowji.user': value })).name, '', value);
  assert.equal(loadName(memory({ 'meowji.user': '{"version":9,"name":"A"}' })).writable, false);
  const blocked = { getItem() { throw new Error(); }, setItem() { throw new Error(); } };
  assert.equal(loadName(blocked).name, '');
  assert.equal(saveName(blocked, 'A'), false);
  assert.equal(loadName(null).name, '');
});
test('saving a name leaves progress and journal untouched', () => {
  const state = fresh();
  Object.assign(state, { xp: 340, achievements: ['first-meow'], journal: [{ id: '1', date: '2026-12-01', text: 'Purred' }] });
  const store = memory();
  save(store, state);
  const before = store.data['meowji.progress'];
  saveName(store, 'Sara');
  assert.equal(store.data['meowji.progress'], before);
  assert.deepEqual(load(store).state, state);
});
test('best scores remember who set them, and old data still loads', () => {
  const old = migrate({ version: 1, xp: 9, games: { best: { trivia: 4 }, played: 2 } });
  assert.deepEqual(old.games.bestBy, {});
  awardGame(old, { id: 'trivia', correct: 4, total: 10, player: 'Sara' });
  assert.equal(old.games.bestBy.trivia, undefined);
  awardGame(old, { id: 'trivia', correct: 8, total: 10, player: 'Sara' });
  awardGame(old, { id: 'trivia', correct: 8, total: 10, player: 'Ali' });
  const again = migrate(JSON.parse(JSON.stringify(old)));
  assert.deepEqual([again.games.best.trivia, again.games.bestBy.trivia, again.games.played], [8, 'Sara', 5]);
});
