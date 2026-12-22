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
