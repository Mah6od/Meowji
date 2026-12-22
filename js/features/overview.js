// Read-only summary for the dashboard and profile. Rules and saving stay in their own modules.
import { load } from '../storage/userProgress.js';
import { ACHIEVEMENTS, today } from '../gamification/progression.js';

const $ = id => document.getElementById(id);
function render() {
  let store;
  try { store = window.localStorage; } catch { return; }
  const { state } = load(store);
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const streak = [today(now), today(yesterday)].includes(state.lastDay) ? state.streak : 0;
  const earned = ACHIEVEMENTS.filter(a => state.achievements.includes(a.id));
  $('streak').textContent = `🔥 Streak: ${streak} ${streak === 1 ? 'day' : 'days'}`;
  $('highlights').textContent = `${earned.length} of ${ACHIEVEMENTS.length} unlocked ${earned.map(a => a.icon).join(' ')}`;
  $('profile').textContent = $('level').textContent;
  $('profileStats').textContent = `XP: ${state.xp} · Analyses: ${state.analyses} · Journal entries: ${state.journal.length} · Streak: ${streak}`;
}
// Filters the list the journal has drawn, without touching its data.
function filter() {
  const query = $('search').value.trim().toLowerCase();
  let shown = 0;
  for (const item of $('entries').children) {
    item.hidden = !item.textContent.toLowerCase().includes(query) && Boolean(item.querySelector('time'));
    if (item.querySelector('time') && !item.hidden) shown++;
  }
  $('noMatch').hidden = !query || shown > 0;
}
new MutationObserver(render).observe($('xp'), { childList: true });
new MutationObserver(filter).observe($('entries'), { childList: true });
$('search').addEventListener('input', filter);
addEventListener('viewchange', render);
render();
