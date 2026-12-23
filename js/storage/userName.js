// The visitor's preferred display name. Display text only: not an account or an identifier.
// Kept apart from meowji.progress so resetting progress doesn't forget the name.
const KEY = 'meowji.user';
export const VERSION = 1;
export const MAX_NAME = 30;

// Returns { name } or { error }. Length is counted in characters (code points), not UTF-16 units.
export function checkName(input) {
  if (typeof input !== 'string') return { error: 'empty' };
  const name = input.normalize('NFC')
    .replace(/\s+/g, ' ')
    // Control and text-direction override characters. ZWNJ and ZWJ stay: Persian and emoji need them.
    .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/^[ \u200c\u200d]+|[ \u200c\u200d]+$/g, '');
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(name)) return { error: 'empty' };
  if ([...name].length > MAX_NAME) return { error: 'long' };
  return { name };
}
// Missing, damaged or unreadable data all come back as an empty name.
export function loadName(store) {
  try {
    const raw = JSON.parse(store.getItem(KEY));
    return { name: checkName(raw?.name).name ?? '', writable: !(raw?.version > VERSION) };
  } catch {
    return { name: '', writable: true };
  }
}
export function saveName(store, name) {
  try { store.setItem(KEY, JSON.stringify({ version: VERSION, name })); return true; } catch { return false; }
}
export const isNameKey = key => key === KEY || key === null;
