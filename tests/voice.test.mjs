import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { cleanMessage } from '../worker/message.js';
import { createCatVoice, fallbackMessage } from '../js/api/catVoice.js';

const SITE = 'https://mah6od.github.io';
const env = { ALLOWED_ORIGIN: SITE, ARVAN_BASE_URL: 'https://api.example/v1', ARVAN_MODEL: 'Qwen3-30B-A3B', ARVAN_API_KEY: 'sekret' };
const scores = { isolation: 0.46, food: 0.41, brushing: 0.13 };
const post = (body = scores, origin = SITE) => new Request('https://w.example/message',
  { method: 'POST', headers: { origin }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const upstream = (content, extra = {}) => async () => Response.json({ choices: [{ message: { content }, ...extra }] });
const call = (request, fetcher, more = {}) => worker.fetch(request, { ...env, ...more }, {}, fetcher);

test('upstream request format and response', async () => {
  let seen;
  const res = await call(post(), async (url, init) => { seen = { url, init }; return upstream('"I miss you and my bowl!"')(); });
  assert.deepEqual([res.status, await res.json()], [200, { message: 'I miss you and my bowl!' }]);
  assert.equal(res.headers.get('access-control-allow-origin'), SITE);
  assert.equal(seen.url, 'https://api.example/v1/chat/completions');
  assert.equal(seen.init.headers.authorization, 'apikey sekret');
  const body = JSON.parse(seen.init.body);
  assert.deepEqual([body.model, body.max_tokens, body.chat_template_kwargs], ['Qwen3-30B-A3B', 256, { enable_thinking: false }]);
  assert.equal(body.messages[1].content, 'Isolation: 46%\nFood: 41%\nBrushing: 13%');
  await call(post(), async (url, init) => { seen = { init }; return upstream('Hi there, human!')(); }, { ARVAN_API_KEY: 'Bearer abc' });
  assert.equal(seen.init.headers.authorization, 'Bearer abc');
});
test('only three valid scores from the site are accepted', async () => {
  const never = () => assert.fail('upstream called');
  for (const body of ['nope', '{}', { ...scores, audio: 'x' }, { ...scores, food: '0.41' }, { isolation: 1, food: 1, brushing: 1 }, 'x'.repeat(600)])
    assert.equal((await call(post(body), never)).status, 400);
  assert.equal((await call(post(scores, 'https://evil.example'), never)).status, 403);
  assert.equal((await call(new Request('https://w.example/other'), never)).status, 404);
  const pre = await call(new Request('https://w.example/message', { method: 'OPTIONS', headers: { origin: SITE } }), never);
  assert.deepEqual([pre.status, pre.headers.get('access-control-allow-headers')], [204, 'content-type']);
  assert.equal((await call(post(), never, { LIMITER: { limit: async () => ({ success: false }) } })).status, 429);
  assert.equal((await call(post(), never, { ARVAN_API_KEY: '' })).status, 500);
});
test('API errors, timeouts and malformed replies are safe', async t => {
  t.mock.method(console, 'error', () => {});
  const fail = [async () => new Response('key sekret is wrong', { status: 401 }), async () => new Response('<html>'),
    async () => Response.json({ choices: [] }), upstream(null), upstream(''), upstream('You are 46% lonely.'),
    upstream('<think>hmm'), upstream('Half a sent', { finish_reason: 'length' }), async () => { throw new TypeError('network'); }];
  for (const fetcher of fail) {
    const res = await call(post(), fetcher);
    assert.deepEqual([res.status, await res.json()], [502, { error: 'unavailable' }]);
  }
  const slow = async () => { throw new DOMException('late', 'TimeoutError'); };
  assert.equal((await call(post(), slow)).status, 504);
});
test('replies are trimmed to one plain sentence', () => {
  assert.equal(cleanMessage('**I want dinner.** Also a brush.'), 'I want dinner.');
  assert.equal(cleanMessage('Meow! I could use a cuddle. Bye.'), 'Meow! I could use a cuddle.');
  assert.equal(cleanMessage('<think>x</think> “Feed me, please!”'), 'Feed me, please!');
});
test('frontend: request format, one call per clip, fallback and retry', async () => {
  const sorted = [['isolation', 0.46], ['food', 0.41], ['brushing', 0.13]];
  const bodies = [];
  let ok = false;
  const speak = createCatVoice('https://w.example/message', async (url, init) => {
    bodies.push(JSON.parse(init.body));
    return ok ? Response.json({ message: 'Hello!' }) : new Response('', { status: 502 });
  });
  const clip = {};
  assert.equal(await speak(clip, sorted), fallbackMessage(sorted));
  ok = true;
  assert.deepEqual(await Promise.all([speak(clip, sorted), speak(clip, sorted)]), ['Hello!', 'Hello!']);
  assert.equal(bodies.length, 2);
  assert.deepEqual(bodies[0], scores);
  assert.equal(await createCatVoice('', () => assert.fail())(clip, sorted), fallbackMessage(sorted));
});
