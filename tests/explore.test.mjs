import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { normalize, createLoader, searchBreeds, paginate, pickDaily, DATA_URL } from '../js/api/catData.js';
import { createFavorites } from '../js/storage/favorites.js';
import { DEMO_IMAGES } from '../js/api/demoData.js';
import { refresh } from '../scripts/fetch-cat-data.mjs';

// Made-up fixtures, not API data.
const raw = { breeds: [{ id: 't', name: 'Testcat' }], images: [{ id: 'a', url: 'https://x/a.jpg', breeds: [{ id: 't', name: 'Testcat' }] }, { id: 'a', url: 'https://x/a.jpg' }] };
const memory = () => ({ d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; }, removeItem(k) { delete this.d[k]; } });
const ok = body => async () => ({ ok: true, json: async () => body });
const down = async () => { throw new Error('offline'); };

test('missing fields, duplicates and invalid data', () => {
  const d = normalize(raw);
  assert.equal(d.breeds[0].origin, '');
  assert.equal(d.images.length, 1);
  assert.throws(() => normalize({ breeds: {} }));
  assert.throws(() => normalize({ breeds: [], images: [] }));
});
test('one request, then saved copy or error when offline', async () => {
  let calls = 0; const store = memory();
  const load = createLoader((...a) => (calls++, ok(raw)(...a)), store);
  await Promise.all([load(), load()]);
  assert.equal(calls, 1);
  assert.equal((await createLoader(down, store)()).status, 'stale');
  assert.equal((await createLoader(down, memory())()).status, 'error');
});
test('search, pages and a stable daily pick', () => {
  assert.equal(searchBreeds(normalize(raw).breeds, 'test').length, 1);
  assert.deepEqual(paginate([1, 2, 3], 1, 2), { items: [1, 2], more: true });
  assert.equal(pickDaily([1, 2, 3], '2026-12-23'), pickDaily([1, 2, 3], '2026-12-23'));
});
test('favorites persist, toggle and survive corruption', () => {
  const store = memory(), image = { id: 'a', url: 'https://x/a.jpg' };
  createFavorites(store).toggle(image);
  const again = createFavorites(store);
  assert.equal(again.all().length, 1);
  again.toggle(image);
  assert.equal(again.all().length, 0);
  store.d['meowji.favorites'] = '{bad';
  assert.equal(createFavorites(store).all().length, 0);
});
test('a failed refresh keeps the old file and unchanged data is not rewritten', async () => {
  const path = mkdtempSync(tmpdir() + '/cat-') + '/explore.json';
  const api = async url => ({ ok: true, json: async () => url.includes('/breeds') ? raw.breeds : raw.images });
  assert.equal(await refresh(api, 'k', path), true);
  assert.equal(await refresh(api, 'k', path), false);
  const before = readFileSync(path, 'utf8');
  await assert.rejects(refresh(async () => ({ ok: false, status: 429 }), 'k', path));
  await assert.rejects(refresh(ok([]), 'k', path));
  assert.equal(readFileSync(path, 'utf8'), before);
  assert.ok(!before.includes('"k"'));
});
test('workflow is gated and the frontend has no key handling', () => {
  const yml = readFileSync('.github/workflows/refresh-cat-data.yml', 'utf8');
  for (const part of ['workflow_dispatch', 'schedule', 'secrets.CAT_API_KEY', 'CATAPI_PUBLISH_PERMITTED']) assert.ok(yml.includes(part));
  const files = ['index.html', ...readdirSync('js', { recursive: true }).filter(f => f.endsWith('.js')).map(f => 'js/' + f)];
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /x-api-key|CAT_API_KEY|live_[A-Za-z0-9]{20}/);
});
test('missing, malformed and empty files give empty results', async () => {
  const reply = (status, json) => async () => ({ ok: status === 200, status, json });
  const cases = [['missing', reply(404)], ['invalid', reply(200, async () => JSON.parse('<html>'))],
    ['invalid', reply(200, async () => ({ breeds: 1 }))], ['empty', reply(200, async () => ({ breeds: [], images: [] }))]];
  for (const [status, fetcher] of cases) {
    const result = await createLoader(fetcher, memory())();
    assert.deepEqual([result.status, result.images.length], [status, 0]);
  }
  const store = memory();
  await createLoader(ok(raw), store)();
  await createLoader(reply(404), store)();
  assert.equal((await createLoader(down, store)()).status, 'error'); // saved copy was removed
});
test('data URL is module-relative and demo favorites persist', () => {
  assert.ok(DATA_URL.endsWith('/data/explore.json'));
  assert.equal(new URL('../../data/explore.json', 'https://u.github.io/Meowji/js/api/catData.js').pathname, '/Meowji/data/explore.json');
  const store = memory();
  createFavorites(store).toggle(DEMO_IMAGES[0]);
  assert.ok(createFavorites(store).has('demo-logo'));
});
