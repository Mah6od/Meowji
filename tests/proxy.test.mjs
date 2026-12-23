import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { createApp, createProxy } from '../server/proxy.js';
import { apiBase, createApiSource, createStaticSource, dailyCat } from '../js/api/catClient.js';
import { createFavorites } from '../js/storage/favorites.js';

// Made-up fixtures, not API data. No request leaves this machine.
const reply = (status, body, headers = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
const breed = { id: 't', name: 'Testcat' };
const image = id => ({ id, url: `https://x/${id}.jpg` });
const memory = () => ({ d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } });
const q = s => new URLSearchParams(s);
async function withServer(options, run) {
  const server = createApp(options);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try { await run(origin); } finally { server.close(); server.closeAllConnections(); }
}

test('key is added server-side and never returned', async () => {
  let seen;
  await withServer({ key: 'secret-test-key', fetcher: async (url, init) => (seen = { url, init }, reply(200, [breed])) }, async origin => {
    const response = await fetch(`${origin}/api/breeds?limit=10`);
    assert.equal(seen.url, 'https://api.thecatapi.com/v1/breeds?limit=10');
    assert.equal(seen.init.headers['x-api-key'], 'secret-test-key');
    assert.ok(!(await response.text()).includes('secret'));
    assert.deepEqual(await (await fetch(`${origin}/api/health`)).json(), { ok: true, keyConfigured: true });
  });
});
test('only listed endpoints, parameters, files and hosts', async () => {
  let calls = 0;
  await withServer({ key: 'k', fetcher: async () => (calls++, reply(200, [])) }, async origin => {
    for (const path of ['/api/votes', '/api/favourites', '/api/images/search?limit=1000', '/api/images/search?api_key=1',
      '/api/breeds/search', '/api/breeds/a%2Fb']) assert.ok((await fetch(origin + path)).status >= 400, path);
    for (const path of ['/.env.local', '/.env.example', '/server/index.js', '/package.json', '/js/..%2f.env.local', '/css/%2e%2e/%2egitignore'])
      assert.equal((await fetch(origin + path)).status, 404, path);
    assert.equal((await fetch(origin + '/api/breeds', { method: 'POST' })).status, 405);
    assert.equal((await fetch(origin + '/')).status, 200);
    assert.equal((await fetch(origin + '/js/api/catClient.js')).status, 200);
    const status = await new Promise(resolve => request(origin + '/api/breeds', { headers: { host: 'evil.example' } }, r => resolve(r.statusCode)).end());
    assert.equal(status, 403);
  });
  assert.equal(calls, 0);
});
test('upstream errors keep their meaning', async () => {
  const cases = [[async () => reply(401, {}), 'auth'], [async () => reply(403, {}), 'auth'], [async () => reply(429, {}), 'rate_limit'],
    [async () => reply(500, {}), 'unavailable'], [async () => { throw new Error('offline'); }, 'unavailable'],
    [async () => reply(200, '<html>'), 'bad_response'], [async () => reply(200, { a: 1 }), 'bad_response']];
  for (const [fetcher, kind] of cases) {
    await withServer({ key: 'k', fetcher }, async origin => {
      const source = createApiSource(`${origin}/api`, fetch);
      await assert.rejects(source.breeds(), { kind });
    });
  }
  await assert.rejects(createProxy({ key: '' })('/breeds', q('')), { code: 'auth' });
});
test('cache, shared requests and ten calls per minute', async () => {
  let calls = 0, time = 0;
  const proxy = createProxy({ key: 'k', now: () => time, fetcher: async () => (calls++, reply(200, [])) });
  await Promise.all([proxy('/breeds', q('')), proxy('/breeds', q(''))]);
  await proxy('/breeds', q(''));
  assert.equal(calls, 1);
  for (let page = 1; page < 10; page++) await proxy('/images/search', q(`page=${page}`));
  await assert.rejects(proxy('/images/search', q('page=10')), { code: 'rate_limit', retryAfter: 60 });
  assert.equal(calls, 10);
  await proxy('/breeds', q('')); // cached answers still work
  time = 61e3;
  await proxy('/images/search', q('page=10'));
  assert.equal(calls, 11);
});
test('an upstream 429 pauses further calls', async () => {
  let calls = 0;
  const proxy = createProxy({ key: 'k', now: () => 0, fetcher: async () => (calls++, reply(429, {}, { 'retry-after': '30' })) });
  await assert.rejects(proxy('/breeds', q('')), { retryAfter: 30 });
  await assert.rejects(proxy('/images/search', q('')), { code: 'rate_limit' });
  assert.equal(calls, 1);
});
test('breed list, search, images, pagination and missing fields', async () => {
  const urls = [];
  const fetcher = async url => {
    urls.push(url);
    if (url.includes('/images/')) return reply(200, [image('a'), image('b')], { 'pagination-count': '5' });
    return url.endsWith('/breeds/t') ? reply(200, breed) : reply(200, [breed]);
  };
  await withServer({ key: 'k', fetcher }, async origin => {
    const source = createApiSource(`${origin}/api`, fetch);
    const list = await source.breeds();
    assert.deepEqual([list.items[0].origin, list.items[0].description, list.items[0].image, list.more], ['', '', '', false]);
    assert.equal((await source.search('tes'))[0].name, 'Testcat');
    assert.equal((await source.breed('t')).id, 't');
    const page = await source.images({ page: 1, limit: 2, breedId: 't' });
    assert.equal(page.items.length, 2);
    assert.equal(page.items[0].info, null);
    assert.equal(page.more, true);
    assert.ok(urls.at(-1).includes('breed_ids=t') && urls.at(-1).includes('page=1') && urls.at(-1).includes('limit=2'));
    assert.equal((await source.images({ page: 2, limit: 2 })).more, false);
  });
});
test('daily cat lasts one day and favorites survive without requests', async () => {
  let calls = 0;
  const source = { daily: async () => image(`d${++calls}`) };
  const store = memory();
  assert.equal((await dailyCat(source, store, '2026-12-23')).id, 'd1');
  assert.equal((await dailyCat(source, store, '2026-12-23')).id, 'd1');
  assert.equal((await dailyCat(source, store, '2026-12-24')).id, 'd2');
  store.d['meowji.daily'] = '{bad';
  assert.equal((await dailyCat(source, store, '2026-12-24')).id, 'd3');
  createFavorites(store).toggle(image('d3'));
  assert.ok(createFavorites(store).has('d3'));
});
test('proxy base is local by default and off on a hosted page', async () => {
  assert.equal(apiBase('', 'localhost'), '/api');
  assert.equal(apiBase('', 'mah6od.github.io'), null);
  assert.equal(apiBase('https://proxy.example/api/', 'mah6od.github.io'), 'https://proxy.example/api');
  assert.equal(apiBase('http://insecure.example', 'mah6od.github.io'), null);
  const fallback = createStaticSource(async () => ({ breeds: [], images: [] }));
  assert.ok((await fallback.images()).items[0].id.startsWith('demo-'));
});

test('production: CORS for one origin, API only, per-visitor limit', async () => {
  const origin = 'https://u.github.io';
  let time = 0;
  const fetcher = async () => reply(200, [breed], { 'pagination-count': '1' });
  await withServer({ key: 'k', allowedOrigin: origin, perVisitor: 2, now: () => time, fetcher }, async url => {
    const get = (path, headers = { origin }) => fetch(url + path, { headers });
    const good = await get('/api/breeds');
    assert.equal(good.status, 200);
    assert.equal(good.headers.get('access-control-allow-origin'), origin);
    assert.match(good.headers.get('access-control-expose-headers'), /pagination-count/);
    for (const headers of [{}, { origin: 'https://evil.example' }]) {
      const bad = await get('/api/breeds', headers);
      assert.equal(bad.status, 403);
      assert.equal(bad.headers.get('access-control-allow-origin'), null);
    }
    assert.equal((await get('/api/health', {})).status, 200);
    for (const path of ['/', '/index.html', '/js/api/catClient.js']) assert.equal((await get(path)).status, 404);
    await get('/api/breeds');
    const limited = await get('/api/breeds');
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get('retry-after'), '60');
    assert.equal(limited.headers.get('access-control-allow-origin'), origin);
    assert.equal((await get('/api/breeds', { origin, 'x-forwarded-for': '203.0.113.5' })).status, 200);
    time = 60e3;
    assert.equal((await get('/api/breeds')).status, 200);
  });
});
test('a bare service URL gets the /api path', () => {
  assert.equal(apiBase('https://<service>.onrender.com/api', 'u.github.io'), null);
  assert.equal(apiBase('https://p.onrender.com/', 'u.github.io'), 'https://p.onrender.com/api');
});
