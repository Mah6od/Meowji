# Browser validation (2026-12-23)

**Tested code:** commit 896e016 plus local fixes not yet on GitHub. **Commit 896e016 alone cannot run inference** (placeholder preprocessing, wrong production config).

**Environment:** headless Chromium 159.0.8154.112 on Linux, fake microphone, local server at `/Meowji/`. jsDelivr requests were served from the npm package onnxruntime-web 1.20.1; Google Fonts were blocked. Test audio was synthetic.

| Scenario | Status | Notes |
|---|---|---|
| Page load | PASS | Only console errors: the blocked fonts |
| Model and WASM load, inference, result | PASS (local CDN copy) | |
| Model or config request fails, then retry | PASS | Clear message; retry succeeds |
| Runtime script fails, then retry | PASS | |
| WAV (mono, stereo), MP3, OGG, WebM, M4A upload | PASS | |
| Corrupt file, wrong extension (incl. FLAC), over 10 MB | PASS | Rejected with a message |
| Silent file / clipped file | PASS | Silent is refused; clipped is analyzed |
| 0.05 s file | **FAIL** | Gets a normal prediction |
| Record, stop, analyze; live waveform | PASS | Fake microphone |
| 30 s automatic stop | NOT TESTED | |
| Permission denied | PASS (simulated error) | Real browser prompt NOT TESTED |
| Playback | PASS | Position advances; sound not heard |
| Demo mode, reload with `?demo=1#studio` | PASS | |
| 375 px viewport | PASS | No horizontal overflow or broken images |
| Firefox, Safari, iOS, Android devices | NOT TESTED | |
| Live GitHub Pages and real jsDelivr | NOT TESTED | No network access to them |

Screenshots were inspected during testing and are not committed.

## Audio preprocessing
- WAV is decoded at its native rate. Chromium scales positive 16-bit samples by 1/32767, Python by 1/32768: sample difference up to 1.5e-5, feature difference up to 0.0017, output difference below 1e-7. Not changed.
- Compressed audio is decoded at 48 kHz. Compared with ffmpeg decoding plus the Python pipeline, the largest feature difference was 0.11 (MP3, 8 kHz source) and 0.2 (WebM); output differences stayed below 2e-5. Not changed.
- These features exceed the 1e-4 tolerance used for identical inputs. Synthetic signals cannot show the effect on real meows.
- Short clips are zero-padded; long clips are cut to the most energetic 3 s. Stereo is averaged.

## Model loading
ONNX Runtime Web 1.20.1; input `log_mel` float32 `[1,64,184,1]`; three outputs. The session is reused. Tensors are not explicitly disposed; no problem observed, memory not profiled.

## Change made during validation
Raw scores and bars were removed from results: a value shown as 1.00 reads as certainty.

## Release blockers
1. The fixes are not on GitHub.
2. Live Pages, a real microphone on a phone, and Safari are untested.
3. No minimum recording length.

Also open: non-meow sounds still get a label; the dataset licence is non-commercial (CC BY-NC 4.0).
