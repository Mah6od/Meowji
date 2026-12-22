# Meowji

An AI-based cat vocalization and behavioral-context classifier. It predicts the recording context of a meow (Food, Brushing, Isolation). It does **not** translate cat language or detect emotion or pain.

## Status
Phase 1 (dataset acquisition) is written. It has been tested only on synthetic files, not yet run on the real dataset. No model exists yet.

## Research objective
Measure how well a small model, able to run in a browser, predicts the context of meows from **cats it has never heard**.

## Dataset
[CatMeows](https://zenodo.org/records/4008297), version 1.0.2, DOI 10.5281/zenodo.4008297, University of Milan.

- 440 meows from 21 cats (Maine Coon, European Shorthair)
- Reported class counts: Isolation 221, Brushing 127, Food 92
- Recorded with a collar-mounted Bluetooth headset at 8 kHz

**License:** CC BY-NC 4.0. The record also limits use to scientific research and non-commercial purposes. Attribution is required, so the future web app must credit the authors and stay non-commercial (no ads or paid features). The dataset is not redistributed here.

Citation: Ludovico, L.A. et al. *CatMeows: A Publicly-Available Dataset of Cat Vocalizations.* MMM 2021, LNCS 12573, 230-243.

## Repository structure
```text
index.html, css/, js/, assets/   web app (not implemented)
models/                          exported ONNX model and configs (Phases 3 and 6)
training/                        Colab notebooks, one per phase
data/                            local data (git-ignored)
.github/workflows/               deployment (not implemented)
```

## Running in Google Colab
1. Open `training/01_download_dataset.ipynb` (File > Upload notebook, or open it from GitHub).
2. Run all cells. Approve the Google Drive prompt so outputs persist between sessions.

Outputs go to `MyDrive/Meowji/`. Set `USE_DRIVE = False` to keep them in the temporary runtime instead.

For local runs: `pip install numpy pandas soundfile jupyter`, then run the notebook from the repository root.

| Output | Content |
|---|---|
| `data/raw/dataset.zip` | Original archive, checksum-verified |
| `data/processed/metadata.csv` | One row per audio file |
| `data/processed/dataset_summary.json` | Counts and validation results |
| `data/processed/project_config.json` | Seed, dataset version, class mapping |

## Methodology (planned)
- **Training:** lightweight CNN on log-mel spectrograms.
- **Splits:** grouped by cat ID; no cat appears in more than one split. With 21 cats, grouped cross-validation is likely needed.
- **Evaluation:** balanced accuracy and macro F1 first, plus per-class and per-cat results.

## Limitations
- Small and imbalanced; some cats contribute 5 files, others over 50.
- Context is confounded with environment (Isolation took place in an unfamiliar room), so a model may learn room acoustics.
- Training audio is narrowband (0-4 kHz) from a collar microphone. Phone or laptop recordings differ a lot, so accuracy in the web app is likely to be lower than in evaluation.
- Only two breeds. There is no "not a meow" class, so any sound would get one of the three labels.

## Roadmap
1. Data acquisition
2. Exploratory analysis
3. Preprocessing
4. Training
5. Evaluation
6. ONNX export
7. Web app and GitHub Pages deployment

## Web app features
Record or upload a cat sound and see a possible context, analyzed in your browser. Earn XP, levels and achievements, complete daily missions and keep a private cat journal stored on your device.

## Explore
Daily Cat, Breed Explorer, Gallery and Favorites, fed by a generated data file. Setup and licensing: [docs/EXPLORE.md](docs/EXPLORE.md).
