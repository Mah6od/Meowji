// Views are chosen by the hash, so GitHub Pages needs no server routing and old anchors like #studio still work.
const views = [...document.querySelectorAll('.view')];
function show(moved) {
  const target = document.getElementById(location.hash.slice(1));
  const view = target?.closest('.view') ?? views[0];
  for (const v of views) v.hidden = v !== view;
  const name = view.dataset.group ?? view.id;
  for (const link of document.querySelectorAll('[data-nav]'))
    link.toggleAttribute('aria-current', link.dataset.nav === name);
  document.title = `${view.dataset.title} · Meowji`;
  dispatchEvent(new CustomEvent('viewchange', { detail: view.id }));
  if (target && target !== view) target.scrollIntoView();
  else scrollTo({ top: 0, behavior: 'instant' });
  if (moved) view.focus({ preventScroll: true });
}
addEventListener('hashchange', () => show(true));
show(false);
