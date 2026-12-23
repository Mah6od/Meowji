import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, triviaRounds, breedRounds, validClips, meowRounds } from '../js/features/games/engine.js';
import { QUESTIONS } from '../js/features/games/questions.js';
import { fresh, migrate } from '../js/storage/userProgress.js';
import { awardGame } from '../js/gamification/progression.js';

test('question bank and round selection', () => {
  assert.ok(QUESTIONS.length >= 50);
  assert.equal(new Set(QUESTIONS.map(q => q[1])).size, QUESTIONS.length);
  for (const q of QUESTIONS) assert.equal(new Set(q.slice(2, 6)).size, 4);
  const rounds = triviaRounds(QUESTIONS);
  assert.equal(new Set(rounds.map(r => r.question)).size, 10);
  assert.ok(rounds.every(r => r.choices.length === 4 && r.choices.includes(r.answer)));
});
test('one score per round, completion and restart', () => {
  const s = createSession([{ answer: 'a' }]);
  assert.equal(s.answer('a'), true);
  assert.equal(s.answer('a'), null);
  s.next();
  assert.deepEqual([s.score, s.done], [1, true]);
  assert.equal(createSession([{ answer: 'a' }]).score, 0);
});
test('XP, daily cap and old saved data', () => {
  const s = migrate({ version: 1, xp: 5 }), now = new Date(2026, 11, 1);
  assert.equal(awardGame(s, { id: 'trivia', correct: 10, total: 10 }, now), 80);
  assert.equal(awardGame(s, { id: 'trivia', correct: 10, total: 10 }, now), 70);
  assert.equal(awardGame(s, { id: 'trivia', correct: 1, total: 10 }, now), 0);
  assert.equal(migrate(JSON.parse(JSON.stringify(s))).games.best.trivia, 10);
  assert.equal(fresh().games.played, 0);
});
test('only verified breed photos, and failures surface', async () => {
  const items = Array.from({ length: 14 }, (_, i) => ({ id: `b${i}`, name: `Breed ${i}`, image: i ? `https://x/${i}` : '' }));
  const source = { breeds: async () => ({ items }), images: async () => ({ items: [{ breedId: 'other', url: 'https://x/no' }] }) };
  const rounds = await breedRounds(source);
  assert.equal(new Set(rounds.map(r => r.answer)).size, 10);
  assert.ok(rounds.every(r => r.answer !== 'Breed 0' && new Set(r.choices).size === 4));
  await assert.rejects(breedRounds({ breeds: async () => ({ items: [] }) }));
  await assert.rejects(breedRounds({ breeds: async () => { throw new Error('rate'); } }));
});
test('missing or unlabelled audio is rejected', () => {
  assert.deepEqual(validClips(null), []);
  assert.equal(validClips({ clips: [{ file: 'a.wav' }, { file: '../x.wav', label: 'food' }] }).length, 0);
  assert.equal(meowRounds([{ file: 'F_a.wav', label: 'food' }])[0].answer, 'food');
});
