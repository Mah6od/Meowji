// Asks the worker whether a clip holds a cat sound. The model loads on first use and is then reused.
export const NO_CAT = 'No clear cat sound detected. Please try recording again.';
const FAILED = 'The cat sound check couldn’t run, so nothing was analyzed. Check your connection and try again.';
const TIMEOUT = 180000; // a first download on a slow phone
let worker, queue = Promise.resolve();

function ask(audioBuffer, say) {
  if (!worker) say('Loading the sound checker (first time only)…');
  worker ??= new Worker(new URL('./catDetector.worker.js', import.meta.url));
  // Copies, so the clip stays usable for playback and the classifier.
  const channels = Array.from({ length: audioBuffer.numberOfChannels }, (_, i) => audioBuffer.getChannelData(i).slice());
  return new Promise((resolve, reject) => {
    const fail = () => {
      clearTimeout(timer);
      // A fresh worker next time, so a network problem isn't permanent.
      worker.terminate();
      worker = null;
      reject(new Error(FAILED));
    };
    const timer = setTimeout(fail, TIMEOUT);
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      if (data.stage) return say('Checking for a cat sound…');
      if (data.error) return fail();
      clearTimeout(timer);
      resolve(data.result);
    };
    worker.postMessage({ channels, rate: audioBuffer.sampleRate }, channels.map(c => c.buffer));
  });
}
// Resolves to { is_cat, cat_score }. Calls run one at a time.
export function detectCat(audioBuffer, say = () => {}) {
  const result = queue.then(() => ask(audioBuffer, say));
  queue = result.catch(() => {});
  return result;
}
