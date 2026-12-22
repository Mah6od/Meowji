// Reads the generated static file. No API calls or keys in the browser.
const CACHE = 'meowji.explore.v1';
const https = v => typeof v === 'string' && v.startsWith('https://');
const text = v => typeof v === 'string' ? v : '';
export function normalize(raw) {
  if (!raw || !Array.isArray(raw.breeds) || !Array.isArray(raw.images)) throw new Error('Invalid cat data');
  const breeds = raw.breeds.filter(b => b && b.id && b.name).map(b => ({
    id: String(b.id), name: String(b.name), origin: text(b.origin), description: text(b.description),
    lifeSpan: text(b.life_span), temperament: text(b.temperament), weight: text(b.weight?.metric),
    wikipedia: https(b.wikipedia_url) ? b.wikipedia_url : '', image: https(b.image?.url) ? b.image.url : ''
  }));
  const images = [...new Map(raw.images.filter(i => i && i.id && https(i.url)).map(i =>
    [i.id, { id: String(i.id), url: i.url, breedId: text(i.breeds?.[0]?.id), breed: text(i.breeds?.[0]?.name) }])).values()];
  for (const b of breeds) b.image ||= images.find(i => i.breedId === b.id)?.url ?? '';
  if (!breeds.length && !images.length) throw new Error('Empty cat data');
  return { breeds, images, fetchedAt: text(raw.fetchedAt) };
}
// Resolves next to this module, so it works at / and under /Meowji/.
export const DATA_URL = new URL('../../data/explore.json', import.meta.url).href;
const none = status => ({ breeds: [], images: [], fetchedAt: '', status });
// Never rejects. status: ok, stale, missing, empty, invalid or error.
export function createLoader(fetcher, store, url = DATA_URL) {
  let pending;
  const forget = () => { try { store.removeItem(CACHE); } catch {} };
  const savedOr = status => {
    try { return { ...normalize(JSON.parse(store.getItem(CACHE))), status: 'stale' }; }
    catch { return none(status); }
  };
  async function read() {
    let response, raw;
    try { response = await fetcher(url); } catch { return savedOr('error'); }
    // A removed or emptied file also removes the saved copy.
    if (response.status === 404) { forget(); return none('missing'); }
    if (!response.ok) return savedOr('error');
    try {
      raw = await response.json();
      if (raw?.breeds?.length === 0 && raw?.images?.length === 0) { forget(); return none('empty'); }
      const data = normalize(raw);
      try { store.setItem(CACHE, JSON.stringify(raw)); } catch {}
      return { ...data, status: 'ok' };
    } catch { return savedOr('invalid'); }
  }
  return () => pending ??= read().then(result => {
    if (result.status !== 'ok') pending = null; // try again on the next visit
    return result;
  });
}
export const searchBreeds = (breeds, query = '', origin = '') =>
  breeds.filter(b => b.name.toLowerCase().includes(query.trim().toLowerCase()) && (!origin || b.origin === origin));
export const paginate = (list, pages, size = 12) => ({ items: list.slice(0, pages * size), more: list.length > pages * size });
export function pickDaily(images, date) {
  let hash = 0;
  for (const c of date) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return images[hash % images.length] ?? null;
}
