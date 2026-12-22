const KEY = 'meowji.favorites';
const valid = i => i && typeof i.id === 'string' && typeof i.url === 'string' && (i.url.startsWith('https://') || /^assets\/images\/[\w-]+\.png$/.test(i.url));
export function createFavorites(store) {
  let items = [], writable = true;
  try {
    const saved = store.getItem(KEY);
    if (saved) {
      try {
        const data = JSON.parse(saved);
        writable = !(data.version > 1);
        items = [...new Map(data.items.filter(valid).map(i => [i.id, i])).values()];
      } catch { store.setItem(KEY + '.corrupt', saved); }
    }
  } catch { writable = false; }
  return {
    all: () => items,
    has: id => items.some(i => i.id === id),
    // Returns false if the change couldn't be saved.
    toggle(image) {
      if (!valid(image)) return false;
      items = this.has(image.id) ? items.filter(i => i.id !== image.id)
        : [...items, { id: image.id, url: image.url, breed: image.breed ?? '' }];
      if (!writable) return false;
      try { store.setItem(KEY, JSON.stringify({ version: 1, items })); return true; } catch { return false; }
    }
  };
}
