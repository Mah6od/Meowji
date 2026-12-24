// Asks the Worker for the cat's sentence. Only the three scores leave the device.
const FALLBACK = {
  food: 'I might be ready for a snack, if my favorite human would like to check my bowl!',
  brushing: 'I wonder if it could be time for a gentle brush, favorite human!',
  isolation: 'I might like a little company, so come say hello when you can!'
};
// scores: [[label, probability], …] sorted from highest, as the classifier returns them.
export const fallbackMessage = scores => FALLBACK[scores[0][0]] ?? 'I have something to tell you, favorite human!';

export function createCatVoice(url, fetcher = (...args) => fetch(...args), timeout = 10000) {
  const cache = new WeakMap();
  async function request(scores) {
    const response = await fetcher(url, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(scores)), signal: AbortSignal.timeout(timeout)
    });
    if (!response.ok) throw new Error('voice unavailable');
    const { message } = await response.json();
    if (typeof message !== 'string' || !message.trim()) throw new Error('empty message');
    return message.trim();
  }
  // Never rejects. One request per clip; a failed one can be retried by analyzing again.
  return function speak(clip, scores) {
    if (!url?.startsWith('https://')) return Promise.resolve(fallbackMessage(scores));
    if (!cache.has(clip)) cache.set(clip, request(scores).catch(() => { cache.delete(clip); return null; }));
    return cache.get(clip).then(message => message ?? fallbackMessage(scores));
  };
}
