import { extractLogMel } from './audioProcessor.js';
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
export const isDemo = new URLSearchParams(location.search).get('demo') === '1';
let loading;
async function getJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(path);
  return response.json();
}
async function load() {
  const [labels, config] = await Promise.all([getJson('models/labels.json'), getJson('models/preprocessing_config.json')]);
  await new Promise((onload, onerror) =>
    document.head.append(Object.assign(document.createElement('script'), { src: ORT + 'ort.min.js', onload, onerror })));
  ort.env.wasm.wasmPaths = ORT;
  const session = await ort.InferenceSession.create('models/cat_model.onnx');
  return { labels: labels.class_names ?? labels.labels ?? Object.values(labels), config, session };
}
export async function predict(audioBuffer) {
  if (isDemo) return [['food', 0.6], ['brushing', 0.25], ['isolation', 0.15]];
  loading ??= load().catch(() => { loading = null; throw new Error('The model isn’t available yet, so no prediction was made.'); });
  const { labels, config, session } = await loading;
  const { data, dims } = extractLogMel(
    Array.from({ length: audioBuffer.numberOfChannels }, (_, i) => audioBuffer.getChannelData(i)), audioBuffer.sampleRate, config);
  const input = new ort.Tensor('float32', data, dims);
  let output;
  try { output = await session.run({ [session.inputNames[0]]: input }); }
  finally { input.dispose(); }
  let scores = Array.from(output[session.outputNames[0]].data);
  Object.values(output).forEach(tensor => tensor.dispose());
  if (scores.length !== labels.length) throw new Error('The model and its labels don’t match.');
  // Softmax only if the model returned logits.
  if (scores.some(s => s < 0) || Math.abs(scores.reduce((a, b) => a + b) - 1) > 0.01) {
    const exp = scores.map(s => Math.exp(s - Math.max(...scores)));
    const sum = exp.reduce((a, b) => a + b);
    scores = exp.map(v => v / sum);
  }
  return labels.map((label, i) => [label, scores[i]]).sort((a, b) => b[1] - a[1]);
}
