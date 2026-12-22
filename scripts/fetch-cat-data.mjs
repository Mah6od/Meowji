import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { normalize } from '../js/api/catData.js';

const API = 'https://api.thecatapi.com/v1';
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o?.[k] !== undefined).map(k => [k, o[k]]));
export async function refresh(fetcher, key, path) {
  if (!key) throw new Error('CAT_API_KEY is not set');
  const get = async route => {
    const response = await fetcher(API + route, { headers: { 'x-api-key': key } });
    if (!response.ok) throw new Error(`The Cat API returned ${response.status}`);
    const body = await response.json();
    if (!Array.isArray(body) || !body.length) throw new Error('Unexpected or empty response');
    return body;
  };
  const breeds = (await get('/breeds')).map(b => ({ ...pick(b, ['id', 'name', 'origin', 'description', 'life_span', 'temperament', 'wikipedia_url']),
    weight: pick(b.weight, ['metric']), image: pick(b.image, ['url']) }));
  const images = [];
  for (let page = 0; page < 4; page++) {
    let batch;
    try { batch = await get(`/images/search?has_breeds=1&limit=25&order=DESC&page=${page}&mime_types=jpg,png`); }
    catch (error) { if (page === 0) throw error; break; }
    images.push(...batch.map(i => ({ id: i.id, url: i.url, breeds: (i.breeds ?? []).map(b => pick(b, ['id', 'name'])) })));
  }
  normalize({ breeds, images }); // throws before anything valid is overwritten
  const next = JSON.stringify({ breeds, images });
  try {
    const old = JSON.parse(readFileSync(path));
    if (JSON.stringify({ breeds: old.breeds, images: old.images }) === next) return false;
  } catch {}
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path + '.tmp', JSON.stringify({ fetchedAt: new Date().toISOString(), breeds, images }));
  renameSync(path + '.tmp', path);
  return true;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  refresh(fetch, process.env.CAT_API_KEY, 'data/explore.json')
    .then(changed => console.log(changed ? 'Data updated' : 'No change'))
    .catch(error => { console.error(error.message); process.exit(1); });
