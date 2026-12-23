import { createLoader, paginate } from '../api/catData.js';
import { apiBase, createApiSource, createStaticSource, dailyCat } from '../api/catClient.js';
import { createFavorites } from '../storage/favorites.js';
import { today } from '../gamification/progression.js';

const $ = id => document.getElementById(id);
let store = null;
try { store = window.localStorage; } catch {}
const favorites = createFavorites(store);
const base = apiBase(document.querySelector('meta[name="meowji-api-base"]')?.content, location.hostname);
const source = base ? createApiSource(base, url => fetch(url))
  : createStaticSource(createLoader(url => fetch(url, { cache: 'no-cache' }), store));

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
function picture(url, alt) {
  const img = el('img', { src: url, alt, loading: 'lazy' });
  img.onerror = () => img.replaceWith(el('span', { className: 'missing', textContent: 'Image unavailable' }));
  return img;
}
const demo = image => image.id.startsWith('demo-');
const alt = image => demo(image) ? image.breed : image.breed ? `${image.breed} cat` : 'Cat';
const note = message => el('p', { className: 'note-line', textContent: message });
const skeletons = count => Array.from({ length: count }, () => el('div', { className: 'skeleton', ariaHidden: 'true' }));

const MESSAGES = {
  auth: 'The Cat API rejected the server’s credentials. Check the server’s API key.',
  rate_limit: 'Request limit reached.',
  unavailable: 'Cat data is unavailable right now. The server may be starting; try again in a minute.',
  bad_response: 'The Cat API sent data that couldn’t be read.',
  not_found: 'That item wasn’t found.'
};
function failure(error, retry) {
  const wait = error.kind === 'rate_limit' && error.retryAfter ? ` Try again in ${error.retryAfter} s.` : '';
  return el('div', { className: 'failure', role: 'alert' }, note((MESSAGES[error.kind] ?? 'Something went wrong.') + wait),
    el('button', { className: 'btn soft', textContent: 'Retry', onclick: retry }));
}

function heart(image) {
  const button = el('button', { className: 'btn soft heart' });
  button.dataset.fav = image.id;
  const paint = () => {
    button.textContent = favorites.has(image.id) ? '♥' : '♡';
    button.setAttribute('aria-label', favorites.has(image.id) ? 'Remove from favorites' : 'Save to favorites');
    button.setAttribute('aria-pressed', favorites.has(image.id));
  };
  button.onclick = () => {
    if (!favorites.toggle(image)) $('exploreStatus').textContent = 'Favorites can’t be saved in this browser.';
    renderFavorites();
    for (const other of document.querySelectorAll('[data-fav]')) other.dispatchEvent(new Event('paint'));
  };
  button.addEventListener('paint', paint);
  paint();
  return button;
}
function open(...content) {
  $('viewerBody').replaceChildren(...content);
  if (!$('viewer').open) $('viewer').showModal();
}
// Only fields the API actually returned are shown.
function facts(breed) {
  const rows = [['Origin', breed.origin], ['Life span', breed.lifeSpan && `${breed.lifeSpan} years`],
    ['Weight', breed.weight && `${breed.weight} kg`], ['Temperament', breed.temperament]].filter(f => f[1]);
  return [...(breed.description ? [el('p', { textContent: breed.description })] : []),
    el('dl', {}, ...rows.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])),
    ...(breed.wikipedia ? [el('a', { href: breed.wikipedia, target: '_blank', rel: 'noopener', textContent: 'Read on Wikipedia' })] : [])];
}
function lightbox(image) {
  open(picture(image.url, alt(image)), el('p', { textContent: image.breed || (demo(image) ? '' : 'Breed not provided.') }), heart(image),
    ...(image.info ? facts(image.info) : []));
}
function card(image) {
  const view = el('button', { className: 'thumb' }, picture(image.url, alt(image)));
  view.setAttribute('aria-label', `Enlarge: ${alt(image)}`);
  view.onclick = () => lightbox(image);
  const label = demo(image) ? [el('figcaption', { textContent: image.breed })] : [];
  return el('figure', {}, view, ...label, heart(image));
}
function renderFavorites() {
  $('favorites').replaceChildren(...(favorites.all().length ? favorites.all().map(card) : [note('No favorites yet.')]));
}

/* Daily Cat */
let dailyShown = '', dailyBusy = false;
async function renderDaily() {
  const date = today();
  if (dailyShown === date || dailyBusy) return;
  dailyBusy = true;
  $('daily').replaceChildren(...skeletons(1));
  try {
    const image = await dailyCat(source, store, date);
    if (!image) $('daily').replaceChildren(note('No cat picture was returned.'), el('button', { className: 'btn soft', textContent: 'Retry', onclick: renderDaily }));
    else {
      const about = image.info ? facts(image.info) : [note(demo(image) ? 'Demo illustration.' : 'Breed information isn’t available for this cat.')];
      $('daily').replaceChildren(el('p', { textContent: `Cat of ${date}${image.breed ? `: ${image.breed}` : ''}` }), card(image), ...about);
      dailyShown = date;
    }
  } catch (error) { $('daily').replaceChildren(failure(error, renderDaily)); }
  dailyBusy = false;
}

/* Breed Explorer */
const breeds = { all: [], shown: 1, page: 0, more: false, loaded: false, busy: false, results: null, seq: 0 };
function addOptions(select, pairs) {
  const known = new Set([...select.options].map(o => o.value));
  for (const [value, text] of pairs) if (value && !known.has(value)) { select.add(new Option(text, value)); known.add(value); }
}
async function details(breed) {
  const show = (b, image, extra = []) => open(el('h2', { textContent: b.name }),
    ...(image ? [picture(image.url, `${b.name} cat`), heart(image)] : []), ...facts(b), ...extra);
  const own = breed.image ? { id: `breed-${breed.id}`, url: breed.image, breed: breed.name } : null;
  show(breed, own, [note('Loading details…')]);
  const key = breed.id;
  $('viewer').dataset.breed = key;
  const current = () => $('viewer').open && $('viewer').dataset.breed === key;
  try {
    const full = { ...breed, ...Object.fromEntries(Object.entries((await source.breed(breed.id)) ?? {}).filter(([, v]) => v)) };
    let image = full.image ? { id: `breed-${full.id}`, url: full.image, breed: full.name } : null;
    if (source.live) image = (await source.images({ limit: 1, breedId: full.id })).items[0] ?? image;
    if (current()) show(full, image, image ? [] : [note('No picture is available for this breed.')]);
  } catch (error) { if (current()) show(breed, own, [failure(error, () => details(breed))]); }
}
function drawBreeds() {
  const origin = $('originFilter').value;
  const list = (breeds.results ?? breeds.all).filter(b => !origin || b.origin === origin);
  const page = paginate(list, breeds.shown);
  $('breeds').replaceChildren(...(page.items.length ? page.items.map(breed => {
    const button = el('button', { className: 'breed' }, ...(breed.image ? [picture(breed.image, '')] : []), el('b', { textContent: breed.name }));
    button.onclick = () => details(breed);
    return button;
  }) : [note('No breeds match.')]));
  $('moreBreeds').hidden = !(page.more || (!breeds.results && breeds.more));
}
function indexBreeds(list) {
  addOptions($('originFilter'), list.map(b => b.origin).sort().map(o => [o, o]));
  addOptions($('breedFilter'), list.map(b => [b.id, b.name]));
  $('originFilter').disabled = $('originFilter').options.length < 2;
  $('breedFilter').disabled = $('breedFilter').options.length < 2;
}
async function loadBreeds(page = 0) {
  if (breeds.busy) return;
  breeds.busy = true;
  if (!page) $('breeds').replaceChildren(...skeletons(6));
  $('breedSearch').disabled = false;
  try {
    const result = await source.breeds(page);
    breeds.all = [...new Map([...breeds.all, ...result.items].map(b => [b.id, b])).values()];
    Object.assign(breeds, { page, more: result.more, loaded: true });
    indexBreeds(result.items);
    drawBreeds();
  } catch (error) {
    if (page) $('breeds').append(failure(error, () => loadBreeds(page)));
    else $('breeds').replaceChildren(failure(error, () => loadBreeds()));
  }
  breeds.busy = false;
}
let timer;
async function search() {
  const query = $('breedSearch').value.trim(), mine = ++breeds.seq;
  breeds.shown = 1;
  if (!query) { breeds.results = null; return breeds.loaded ? drawBreeds() : loadBreeds(); }
  $('breeds').replaceChildren(...skeletons(3));
  $('moreBreeds').hidden = true;
  try {
    const results = await source.search(query);
    if (mine !== breeds.seq) return;
    breeds.results = results;
    indexBreeds(results);
    drawBreeds();
  } catch (error) { if (mine === breeds.seq) $('breeds').replaceChildren(failure(error, search)); }
}
$('breedSearch').oninput = () => { breeds.seq++; clearTimeout(timer); timer = setTimeout(search, 400); };
$('originFilter').onchange = () => { breeds.shown = 1; drawBreeds(); };
$('moreBreeds').onclick = () => {
  const origin = $('originFilter').value;
  const list = (breeds.results ?? breeds.all).filter(b => !origin || b.origin === origin);
  const hasMore = paginate(list, breeds.shown).more;
  breeds.shown++;
  if (hasMore || breeds.results) drawBreeds(); else loadBreeds(breeds.page + 1);
};

/* Gallery */
const gallery = { seen: new Set(), next: 0, loaded: false, seq: 0 };
async function loadGallery(reset = false) {
  const mine = ++gallery.seq, grid = $('gallery');
  if (reset) Object.assign(gallery, { seen: new Set(), next: 0, loaded: false });
  const first = !gallery.seen.size;
  if (first) grid.replaceChildren(...skeletons(6));
  grid.querySelector('.failure')?.remove();
  $('moreImages').disabled = true;
  try {
    const result = await source.images({ page: gallery.next, breedId: $('breedFilter').value });
    if (mine !== gallery.seq) return;
    const fresh = result.items.filter(i => !gallery.seen.has(i.id));
    fresh.forEach(i => gallery.seen.add(i.id));
    if (first) grid.replaceChildren(...(fresh.some(demo) ? [note('No cat photos are published yet. These are demo illustrations.')] : []));
    grid.querySelector('.note-line.repeat')?.remove();
    grid.append(...fresh.map(card));
    if (!gallery.seen.size) grid.append(note('No pictures for this breed yet.'));
    else if (!fresh.length) grid.append(Object.assign(note('No new pictures in that batch.'), { className: 'note-line repeat' }));
    gallery.next++;
    gallery.loaded = true;
    $('moreImages').hidden = !result.more;
  } catch (error) {
    if (mine !== gallery.seq) return;
    if (first) grid.replaceChildren();
    grid.append(failure(error, () => loadGallery()));
    $('moreImages').hidden = true;
  }
  $('moreImages').disabled = false;
}
$('breedFilter').onchange = () => loadGallery(true);
$('moreImages').onclick = () => loadGallery();
$('closeViewer').onclick = () => $('viewer').close();

async function show() {
  $('exploreStatus').textContent = source.live ? 'Live data from The Cat API.' : 'Loading cats…';
  renderDaily();
  if (!breeds.loaded) loadBreeds();
  if (!gallery.loaded) loadGallery(true);
  if (!source.live) {
    const data = await source.load();
    const updated = data.fetchedAt.slice(0, 10);
    $('exploreStatus').textContent = data.status === 'ok' ? `Data updated ${updated}.`
      : data.status === 'stale' ? `Showing a saved copy from ${updated}.`
      : 'Live cat data isn’t available on this site yet. Favorites still work.';
  }
}
// One panel at a time, chosen by the hash.
function showTab() {
  const panels = [...document.querySelectorAll('#explore > section')];
  const current = panels.find(p => `#${p.id}` === location.hash) ?? panels[0];
  for (const panel of panels) panel.hidden = panel !== current;
  for (const link of document.querySelectorAll('#explore header a'))
    link.toggleAttribute('aria-current', link.hash === `#${current.id}`);
}
addEventListener('viewchange', e => { $('viewer').close(); if (e.detail === 'explore') { showTab(); show(); } });
renderFavorites();
