// Restricted proxy to The Cat API.
// Local (no allowedOrigin): also serves the frontend, loopback only.
// Production (allowedOrigin set): API only, CORS limited to that origin.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const UPSTREAM = 'https://api.thecatapi.com/v1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.onnx': 'application/octet-stream' };
const PUBLIC = ['index.html', 'css/', 'js/', 'assets/', 'models/', 'data/explore.json'];

const ID = /^[A-Za-z0-9_-]{1,20}$/;
const int = (min, max) => v => /^\d{1,4}$/.test(v) && +v >= min && +v <= max;
const oneOf = (...values) => v => values.includes(v);
const ROUTES = [
  { path: /^\/breeds$/, list: true, ttl: 3600e3, params: { limit: int(1, 100), page: int(0, 100) } },
  { path: /^\/breeds\/search$/, list: true, ttl: 600e3, required: ['q'], params: { q: v => v.trim().length > 0 && v.length <= 50 } },
  { path: /^\/breeds\/[A-Za-z0-9_-]{1,20}$/, list: false, ttl: 3600e3, params: {} },
  { path: /^\/images\/search$/, list: true, ttl: 60e3, params: {
    limit: int(1, 25), page: int(0, 100), order: oneOf('RANDOM', 'ASC', 'DESC'), has_breeds: oneOf('0', '1'),
    mime_types: v => v.split(',').every(oneOf('jpg', 'png', 'gif')),
    breed_ids: v => v.split(',').length <= 5 && v.split(',').every(x => ID.test(x)) } }
];

class ProxyError extends Error {
  constructor(status, code, message, retryAfter) { super(message); Object.assign(this, { status, code, retryAfter }); }
}

export function createProxy({ key, fetcher = fetch, now = Date.now, perMinute = 10, timeout = 10000 }) {
  const cache = new Map(), pending = new Map();
  let calls = [], blockedUntil = 0;

  const limited = until => new ProxyError(429, 'rate_limit', 'Request limit reached.', Math.max(1, Math.ceil((until - now()) / 1000)));

  async function request(url) {
    if (!key) throw new ProxyError(503, 'auth', 'No API key is configured on the server.');
    calls = calls.filter(t => now() - t < 60e3);
    if (now() < blockedUntil) throw limited(blockedUntil);
    if (calls.length >= perMinute) throw limited(calls[0] + 60e3);
    calls.push(now());
    let response;
    try { response = await fetcher(url, { headers: { 'x-api-key': key }, signal: AbortSignal.timeout(timeout), redirect: 'error' }); }
    catch { throw new ProxyError(502, 'unavailable', 'Could not reach The Cat API.'); }
    const { status } = response;
    if (status === 401 || status === 403) throw new ProxyError(status, 'auth', 'The Cat API refused the key or this request.');
    if (status === 429) {
      blockedUntil = now() + (Number(response.headers.get('retry-after')) || 60) * 1000;
      throw limited(blockedUntil);
    }
    if (status === 404) throw new ProxyError(404, 'not_found', 'Not found.');
    if (!response.ok) throw new ProxyError(502, 'unavailable', `The Cat API returned ${status}.`);
    let body;
    try { body = await response.json(); } catch { throw new ProxyError(502, 'bad_response', 'The Cat API sent invalid JSON.'); }
    const headers = {};
    for (const name of ['pagination-count', 'pagination-page', 'pagination-limit']) {
      const value = response.headers.get(name);
      if (value !== null) headers[name] = value;
    }
    return { body, headers };
  }

  // Returns { body, headers } for an allowed path, from cache or one shared upstream call.
  return async function proxy(path, search) {
    const route = ROUTES.find(r => r.path.test(path));
    if (!route) throw new ProxyError(404, 'not_found', 'Unknown endpoint.');
    for (const [name, value] of search) {
      if (!Object.hasOwn(route.params, name) || !route.params[name](value) || search.getAll(name).length > 1)
        throw new ProxyError(400, 'bad_request', `Invalid parameter: ${name.slice(0, 30)}`);
    }
    if (route.required?.some(name => !search.has(name))) throw new ProxyError(400, 'bad_request', 'Missing parameter.');
    search.sort();
    const url = `${UPSTREAM}${path}${search.size ? `?${search}` : ''}`;
    const hit = cache.get(url);
    if (hit && now() < hit.expires) return hit.value;
    if (!pending.has(url)) {
      pending.set(url, request(url).then(value => {
        const valid = route.list ? Array.isArray(value.body) : typeof value.body?.id === 'string';
        if (!valid) throw new ProxyError(502, 'bad_response', 'The Cat API sent an unexpected response.');
        cache.set(url, { value, expires: now() + route.ttl });
        if (cache.size > 200) cache.delete(cache.keys().next().value);
        return value;
      }).finally(() => pending.delete(url)));
    }
    return pending.get(url);
  };
}

// Fixed one-minute window per visitor. Best effort: forwarded addresses can be forged,
// so the upstream limit in createProxy is what protects the key's quota.
function visitorLimit(max, now) {
  const seen = new Map();
  return req => {
    const ip = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim().slice(0, 64) || req.socket.remoteAddress;
    const time = now();
    let entry = seen.get(ip);
    if (!entry || time >= entry.reset) {
      if (seen.size >= 5000) seen.delete(seen.keys().next().value);
      seen.set(ip, entry = { count: 0, reset: time + 60e3 });
    }
    return ++entry.count > max ? Math.ceil((entry.reset - time) / 1000) : 0;
  };
}

export function createApp(options) {
  const { allowedOrigin, perVisitor = 30, now = Date.now } = options;
  const proxy = createProxy(options);
  const wait = visitorLimit(perVisitor, now);
  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers });
    res.end(JSON.stringify(body));
  };
  return createServer(async (req, res) => {
    // Locally, loopback names only, so a DNS-rebinding page can't spend the quota.
    if (!allowedOrigin && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '')) return send(res, 403, { error: { code: 'forbidden' } });
    const allowed = allowedOrigin && req.headers.origin === allowedOrigin;
    if (allowedOrigin) res.setHeader('vary', 'Origin');
    if (allowed) {
      res.setHeader('access-control-allow-origin', allowedOrigin);
      res.setHeader('access-control-expose-headers', 'pagination-count, pagination-page, pagination-limit, retry-after');
    }
    if (req.method === 'OPTIONS' && allowed) return res.writeHead(204, { 'access-control-allow-methods': 'GET', 'access-control-max-age': '600' }).end();
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: { code: 'method_not_allowed' } });
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/api/health') return send(res, 200, { ok: true, keyConfigured: Boolean(options.key) });
      if (url.pathname.startsWith('/api/')) {
        if (allowedOrigin) {
          if (!allowed) return send(res, 403, { error: { code: 'forbidden', message: 'Origin not allowed.' } });
          const retryAfter = wait(req);
          if (retryAfter) return send(res, 429, { error: { code: 'rate_limit', message: 'Too many requests.', retryAfter } }, { 'retry-after': String(retryAfter) });
        }
        const { body, headers } = await proxy(url.pathname.slice(4), url.searchParams);
        return send(res, 200, body, headers);
      }
      if (allowedOrigin) return send(res, 404, { error: { code: 'not_found' } });
      const file = normalize(decodeURIComponent(url.pathname)).split(sep).join('/').replace(/^\/+/, '') || 'index.html';
      const servable = PUBLIC.some(p => p.endsWith('/') ? file.startsWith(p) : file === p)
        && !file.split('/').some(part => part.startsWith('.')) && TYPES[extname(file)];
      if (!servable) return send(res, 404, { error: { code: 'not_found' } });
      const content = await readFile(join(ROOT, file)).catch(() => null);
      if (!content) return send(res, 404, { error: { code: 'not_found' } });
      res.writeHead(200, { 'content-type': TYPES[extname(file)], 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
      res.end(content);
    } catch (error) {
      if (!(error instanceof ProxyError)) console.error(error);
      if (!(error instanceof ProxyError)) return send(res, 500, { error: { code: 'unavailable', message: 'Local server error.' } });
      const { status, code, message, retryAfter } = error;
      if (status >= 500 || code === 'auth') console.error(`${code} ${status}: ${message}`);
      send(res, status, { error: { code, message, retryAfter } }, retryAfter ? { 'retry-after': String(retryAfter) } : {});
    }
  });
}
