# Explore

`scripts/fetch-cat-data.mjs` (run by GitHub Actions) writes `data/explore.json`; `js/api/catData.js` reads and validates it; `js/features/explore.js` draws it; favorites are in `js/storage/favorites.js` (localStorage key `meowji.favorites`, version 1).

## Before publishing data
The Cat API's [data licensing conditions](https://thecatapi.com/data-licensing-conditions) (effective 2026-09-20) prohibit publishing breed data or images, including extracts, without written permission, and tie the licence to a paid subscription. The [Terms of Service](https://thecatapi.com/terms) (2023) allow free use in apps. Get written confirmation that committing this file to a public repository is allowed (aden@thatapicompany.com).

## Setup, after permission
1. Settings > Secrets and variables > Actions: secret `CAT_API_KEY`; variable `CATAPI_PUBLISH_PERMITTED` = `true`.
2. Actions > Refresh cat data > Run workflow. It then runs daily.

If the push or Pages request is refused, check branch protection and workflow permissions.

## Local development (live data)
Needs Node 20.12 or newer. No packages to install.

1. `cp .env.example .env.local`
2. Put your key in `.env.local`: `CAT_API_KEY=...` (git-ignored).
3. `npm run dev`, then open `http://localhost:8000/#explore`.
4. `http://localhost:8000/api/health` shows whether the server is up and a key is loaded. It doesn't validate the key.

`server/proxy.js` serves the frontend and forwards only `/api/breeds`, `/api/breeds/search`, `/api/breeds/{id}` and `/api/images/search`, adding the key itself. It listens on 127.0.0.1 only. `js/api/catClient.js` is the frontend client; `js/features/explore.js` draws the views.

The proxy allows 10 upstream calls per minute and caches in memory (breeds 1 hour, searches 10 minutes, images 1 minute). Opening Explore costs up to 3 calls, a breed detail up to 2.

A plain static server (`python3 -m http.server`) no longer works for local Explore, because `/api` doesn't exist there.

## Hosted site
GitHub Pages can't run the proxy. With `<meta name="meowji-api-base" content="">` left empty, hosted pages keep using `data/explore.json` or the demo art.

Before setting it to an external https proxy:
- Get The Cat API's written permission (see above).
- Host the proxy on a service that runs Node, with the key as a server secret.
- Change `server/proxy.js` for that host: listen on a public interface, replace the localhost `Host` check, and send `Access-Control-Allow-Origin` for your Pages origin only.
- Add per-visitor rate limiting. The current limit is shared by everyone, and an origin check does not stop scripts.

## Limits
The publishing script makes up to 5 requests per run (breeds plus 4 pages of 25 images). Which breed fields and how many pages a free key returns has not been checked with a real key; missing fields are hidden. Attribution is shown in Explore.

Tests: `npm test`
