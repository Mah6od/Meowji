# Cat sound check: test plan

Compare the browser with the Colab notebook on the same files. The reliability of the filter is not established.

| Case | Expected | Colab | Browser |
|---|---|---|---|
| Real cat meow | pass | 0.9237 | pending |
| Human speech | reject | 0.0000 | pending |
| Human imitating a cat | reject | 0.0031 | pending |
| Baby crying | reject | 0.0041 | pending |
| Meow mixed with speech | pass | pending | pending |
| Meow with background noise | pass | pending | pending |
| Quiet meow | pass | pending | pending |
| Environmental sounds | reject | pending | pending |

Also check: a single meow in a long recording (the score is averaged over the whole clip), CatMeows 8 kHz files, microphone recording, a real phone (Android and iOS Safari), and the live GitHub Pages site.

Checked in headless Chromium: loading only on first use, rejection of silence and tones (no classifier, no XP), a forced pass into the classifier, repeated runs, reload, a failed model download and retry, a failed CDN, demo mode, a 360px screen, and a `/Meowji/` subpath.
