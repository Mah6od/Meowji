export function validateFile(file) {
  if (!/\.(wav|mp3|m4a|ogg|webm)$/i.test(file.name)) return 'Choose a WAV, MP3, M4A, OGG or WebM file.';
  if (!file.size) return 'That file is empty.';
  return file.size > 10 * 1024 * 1024 ? 'That file is larger than 10 MB.' : '';
}
export async function decode(blob) {
  const context = new AudioContext();
  try { return await context.decodeAudioData(await blob.arrayBuffer()); }
  catch { throw new Error('This browser couldn’t read that audio. Try WAV or MP3.'); }
  finally { context.close(); }
}
// Must match training/03_preprocessing.ipynb, so it is not guessed here.
// Return { data: Float32Array, dims: number[] }.
export async function extractLogMel(audioBuffer, config) {
  throw new Error('Log-Mel preprocessing isn’t implemented yet.');
}
