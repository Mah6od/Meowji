# Meowji architecture audit (commit 896e016, 2026-12-23)

## Structure
`index.html`; `css/` (2 files); `js/` (app, recorder, audioProcessor, predictor, translator); `assets/images/` (3); `models/` (ONNX, labels, config); `training/` (notebooks 01-06, preprocessing.py, preprocessing_reference.json). No tests; `.github/workflows/` holds only `.gitkeep`.

## Bugs found, fixed in this change
1. **Production config was the test file.** `models/preprocessing_config.json` was byte-identical to `preprocessing_reference.json`, because notebook 06 copied the latter. Config now comes from `preprocessing.py`; notebook 06 is corrected (edited, not re-run).
2. **Inference could not run.** `extractLogMel` was a stub that threw. It is now implemented.
3. Microphone processing (echo/noise/gain) is now requested off.

## Status
- Model: input `log_mel` [batch,64,184,1] float32; output `Identity:0` [batch,3] softmax; labels brushing, food, isolation. Unchanged.
- Working in code, not yet browser-tested: recording, upload, playback, waveform, results, demo mode (`?demo=1`).

## Validation run
- JS vs Python reference: max error 5.0e-7 (limit 1e-4). One 16 kHz signal.
- ONNX Runtime Web 1.20.1 (in Node) vs Python, 20 input tensors: max difference 3.0e-7.
- Not run: browser loading of ONNX Runtime from jsDelivr, audio decoding, microphone, layouts, live Pages site.

## Remaining issues
- README still describes the methodology as planned.
- Non-WAV audio is resampled by the browser to 48 kHz first, so parity does not cover decoding.
- Every sound, even a non-meow, gets one of three classes.
- Training audio is from collar microphones; phone audio is unevaluated.
- CatMeows is CC BY-NC 4.0: non-commercial use.
- `.gitignore` ignores `data/*`, so planned `data/*.json` files would not be committed without an exception.
- Cached model and ONNX Runtime from a CDN: offline use is not guaranteed.

## GitHub Pages
Asset, module and model paths are relative, which suits `/Meowji/`. There is no hash routing or deploy workflow; "Deploy from a branch" needs none.

## Proposed architecture and migration
The app is small, so move files only when a feature needs it:
1. Browser-test this change.
2. Move predictor and audioProcessor to `js/ai/` (update imports and the parity test) and app.js to `js/core/`.
3. The Cat API: first verify free-plan limits, key rules and licensing; then `js/api/` with cache and limiter.
4. `js/storage/`, then `js/gamification/`, then Explore and games in `js/features/`.

## Regression risks
Moving modules breaks relative imports; `fetch` paths resolve against the page, not the module; a re-export of notebook 06 overwrites `models/` without a validation gate on the config; hash routing could collide with existing `#studio` anchors.
