export function shuffle(list, random = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function createSession(rounds) {
  let index = 0, score = 0, answered = false;
  return {
    total: rounds.length,
    get index() { return index; }, get score() { return score; }, get done() { return index >= rounds.length; },
    get round() { return rounds[index]; },
    // Only the first answer to a round counts.
    answer(choice) {
      if (answered || this.done) return null;
      answered = true;
      const correct = choice === rounds[index].answer;
      if (correct) score++;
      return correct;
    },
    next() { if (answered) { index++; answered = false; } }
  };
}
export const triviaRounds = (bank, random) => shuffle(bank, random).slice(0, 10).map(([category, question, answer, ...rest]) =>
  ({ category, question, answer, choices: shuffle([answer, ...rest.slice(0, 3)], random), explain: rest[3] }));
export const validClips = manifest => (manifest?.clips ?? []).filter(c =>
  /^[\w-]+\.(wav|mp3|ogg)$/.test(c?.file) && ['food', 'brushing', 'isolation'].includes(c.label));
export const meowRounds = (clips, random) => shuffle(clips, random).slice(0, 10).map(c =>
  ({ audio: `assets/audio/${c.file}`, question: 'What was happening when this cat meowed?', answer: c.label, choices: ['food', 'brushing', 'isolation'], explain: `It was recorded in the ${c.label} situation.` }));
// A photo is used only when the data itself ties it to the breed.
async function photo(source, breed) {
  if (breed.image) return breed.image;
  const { items } = await source.images({ breedId: breed.id, limit: 1 });
  return items.find(i => i.breedId === breed.id)?.url ?? '';
}
export async function breedRounds(source, random) {
  const { items } = await source.breeds(0);
  if (items.length < 4) throw new Error('Breed data isn’t available right now.');
  const rounds = [];
  for (const breed of shuffle(items, random).slice(0, 16)) {
    const image = await photo(source, breed);
    if (!image) continue;
    const others = shuffle(items.filter(b => b.name !== breed.name), random).slice(0, 3).map(b => b.name);
    rounds.push({ image, question: 'Which breed is this?', answer: breed.name, choices: shuffle([breed.name, ...others], random), explain: breed.description });
    if (rounds.length === 10) return rounds;
  }
  throw new Error('There aren’t enough labelled cat photos for a full game.');
}
