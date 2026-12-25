import { startRecording } from '../recorder.js';
import { onAnalysis } from '../features/companion.js';
import { validateFile, decode, MIN_SECONDS, TOO_SHORT } from '../ai/audioProcessor.js';
import { predict, isDemo } from '../ai/predictor.js';
import { detectCat, NO_CAT } from '../ai/catDetector.js';
import { interpret } from '../translator.js';
import { createCatVoice } from '../api/catVoice.js';
import { createTrimmer } from '../features/trimmer.js';

const $ = id => document.getElementById(id);
const canvas = $('wave'), pen = canvas.getContext('2d');
const rewarded = new WeakSet();
const speak = createCatVoice(document.querySelector('meta[name="meowji-voice-url"]')?.content);
let audio, spoken, stop, ticker, frame, live, version = 0;
const studio = document.querySelector('.studio');
// A new selection makes the previous result out of date.
const trimmer = createTrimmer({
  onChange: () => { $('result').hidden = true; $('error').textContent = ''; },
  onError: text => { $('error').textContent = text; }
});

function draw(samples) {
  const step = samples.length / 100;
  pen.clearRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = '#376a9d';
  for (let i = 0; i < 100; i++) {
    let peak = 0;
    for (let j = Math.floor(i * step); j < (i + 1) * step; j++) peak = Math.max(peak, Math.abs(samples[j] || 0));
    const h = Math.max(3, peak * canvas.height);
    pen.fillRect(i * 6, (canvas.height - h) / 2, 3, h);
  }
}
function clear() {
  version++;
  audio = spoken = null;
  trimmer.clear();
  studio.classList.remove('trimming');
  for (const id of ['playback', 'result', 'status']) $(id).hidden = true;
  $('error').textContent = $('file').value = '';
  $('timer').textContent = '0:00';
  draw([]);
}
async function accept(blob) {
  const mine = version;
  try {
    const buffer = await decode(blob);
    if (mine !== version) return;
    if (buffer.duration < MIN_SECONDS) throw new Error(TOO_SHORT);
    audio = buffer;
    trimmer.load(buffer);
    studio.classList.add('trimming');
    $('playback').hidden = false;
  } catch (e) { $('error').textContent = e.message; }
}
function meter(stream) {
  live = new AudioContext();
  const analyser = live.createAnalyser(), data = new Float32Array(analyser.fftSize);
  live.createMediaStreamSource(stream).connect(analyser);
  (function loop() {
    analyser.getFloatTimeDomainData(data);
    draw(data);
    frame = requestAnimationFrame(loop);
  })();
}
function finished(blob) {
  clearInterval(ticker);
  cancelAnimationFrame(frame);
  live?.close();
  stop = null;
  $('record').textContent = 'Record again';
  $('file').disabled = false;
  accept(blob);
}
$('record').onclick = async () => {
  if (stop) return stop();
  clear();
  $('record').disabled = $('file').disabled = true;
  try {
    stop = await startRecording({ onStream: meter, onDone: finished });
    $('record').textContent = 'Stop recording';
    if ($('analyzer').hidden) stop(); // the person left while the permission prompt was open
    const start = Date.now();
    ticker = setInterval(() => {
      const s = Math.floor((Date.now() - start) / 1000);
      $('timer').textContent = `0:${String(s).padStart(2, '0')}`;
      if (s >= 30) stop?.();
    }, 250);
  } catch (e) {
    $('error').textContent = e.message;
    $('file').disabled = false;
  }
  $('record').disabled = false;
};
$('file').onchange = () => {
  const file = $('file').files[0];
  if (!file) return;
  clear();
  const problem = validateFile(file);
  if (problem) $('error').textContent = problem;
  else accept(file);
};
$('reset').onclick = $('again').onclick = () => {
  clear();
  $('record').textContent = 'Start recording';
  $('record').focus();
};
$('analyze').onclick = async () => {
  const mine = version, status = $('status');
  $('error').textContent = '';
  $('result').hidden = true;
  $('analyze').disabled = true;
  trimmer.setBusy(true);
  status.hidden = false;
  status.classList.add('busy');
  const say = text => { if (mine === version) status.lastElementChild.textContent = text; };
  say('Analyzing…');
  try {
    // Only the selection goes to the models; the full recording stays in `audio`.
    const clip = trimmer.clip();
    if (!isDemo) {
      const { is_cat } = await detectCat(clip, say);
      if (mine !== version) return;
      // Stop here: no classification, result or XP without a cat sound.
      if (!is_cat) { $('error').textContent = NO_CAT; return; }
      say('Analyzing…');
    }
    const scores = await predict(clip);
    if (mine !== version) return;
    const { en } = interpret(scores[0][0]);
    $('label').textContent = (isDemo ? 'Demo sample: ' : '') + en;
    if (!isDemo && !rewarded.has(audio)) { rewarded.add(audio); onAnalysis(); }
    $('scores').replaceChildren(...scores.map(([name, score]) => {
      const percent = score >= 0.995 ? '>99%' : score < 0.005 ? '<1%' : `${Math.round(score * 100)}%`;
      const row = document.createElement('div');
      row.className = 'score';
      row.innerHTML = '<p><span></span><span></span></p><div class="track" aria-hidden="true"><div class="fill"></div></div>';
      const [label, value] = row.querySelectorAll('span');
      label.textContent = name;
      value.textContent = percent;
      row.querySelector('.fill').style.width = `${score * 100}%`;
      return row;
    }));
    // Demo samples aren't about the person's cat, so they get no message.
    const voice = $('voice');
    spoken = clip;
    voice.hidden = isDemo;
    voice.textContent = isDemo ? '' : 'Meowji is thinking of what to say…';
    $('result').hidden = false;
    $('result').focus();
    // Not awaited: the results are already on screen.
    if (!isDemo) speak(clip, scores).then(message => { if (mine === version && clip === spoken) voice.textContent = message; });
  } catch (e) {
    if (mine === version) $('error').textContent = e.message;
  } finally {
    status.hidden = true;
    $('analyze').disabled = false;
    trimmer.setBusy(false);
  }
};
// Never keep the microphone or sound running on a screen the person can't see.
addEventListener('viewchange', e => { if (e.detail !== 'analyzer') { stop?.(); trimmer.stop(); } });
addEventListener('pagehide', () => stop?.());
$('modeNote').hidden = !isDemo;
if (location.hostname.endsWith('.github.io')) {
  const repo = location.pathname.split('/')[1];
  if (repo) Object.assign($('repo'), { href: `https://github.com/${location.hostname.split('.')[0]}/${repo}`, hidden: false });
}
