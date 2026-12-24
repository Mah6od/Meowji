# Meowji voice Worker

`POST /message` turns the classifier's three scores into one sentence.

Request (from an allowed origin):

    {"isolation": 0.46, "food": 0.41, "brushing": 0.13}

Response: `{"message": "…"}`. Errors: `{"error": "…"}` with 400, 403, 404, 405, 429, 500, 502 or 504.

## Deploy
Needs a Cloudflare account and Node 22 or later.

    cd worker
    npx wrangler login
    npx wrangler deploy
    npx wrangler secret put ARVAN_API_KEY

The last command prompts for the key. Paste it there, never into a file in the repo. Either the bare key or `apikey <key>` works; `Bearer <token>` is also sent as is.

`deploy` prints the address, such as `https://meowji-voice.<your-subdomain>.workers.dev`.

## Check it
    curl -i https://meowji-voice.<your-subdomain>.workers.dev/message \
      -H "Origin: https://mah6od.github.io" -H "Content-Type: application/json" \
      -d '{"isolation":0.46,"food":0.41,"brushing":0.13}'

On a 502 or 504, run `npx wrangler tail` and repeat the request to see the reason.

## Connect the site
In `index.html`:

    <meta name="meowji-voice-url" content="https://meowji-voice.<your-subdomain>.workers.dev/message">

Commit and push. Empty content turns the AI call off and shows a built-in sentence.

## Settings (`wrangler.toml`)
`ALLOWED_ORIGIN` (comma-separated, no path), `ARVAN_BASE_URL`, `ARVAN_MODEL`, and a limit of 10 requests a minute per address. The limit slows abuse; it is not a spending cap, because scripts can fake the origin.

## Run locally
Put `ARVAN_API_KEY=…` in `worker/.dev.vars` (git-ignored), then:

    npx wrangler dev --var ALLOWED_ORIGIN:http://localhost:8000

Serve the site with `python3 -m http.server 8000`. The page only calls `https` addresses, so test the local Worker with curl, or use the deployed one with `http://localhost:8000` added to `ALLOWED_ORIGIN`.
