export const TITLES = ['Beginner companion', 'Curious companion', 'Explorer', 'Expert companion', 'Master companion'];
export const levelStart = level => 50 * level * (level - 1);
export function levelFor(xp) { let l = 1; while (xp >= levelStart(l + 1)) l++; return l; }
export const titleFor = level => TITLES[Math.min(level, TITLES.length) - 1];

export const MISSIONS = [
  { id: 'analyze', name: 'Analyze one recording', xp: 20 },
  { id: 'journal', name: 'Write one journal entry', xp: 20 }
];
export const ACHIEVEMENTS = [
  { id: 'player', icon: '🎮', name: 'Playful Paws', text: 'Finish 5 games', xp: 25, met: s => s.games.played >= 5 },
  { id: 'whiz', icon: '🏅', name: 'Perfect Round', text: 'Get every answer right in a game', xp: 25, met: s => s.games.perfect >= 1 },
  { id: 'first-meow', icon: '🐾', name: 'First Meow', text: 'Complete one analysis', xp: 25, met: s => s.analyses >= 1 },
  { id: 'detective', icon: '🔎', name: 'Sound Detective', text: 'Complete 10 analyses', xp: 50, met: s => s.analyses >= 10 },
  { id: 'keeper', icon: '📔', name: 'Journal Keeper', text: 'Keep 5 journal entries', xp: 50, met: s => s.journal.length >= 5 },
  { id: 'daily', icon: '🌤️', name: 'Daily Companion', text: 'Be active 3 days in a row', xp: 50, met: s => s.streak >= 3 }
];
export function today(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}
function startDay(s, now) {
  const day = today(now);
  if (s.daily.date !== day) s.daily = { date: day, analyses: 0, done: [] };
}
// The only place XP is awarded. Call after the activity has been added to the state.
export function record(s, type, now = new Date()) {
  startDay(s, now);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (s.lastDay !== s.daily.date) {
    s.streak = s.lastDay === today(yesterday) ? s.streak + 1 : 1;
    s.lastDay = s.daily.date;
  }
  if (type === 'analyze') {
    s.analyses++;
    if (s.daily.analyses++ < 5) s.xp += 10;
  }
  const mission = MISSIONS.find(m => m.id === type);
  if (mission && !s.daily.done.includes(type)) { s.daily.done.push(type); s.xp += mission.xp; }
  for (const a of ACHIEVEMENTS)
    if (!s.achievements.includes(a.id) && a.met(s)) { s.achievements.push(a.id); s.xp += a.xp; }
  return s;
}
export const doneToday = (s, now = new Date()) => s.daily.date === today(now) ? s.daily.done : [];
export const GAME_XP_PER_DAY = 150;
// Called once per finished game, so refreshing mid-game earns nothing.
export function awardGame(s, { id, correct, total, player }, now = new Date()) {
  const day = today(now), perfect = total > 0 && correct === total;
  if (s.games.date !== day) Object.assign(s.games, { date: day, xp: 0 });
  const earned = Math.max(0, Math.min(correct * 5 + 20 + (perfect ? 10 : 0), GAME_XP_PER_DAY - s.games.xp));
  s.games.xp += earned;
  s.xp += earned;
  s.games.played++;
  if (perfect) s.games.perfect++;
  // bestBy remembers who set each best score; a tie keeps the first holder.
  if (!(id in s.games.best) || correct > s.games.best[id]) {
    s.games.best[id] = correct;
    if (player) s.games.bestBy[id] = player;
    else delete s.games.bestBy[id];
  }
  record(s, 'game', now);
  return earned;
}
