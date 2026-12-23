import { createSession, triviaRounds, meowRounds, breedRounds, validClips } from './engine.js';
import { QUESTIONS } from './questions.js';
import { createLoader } from '../../api/catData.js';
import { apiBase, createApiSource, createStaticSource } from '../../api/catClient.js';
import { onGame, bestScores } from '../companion.js';
import { currentName, nameTag } from '../identity.js';

const base = apiBase(document.querySelector('meta[name="meowji-api-base"]')?.content, location.hostname);
const source = base ? createApiSource(base, url => fetch(url)) : createStaticSource(createLoader(url => fetch(url, { cache: 'no-cache' })));
const GAMES = {
  trivia: { name: 'Cat Trivia', text: 'Ten questions about cats.', level: 'Easy', art: 'think', load: async () => triviaRounds(QUESTIONS) },
  'guess-breed': { name: 'Guess the Breed', text: 'Name the cat in the photo.', level: 'Medium', art: 'wave', load: () => breedRounds(source) },
  'guess-meow': { name: 'Guess the Meow', text: 'Listen and guess the situation.', level: 'Hard', art: 'work', load: async () => {
    const response = await fetch('assets/audio/meows.json').catch(() => null);
    const clips = response?.ok ? validClips(await response.json().catch(() => null)) : [];
    if (clips.length < 10) throw new Error('This game needs licensed meow recordings, which haven’t been added yet.');
    return meowRounds(clips);
  } }
};
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const button = (text, onclick, cls = 'btn') => el('button', { className: cls, textContent: text, onclick });
const back = () => el('a', { href: '#games', textContent: '← All games' });

function hub() {
  const best = bestScores();
  document.getElementById('gameHub').replaceChildren(...Object.entries(GAMES).map(([id, g]) => el('article', { className: 'card game-card' },
    el('img', { src: `assets/images/${g.art}.png`, alt: '', width: 140, height: 140 }), el('h3', { textContent: g.name }),
    el('p', { textContent: g.text }), el('p', { className: 'hint', textContent: `${g.level}${id in best ? ` · Best ${best[id]}/10` : ''}` }),
    el('a', { className: 'btn', href: `#${id}`, textContent: 'Play', ariaLabel: `Play ${g.name}` }))));
}
const busy = new Set();
async function start(id) {
  const host = document.getElementById(`game-${id}`);
  if (busy.has(id)) return;
  busy.add(id);
  host.replaceChildren(back(), el('p', { role: 'status', textContent: 'Getting your game ready…' }));
  try { play(id, host, createSession(await GAMES[id].load())); }
  catch (error) {
    const message = error.kind === 'rate_limit' ? 'The cat service is busy. Try again in a little while.'
      : error.kind ? 'Couldn’t reach the cat service. Try again later.' : error.message;
    host.replaceChildren(back(), el('p', { role: 'alert', textContent: message }), button('Try again', () => start(id), 'btn soft'));
  }
  busy.delete(id);
}
function play(id, host, session) {
  if (session.done) {
    const earned = onGame({ id, correct: session.score, total: session.total, player: currentName() });
    const again = button('Play again', () => start(id));
    host.replaceChildren(el('img', { src: 'assets/images/dance.png', alt: '', width: 160, height: 160 }),
      currentName()
        ? el('h2', {}, nameTag(), `, you scored ${session.score} out of ${session.total}`)
        : el('h2', { textContent: `You scored ${session.score} out of ${session.total}` }),
      el('p', { textContent: earned ? `+${earned} XP` : 'Today’s game XP limit is reached. Play on for fun.' }), again, back());
    return again.focus();
  }
  const round = session.round;
  const feedback = el('p', { role: 'status', className: 'feedback' });
  const next = button(session.index === session.total - 1 ? 'See results' : 'Next question', () => { session.next(); play(id, host, session); });
  next.hidden = true;
  const choices = round.choices.map(choice => button(choice, event => {
    const correct = session.answer(choice);
    if (correct === null) return;
    for (const c of choices) { c.disabled = true; if (c.textContent === round.answer) c.classList.add('right'); }
    if (!correct) event.currentTarget.classList.add('wrong');
    feedback.textContent = `${correct ? '✓ Correct!' : `✗ It was ${round.answer}.`} ${round.explain ?? ''}`;
    next.hidden = false;
    next.focus();
  }, 'choice'));
  const media = [];
  if (round.image) {
    const img = el('img', { src: round.image, alt: 'Cat to identify', className: 'game-photo' });
    img.onerror = () => { img.alt = 'This photo couldn’t load. Take your best guess.'; };
    media.push(img);
  }
  if (round.audio) {
    const audio = el('audio', { src: round.audio, controls: true });
    media.push(audio, button('↻ Replay', () => { audio.currentTime = 0; audio.play(); }, 'btn soft'));
  }
  host.replaceChildren(back(), el('p', { textContent: `Round ${session.index + 1} of ${session.total} · Score ${session.score}` }),
    el('progress', { max: session.total, value: session.index, ariaLabel: 'Game progress' }),
    ...media, el('h2', { textContent: round.question }), el('div', { className: 'choices' }, ...choices), feedback, next);
}
const started = new Set();
addEventListener('viewchange', e => {
  for (const audio of document.querySelectorAll('.game audio')) audio.pause();
  if (e.detail === 'games') hub();
  if (e.detail in GAMES && !started.has(e.detail)) { started.add(e.detail); start(e.detail); }
});
