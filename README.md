# Meowji

Record a meow, check that it really is a cat, see which context it resembles, and read what your cat might be saying.

**Live app:** https://mah6od.github.io/Meowji/

Meowji is experimental. It does **not** translate cat language or detect emotion, pain or illness, and it doesn't replace a veterinarian.

## How it works
1. **Record or upload** a sound, then trim it to the part with the meow.
2. **Is that a cat?** [YAMNet](https://www.kaggle.com/models/google/yamnet) checks the clip. No clear cat sound, no result.
3. **Guess the context.** A small CNN scores three situations: food, brushing and isolation.
4. **Hear from your cat.** Qwen writes one playful sentence from those three scores.

Steps 1 to 3 run in your browser.

## Features
- Audio recording, upload and trimming
- Cat-sound filter and context classifier
- AI-written cat message, with a built-in fallback
- XP, achievements, daily missions and a cat journal
- Games: Cat Trivia, Guess the Breed, Guess the Meow
- Explore: Daily Cat, Breed Explorer, Gallery and Favorites ([setup and licensing](docs/EXPLORE.md))

## Privacy
- Audio is never uploaded.
- Only the three scores are sent, through a Cloudflare Worker, to ArvanCloud's AI service.
- Your name, journal and progress stay in your browser's storage.
- Libraries, fonts and Explore content load from third-party services.

## Model
| | |
|---|---|
| Input | 3 s of 8 kHz audio as a 64-band log-mel spectrogram |
| Architecture | 3 convolution blocks, 25,171 parameters, 101 KB (ONNX) |
| Validation balanced accuracy | 0.60 ± 0.07 over 5 cat-grouped folds (chance 0.33) |

The validation figure is optimistic, because the best checkpoint of each fold was chosen on it. Held-out test results are not published in this repository yet.

### Limitations
- Small, imbalanced data: 440 meows from 21 cats of two breeds.
- No cat is in both training and test data, but some folds share an owner between them.
- Context is tied to place: isolation was recorded in an unfamiliar room.
- Training audio came from a collar microphone. Accuracy on phone and laptop recordings is untested and likely lower.
- The cat-sound filter has had only preliminary testing ([test plan](docs/YAMNET_TESTING.md)). It can be wrong in both directions.

## Run locally
    python3 -m http.server 8000

Open http://localhost:8000. Add `?demo=1` for labelled sample results. The microphone needs HTTPS or localhost.

The message Worker allows only the live site by default; elsewhere you will see the fallback sentence.

## Test
    npm test

Needs Node 22 or later.

## Deploy
- **Site:** GitHub Pages, from the `main` branch root.
- **Cat message:** see [worker/README.md](worker/README.md). The API key is stored as a Cloudflare secret, never in this repository.

## Project layout
    index.html, css/, assets/   web app
    js/ai/                      audio processing, cat check, classifier, trimming
    js/features/                trimmer, games, progress, Explore
    models/                     ONNX classifier and YAMNet
    worker/                     cat-message Cloudflare Worker
    server/                     cat-data proxy
    training/                   notebooks 01–06: download to ONNX export
    tests/                      unit and parity tests

More detail: [FRONTEND.md](FRONTEND.md).

## Data and credits
The classifier was trained on [CatMeows](https://zenodo.org/records/4008297) 1.0.2 (University of Milan), **CC BY-NC 4.0**, limited to scientific research and non-commercial use. The dataset is not redistributed here.

> Ludovico, L.A. et al. *CatMeows: A Publicly-Available Dataset of Cat Vocalizations.* MMM 2021, LNCS 12573, 230–243.

YAMNet is by Google, Apache License 2.0.
