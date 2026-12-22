import { createLoader, searchBreeds, paginate, pickDaily } from '../api/catData.js';
import { DEMO_IMAGES } from '../api/demoData.js';
import { createFavorites } from '../storage/favorites.js';
import { today } from '../gamification/progression.js';

const $ = id => document.getElementById(id);
let store = null;
try { store = window.localStorage; } catch {}
const favorites = createFavorites(store);
const load = createLoader(url => fetch(url, { cache: 'no-cache' }), store);
let data, breedPages = 1, imagePages = 1;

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
const alt = image => image.id.startsWith('demo-') ? image.breed : image.breed ? `${image.breed} cat` : 'Cat';
function heart(image) {
  const button = el('button', { className: 'btn soft heart' });
  button.dataset.fav = image.id;
  const paint = () => {
    button.textContent = favorites.has(image.id) ? '♥ Saved' : '♡ Save';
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
  $('viewer').showModal();
}
function card(image) {
  const view = el('button', { className: 'thumb' }, picture(image.url, alt(image)));
  view.setAttribute('aria-label', `Enlarge: ${alt(image)}`);
  view.onclick = () => open(picture(image.url, alt(image)), el('p', { textContent: image.breed }), heart(image));
  const label = image.id.startsWith('demo-') ? [el('figcaption', { textContent: image.breed })] : [];
  return el('figure', {}, view, ...label, heart(image));
}
function details(breed) {
  const facts = [['Origin', breed.origin], ['Life span', breed.lifeSpan && `${breed.lifeSpan} years`],
    ['Weight', breed.weight && `${breed.weight} kg`], ['Temperament', breed.temperament]].filter(f => f[1]);
  const photo = data.images.find(i => i.url === breed.image) ?? { id: `breed-${breed.id}`, url: breed.image, breed: breed.name };
  open(el('h2', { textContent: breed.name }),
    ...(breed.image ? [picture(breed.image, `${breed.name} cat`), heart(photo)] : []),
    el('p', { textContent: breed.description || 'No description is available for this breed.' }),
    el('dl', {}, ...facts.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])),
    ...(breed.wikipedia ? [el('a', { href: breed.wikipedia, target: '_blank', rel: 'noopener', textContent: 'Read on Wikipedia' })] : []));
}
const empty = message => el('p', { textContent: message });
function renderFavorites() {
  $('favorites').replaceChildren(...(favorites.all().length ? favorites.all().map(card) : [empty('No favorites yet.')]));
}
function renderBreeds() {
  const page = paginate(searchBreeds(data.breeds, $('breedSearch').value, $('originFilter').value), breedPages);
  $('breeds').replaceChildren(...(page.items.length ? page.items.map(breed => {
    const button = el('button', { className: 'breed' }, ...(breed.image ? [picture(breed.image, '')] : []), el('b', { textContent: breed.name }));
    button.onclick = () => details(breed);
    return button;
  }) : [empty(data.breeds.length ? 'No breeds match.' : 'No breed information is published yet.')]));
  $('moreBreeds').hidden = !page.more;
}
function renderGallery() {
  const id = $('breedFilter').value, demo = !data.images.length;
  const page = paginate((demo ? DEMO_IMAGES : data.images).filter(i => !id || i.breedId === id), imagePages);
  $('gallery').replaceChildren(...(demo ? [empty('No cat photos are published yet. These are demo illustrations.')] : []),
    ...(page.items.length ? page.items.map(card) : [empty('No pictures for this breed yet.')]));
  $('moreImages').hidden = !page.more;
}
// The first choice of the day is pinned, so a data refresh doesn't change it.
function renderDaily() {
  const date = today();
  if (!data.images.length) {
    return $('daily').replaceChildren(empty('No daily cat photo is published yet. Here is a demo illustration.'),
      card(pickDaily(DEMO_IMAGES, date)));
  }
  let image;
  try { const saved = JSON.parse(store.getItem('meowji.daily')); if (saved.date === date) image = saved.image; } catch {}
  image ??= pickDaily(data.images, date);
  try { store.setItem('meowji.daily', JSON.stringify({ date, image })); } catch {}
  const breed = data.breeds.find(b => b.id === image.breedId);
  const more = el('button', { className: 'btn soft', textContent: 'About this breed', hidden: !breed, onclick: () => details(breed) });
  $('daily').replaceChildren(el('p', { textContent: `Cat of ${date}${image.breed ? `: ${image.breed}` : ''}` }), card(image), more);
}
const options = (select, pairs) => select.replaceChildren(select.options[0], ...pairs.map(([v, t]) => new Option(t, v)));

const NOTICES = {
  missing: 'Cat data hasn’t been published yet. Favorites still work.',
  empty: 'The published cat data is empty. Favorites still work.',
  invalid: 'The cat data couldn’t be read. Favorites still work.',
  error: 'Couldn’t reach the cat data. Open Explore again to retry.'
};
async function show() {
  if (data?.status === 'ok') return renderDaily();
  $('explore').classList.add('loading');
  $('exploreStatus').textContent = 'Loading cats…';
  data = await load();
  options($('originFilter'), [...new Set(data.breeds.map(b => b.origin).filter(Boolean))].sort().map(o => [o, o]));
  options($('breedFilter'), data.breeds.filter(b => data.images.some(i => i.breedId === b.id)).map(b => [b.id, b.name]));
  for (const id of ['breedSearch', 'originFilter', 'breedFilter']) $(id).disabled = !data.breeds.length;
  renderDaily(); renderBreeds(); renderGallery();
  const updated = data.fetchedAt.slice(0, 10);
  $('exploreStatus').textContent = data.status === 'ok' ? `Data updated ${updated}.`
    : data.status === 'stale' ? `Showing a saved copy from ${updated}.` : NOTICES[data.status];
  $('explore').classList.remove('loading');
}
$('breedSearch').oninput = $('originFilter').onchange = () => { breedPages = 1; if (data) renderBreeds(); };
$('breedFilter').onchange = () => { imagePages = 1; if (data) renderGallery(); };
$('moreBreeds').onclick = () => { breedPages++; renderBreeds(); };
$('moreImages').onclick = () => { imagePages++; renderGallery(); };
$('closeViewer').onclick = () => $('viewer').close();
addEventListener('viewchange', e => { $('viewer').close(); if (e.detail === 'explore') show(); });
renderFavorites();
