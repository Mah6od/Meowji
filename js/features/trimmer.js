// Preview-and-trim step between recording and analysis. The original recording is never changed.
import { moveEdge, cut, peaks, stamp } from '../ai/trim.js';

const $ = id => document.getElementById(id);
const BARS = 64;

export function createTrimmer({ onChange, onError }) {
  const canvas = $('trimWave'), pen = canvas.getContext('2d'), area = $('trimArea');
  const handles = { start: $('trimStart'), end: $('trimEnd') };
  let buffer, shape, selection, context, source, frame, busy = false, cached;

  const isFull = () => selection.start === 0 && selection.end === buffer.duration;

  function render() {
    const { duration } = buffer, { start, end } = selection;
    const from = start / duration, to = end / duration;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    shape.forEach((peak, i) => {
      const middle = (i + 0.5) / BARS;
      pen.fillStyle = middle >= from && middle <= to ? '#376a9d' : '#b9d8f5';
      const height = Math.max(4, peak * (canvas.height - 24));
      pen.fillRect(i * canvas.width / BARS + 1, (canvas.height - height) / 2, canvas.width / BARS - 3, height);
    });
    area.style.setProperty('--from', `${from * 100}%`);
    area.style.setProperty('--to', `${to * 100}%`);
    for (const [edge, handle] of Object.entries(handles)) {
      handle.setAttribute('aria-valuemax', duration.toFixed(1));
      handle.setAttribute('aria-valuenow', selection[edge].toFixed(1));
      handle.setAttribute('aria-valuetext', stamp(selection[edge]));
    }
    $('trimFrom').textContent = stamp(start);
    $('trimTo').textContent = stamp(end);
    $('trimLength').textContent = `${(end - start).toFixed(1)} s selected of ${duration.toFixed(1)} s`;
    $('trimReset').disabled = busy || isFull();
  }
  function stop() {
    cancelAnimationFrame(frame);
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
      source = null;
    }
    $('trimHead').hidden = true;
    $('trimPlay').textContent = '▶ Play';
  }
  // Web Audio stops on the exact sample, so nothing outside the selection is ever heard.
  async function play() {
    try {
      context ??= new AudioContext();
      await context.resume();
      const node = context.createBufferSource(), { start, end } = selection, began = context.currentTime;
      node.buffer = buffer;
      node.connect(context.destination);
      node.onended = stop;
      node.start(0, start, end - start);
      source = node;
      $('trimPlay').textContent = '■ Stop';
      $('trimHead').hidden = false;
      (function follow() {
        const at = Math.min(end, start + context.currentTime - began);
        $('trimHead').style.left = `${at / buffer.duration * 100}%`;
        frame = requestAnimationFrame(follow);
      })();
    } catch {
      stop();
      onError('This browser couldn’t play the preview. You can still analyze the clip.');
    }
  }
  function move(edge, time) {
    if (busy || !buffer) return;
    const next = moveEdge(selection, edge, time, buffer.duration);
    if (next.start === selection.start && next.end === selection.end) return;
    stop();
    selection = next;
    render();
    onChange();
  }
  for (const [edge, handle] of Object.entries(handles)) {
    let drag = null;
    handle.onpointerdown = event => {
      if (busy || drag || event.button > 0) return;
      event.preventDefault();
      handle.focus({ preventScroll: true });
      handle.setPointerCapture(event.pointerId);
      // Remember where the finger is relative to the edge, so the edge doesn't jump.
      drag = { id: event.pointerId, x: event.clientX, time: selection[edge] };
    };
    handle.onpointermove = event => {
      if (event.pointerId !== drag?.id) return;
      move(edge, drag.time + (event.clientX - drag.x) / area.clientWidth * buffer.duration);
    };
    handle.onpointerup = handle.onpointercancel = handle.onlostpointercapture = () => { drag = null; };
    handle.onkeydown = event => {
      const step = event.shiftKey ? 1 : 0.1;
      const to = { ArrowLeft: selection?.[edge] - step, ArrowDown: selection?.[edge] - step,
        ArrowRight: selection?.[edge] + step, ArrowUp: selection?.[edge] + step, Home: 0, End: buffer?.duration }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      move(edge, to);
    };
  }
  $('trimPlay').onclick = () => source ? stop() : play();
  $('trimReset').onclick = () => {
    stop();
    selection = { start: 0, end: buffer.duration };
    cached = null;
    render();
    onChange();
  };

  return {
    stop,
    load(recording) {
      stop();
      buffer = recording;
      shape = peaks(buffer.getChannelData(0), BARS);
      selection = { start: 0, end: buffer.duration };
      cached = null;
      render();
    },
    clear() { stop(); buffer = cached = null; },
    // The same selection gives the same object, so its cat message isn't requested twice.
    clip() {
      const key = `${selection.start}:${selection.end}`;
      if (cached?.key !== key) cached = { key, clip: cut(buffer, selection) };
      return cached.clip;
    },
    setBusy(value) {
      busy = value;
      if (value) stop();
      $('trim').classList.toggle('locked', value);
      for (const handle of Object.values(handles)) handle.setAttribute('aria-disabled', value);
      $('trimPlay').disabled = value;
      $('trimReset').disabled = value || !buffer || isFull();
    }
  };
}
