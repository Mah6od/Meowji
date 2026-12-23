// Frontend client for the proxy, plus the two data sources Explore can use. No DOM, no keys.
import { normalize, searchBreeds as matchBreeds, paginate, pickDaily } from './catData.js';
import { DEMO_IMAGES } from './demoData.js';

export class CatError extends Error {
  // kind: auth, rate_limit, unavailable, bad_response or not_found
  constructor(kind, retryAfter) { super(kind); Object.assign(this, { kind, retryAfter }); }
}

// An https URL in the page's meta tag wins. Otherwise only local pages use a proxy.
export function apiBase(configured, hostname) {
  if (configured?.startsWith('https://')) {
    const url = configured.replace(/\/+$/, '');
    try { return new URL(url).pathname === '/' ? `${url}/api` : url; } // accept the bare service URL
    catch { console.warn('meowji-api-base is not a valid URL; live cat data is off.'); }
  }
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname) ? '/api' : null;
}

export const toBreed = raw => raw?.id && raw?.name ? normalize({ breeds: [raw], images: [] }).breeds[0] : null;
export function toImages(list) {
  if (!list.length) return [];
  let images;
  try { images = normalize({ breeds: [], images: list }).images; } catch { throw new CatError('bad_response'); }
  return images.map(image => ({ ...image, info: toBreed(list.find(i => i?.id === image.id)?.breeds?.[0]) }));
}
function toBreeds(list) {
  const breeds = list.map(toBreed).filter(Boolean);
  if (list.length && !breeds.length) throw new CatError('bad_response');
  return breeds;
}

export function createApiSource(base, fetcher) {
  const pending = new Map();
  async function read(path) {
    let response, body;
    try { response = await fetcher(base + path); } catch { throw new CatError('unavailable'); }
    try { body = await response.json(); } catch { throw new CatError(response.ok ? 'bad_response' : 'unavailable'); }
    if (!response.ok) throw new CatError(body?.error?.code ?? 'unavailable', body?.error?.retryAfter);
    return { body, total: Number(response.headers?.get('pagination-count')) || null };
  }
  // Identical requests in flight share one call.
  const get = path => pending.get(path) ?? pending.set(path, read(path).finally(() => pending.delete(path))).get(path);
  const list = async path => {
    const result = await get(path);
    if (!Array.isArray(result.body)) throw new CatError('bad_response');
    return result;
  };
  const images = async ({ page = 0, limit = 9, breedId = '', order = 'RANDOM' } = {}) => {
    const query = new URLSearchParams({ limit, page, order, mime_types: 'jpg,png', ...(breedId && { breed_ids: breedId }) });
    const { body, total } = await list(`/images/search?${query}`);
    return { items: toImages(body), more: body.length >= limit && (total === null || (page + 1) * limit < total) };
  };
  return {
    live: true,
    images,
    async daily() { return (await images({ limit: 1 })).items[0] ?? null; },
    async breeds(page = 0, limit = 100) {
      const { body, total } = await list(`/breeds?${new URLSearchParams({ limit, page })}`);
      return { items: toBreeds(body), more: total !== null && (page + 1) * limit < total };
    },
    async search(query) { return toBreeds((await list(`/breeds/search?${new URLSearchParams({ q: query })}`)).body); },
    async breed(id) {
      const breed = toBreed((await get(`/breeds/${encodeURIComponent(id)}`)).body);
      if (!breed) throw new CatError('bad_response');
      return breed;
    }
  };
}

// The published static file (or demo art), used when no proxy is configured.
export function createStaticSource(load) {
  return {
    live: false,
    load,
    async images({ page = 0, limit = 12, breedId = '' } = {}) {
      const data = await load();
      const all = (data.images.length ? data.images : DEMO_IMAGES).filter(i => !breedId || i.breedId === breedId);
      return { items: all.slice(page * limit, (page + 1) * limit), more: paginate(all, page + 1, limit).more };
    },
    async daily(date) { const { images } = await load(); return pickDaily(images.length ? images : DEMO_IMAGES, date); },
    async breeds() { return { items: (await load()).breeds, more: false }; },
    async search(query) { return matchBreeds((await load()).breeds, query); },
    async breed(id) { return (await load()).breeds.find(b => b.id === id); }
  };
}

const DAILY = 'meowji.daily';
// One cat per local calendar day. Demo art is never pinned.
export async function dailyCat(source, store, date) {
  try {
    const saved = JSON.parse(store.getItem(DAILY));
    if (saved.date === date && saved.image.url.startsWith('https://')) return saved.image;
  } catch {}
  const image = await source.daily(date);
  if (image?.url.startsWith('https://')) try { store.setItem(DAILY, JSON.stringify({ date, image })); } catch {}
  return image;
}
