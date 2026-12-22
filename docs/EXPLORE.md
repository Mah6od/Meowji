# Explore

`scripts/fetch-cat-data.mjs` (run by GitHub Actions) writes `data/explore.json`; `js/api/catData.js` reads and validates it; `js/features/explore.js` draws it; favorites are in `js/storage/favorites.js` (localStorage key `meowji.favorites`, version 1).

## Before publishing data
The Cat API's [data licensing conditions](https://thecatapi.com/data-licensing-conditions) (effective 2026-09-20) prohibit publishing breed data or images, including extracts, without written permission, and tie the licence to a paid subscription. The [Terms of Service](https://thecatapi.com/terms) (2023) allow free use in apps. Get written confirmation that committing this file to a public repository is allowed (aden@thatapicompany.com).

## Setup, after permission
1. Settings > Secrets and variables > Actions: secret `CAT_API_KEY`; variable `CATAPI_PUBLISH_PERMITTED` = `true`.
2. Actions > Refresh cat data > Run workflow. It then runs daily.

If the push or Pages request is refused, check branch protection and workflow permissions.

## Local development
`python3 -m http.server 8000`, then open `#explore`. Without `data/explore.json`, Explore shows empty states and demo illustrations (`js/api/demoData.js`, the project’s own mascot art). The browser console still logs the 404. Pages deploys `main`, so the file belongs at `data/explore.json` in the repository. With permission: `CAT_API_KEY=... node scripts/fetch-cat-data.mjs` (set the variable without saving it in a file).

## Limits
Up to 5 requests per run (breeds plus 4 pages of 25 images). Which breed fields and how many pages a free key returns has not been checked with a real key; missing fields are hidden. Attribution is shown in Explore.

Tests: `node --test tests/explore.test.mjs`
