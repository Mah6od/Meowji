export async function startRecording({ onStream, onDone }) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
    throw new Error('Recording isn’t supported here. Upload a file instead.');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) {
    throw new Error(e.name === 'NotAllowedError'
      ? 'Microphone access was denied. Allow it in your browser’s site settings, or upload a file.'
      : 'No working microphone was found. Upload a file instead.');
  }
  const release = () => stream.getTracks().forEach(t => t.stop());
  try {
    const recorder = new MediaRecorder(stream), chunks = [];
    recorder.ondataavailable = e => chunks.push(e.data);
    recorder.onstop = () => { release(); onDone(new Blob(chunks, { type: recorder.mimeType })); };
    recorder.start();
    onStream(stream);
    return () => recorder.state !== 'inactive' && recorder.stop();
  } catch { release(); throw new Error('Recording couldn’t start. Upload a file instead.'); }
}
