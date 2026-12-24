// Classic worker: TensorFlow.js loads with importScripts and inference stays off the page's thread.
const CDN = 'https://cdn.jsdelivr.net/npm/@tensorflow/';
let loading;

async function load() {
  importScripts(`${CDN}tfjs@4.22.0/dist/tf.min.js`);
  // WebAssembly is much faster; plain JavaScript is the fallback.
  try {
    importScripts(`${CDN}tfjs-backend-wasm@4.22.0/dist/tf-backend-wasm.min.js`);
    tf.wasm.setWasmPaths(`${CDN}tfjs-backend-wasm@4.22.0/dist/`);
    if (!await tf.setBackend('wasm')) await tf.setBackend('cpu');
  } catch { await tf.setBackend('cpu'); }
  const [{ resample }, { judge }, response, model] = await Promise.all([
    import('./audioProcessor.js'), import('./catScore.js'),
    fetch('../../models/yamnet/detector.json'), tf.loadGraphModel('../../models/yamnet/model.json')
  ]);
  if (!response.ok) throw new Error('detector.json');
  return { resample, judge, model, config: await response.json() };
}

async function detect(channels, rate) {
  const { resample, judge, model, config } = await loading;
  postMessage({ stage: 'listening' });
  const mono = Float64Array.from(channels[0], (_, i) => channels.reduce((a, ch) => a + ch[i], 0) / channels.length);
  // Same filter as the classifier's resampler, at YAMNet's 16 kHz. No level normalization, as in the notebook.
  const wave = Float32Array.from(resample(mono, rate,
    { sample_rate: config.sample_rate, resampler: { zero_crossings: 16, rolloff: 0.95 } }));
  const input = tf.tensor1d(wave);
  let outputs;
  try {
    outputs = model.predict(input);
    const scores = outputs.find(t => t.shape.length === 2 && t.shape[1] === 521);
    return judge(await scores.data(), 521, config);
  } finally { tf.dispose([input, outputs]); }
}

onmessage = async ({ data: { channels, rate } }) => {
  try {
    loading ??= load();
    postMessage({ result: await detect(channels, rate) });
  } catch (error) { postMessage({ error: String(error?.message ?? error) }); }
};
