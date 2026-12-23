const KEY = 'meowji.progress';
export const VERSION = 1;
export const fresh = () => ({ version: VERSION, xp: 0, analyses: 0, streak: 0, lastDay: '',
  daily: { date: '', analyses: 0, done: [] }, achievements: [], journal: [],
  games: { date: '', xp: 0, played: 0, perfect: 0, best: {}, bestBy: {} } });

// Keeps valid fields and fills the rest, so partial or damaged data can't break the app.
export function migrate(raw) {
  const base = fresh();
  if (!raw || typeof raw !== 'object') return base;
  for (const key of ['xp', 'analyses', 'streak'])
    if (Number.isFinite(raw[key]) && raw[key] >= 0) base[key] = raw[key];
  if (typeof raw.lastDay === 'string') base.lastDay = raw.lastDay;
  if (Array.isArray(raw.achievements)) base.achievements = raw.achievements.filter(a => typeof a === 'string');
  if (Array.isArray(raw.journal))
    base.journal = raw.journal.filter(e => e && typeof e.id === 'string' && typeof e.text === 'string' && typeof e.date === 'string');
  if (raw.daily && Array.isArray(raw.daily.done))
    base.daily = { date: String(raw.daily.date), analyses: Number(raw.daily.analyses) || 0, done: raw.daily.done };
  if (raw.games && typeof raw.games === 'object') Object.assign(base.games, raw.games, { best: { ...raw.games.best }, bestBy: { ...raw.games.bestBy } });
  return base;
}
export function load(store) {
  try {
    const text = store.getItem(KEY);
    if (!text) return { state: fresh(), writable: true };
    try {
      const raw = JSON.parse(text);
      // Data from a newer app version is left untouched.
      return { state: migrate(raw), writable: !(raw?.version > VERSION) };
    } catch {
      store.setItem(KEY + '.corrupt', text);
      return { state: fresh(), writable: true };
    }
  } catch { return { state: fresh(), writable: false }; }
}
export function save(store, state) {
  try { store.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}
