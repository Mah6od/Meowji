import { fresh, load, save } from '../storage/userProgress.js';
import { awardGame, record, levelFor, levelStart, titleFor, doneToday, today, MISSIONS, ACHIEVEMENTS } from '../gamification/progression.js';

const $ = id => document.getElementById(id);
let store;
try { store = window.localStorage; } catch { store = { getItem() { throw new Error(); } }; }
let { state, writable } = load(store);
let editing = null;

function el(tag, text, props = {}) { return Object.assign(document.createElement(tag), { textContent: text, ...props }); }
function commit() {
  if (!writable || !save(store, state)) $('saveNote').textContent = 'Progress can’t be saved in this browser right now.';
  render();
}
function render() {
  const level = levelFor(state.xp), start = levelStart(level), next = levelStart(level + 1);
  $('level').textContent = `Level ${level}: ${titleFor(level)}`;
  $('xp').textContent = `${state.xp} XP, ${next - state.xp} to the next level`;
  Object.assign($('xpBar'), { max: next - start, value: state.xp - start });
  $('mascot').src = `assets/images/${['sleep', 'sit', 'think', 'wave', 'dance'][Math.min(level, 5) - 1]}.png`;
  $('missions').replaceChildren(...MISSIONS.map(m =>
    el('li', `${doneToday(state).includes(m.id) ? '✓ Done' : '○'} ${m.name} (+${m.xp} XP)`)));
  $('badges').replaceChildren(...ACHIEVEMENTS.map(a => {
    const open = state.achievements.includes(a.id);
    return el('li', `${open ? a.icon : '🔒'} ${a.name}: ${a.text} (+${a.xp} XP)`, { className: open ? '' : 'locked' });
  }));
  const entries = [...state.journal].sort((a, b) => b.date.localeCompare(a.date));
  $('entries').replaceChildren(...(entries.length ? entries.map(entry => {
    const item = el('li', '');
    const edit = el('button', 'Edit', { className: 'btn soft' }), remove = el('button', 'Delete', { className: 'btn soft' });
    edit.onclick = () => { editing = entry.id; $('entryDate').value = entry.date; $('entryText').value = entry.text; $('saveEntry').textContent = 'Save changes'; $('entryText').focus(); };
    remove.onclick = () => {
      if (!confirm('Delete this entry?')) return;
      state.journal = state.journal.filter(e => e.id !== entry.id);
      if (editing === entry.id) resetForm();
      commit();
    };
    item.append(el('time', entry.date), el('p', entry.text), edit, remove);
    return item;
  }) : [el('li', 'No entries yet. What did your cat do today?')]));
}
function resetForm() {
  editing = null;
  $('entryText').value = '';
  $('entryDate').value = today();
  $('saveEntry').textContent = 'Add entry';
}
export function onGame(result) { const earned = awardGame(state, result); commit(); return earned; }
export const bestScores = () => state.games.best;
export function onAnalysis() { record(state, 'analyze'); commit(); }

$('journalForm').onsubmit = event => {
  event.preventDefault();
  const text = $('entryText').value.trim(), date = $('entryDate').value;
  if (!text || !date) return;
  const existing = state.journal.find(e => e.id === editing);
  if (existing) Object.assign(existing, { text, date });
  else { state.journal.push({ id: String(Date.now()), text, date }); record(state, 'journal'); }
  resetForm();
  commit();
};
$('resetProgress').onclick = () => {
  if (!confirm('Erase all XP, achievements and journal entries on this browser?')) return;
  state = fresh(); writable = true; resetForm(); commit();
};
// Keeps two open tabs from overwriting each other.
addEventListener('storage', () => { ({ state, writable } = load(store)); render(); });
resetForm();
render();
