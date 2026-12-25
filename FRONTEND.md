## Web app (append to README.md)

Run: `python3 -m http.server 8000`, then open http://localhost:8000 (add `?demo=1` for labelled sample results).

Deploy: push, then GitHub Settings > Pages > Deploy from a branch > main, root. Microphone access needs HTTPS or localhost.

To connect the model:
1. Add `cat_model.onnx`, `labels.json` (classes in output order) and `preprocessing_config.json` to `models/`.
2. Preprocessing lives in `js/ai/audioProcessor.js`. After changing notebook 03, run `node tests/parity.mjs` (Node 22+).
3. Check that the model has one float32 input and returns logits or softmax scores.

External dependencies: Google Fonts; ONNX Runtime Web 1.20.1 (jsDelivr, loaded only for inference).

## Layout
`js/core` entry point and hash router (`.view` blocks in `index.html`), `js/ai` preprocessing and inference, `js/storage` versioned progress (localStorage key `meowji.progress`), `js/gamification` rules, `js/features` progress and journal UI.

Level n starts at 50·n·(n−1) XP. Analysis: 10 XP (5 per day, not in demo mode). Daily missions: 20 XP each. Tests: `node --test tests/progress.test.mjs` and `node tests/parity.mjs`.

## Your name
On the first visit Meowji asks what to call you. The name is stored in localStorage key `meowji.user` as `{ "version": 1, "name": "…" }`, can be changed in Settings, and is kept when progress is reset. It is trimmed, limited to 30 characters and may be written in any script, including Persian. Best game scores also record the name used when they were set (`games.bestBy`).

It is display text only, not authentication or account security. It exists only in that browser, does not identify the same person on other devices or browsers, and is removed when browser data is cleared. Nothing else personal is collected.

## Cat sound check
Before classifying, YAMNet (TensorFlow.js, `models/yamnet/`) checks that the clip holds a cat sound. The score is the `Cat` class averaged over all frames; 0.5 or higher passes (`models/yamnet/detector.json`). This matches the Colab notebook. Otherwise the classifier does not run and no XP is given.

It runs in a Web Worker on first use (about 16 MB of model files, plus TensorFlow.js 4.22.0 from jsDelivr). `?demo=1` skips it. The filter has only been tried on a few clips and can be wrong in both directions.

## Trimming
After recording or uploading, two handles choose the part to analyze (at least 0.5 s). Only that part reaches the cat check and the classifier; the full recording stays in memory until it is replaced, so Reset restores it. Handles also work with the arrow keys (Shift for 1 s), Home and End. XP is given once per recording, however it is trimmed.
