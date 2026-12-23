import { createApp } from './proxy.js';

const production = process.env.RENDER === 'true' || process.env.NODE_ENV === 'production';
// Local convenience only: load .env.local into the environment. Existing variables win.
if (!production) {
  try { process.loadEnvFile(new URL('../.env.local', import.meta.url)); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
const fail = message => { console.error(message); process.exit(1); };

const raw = (process.env.CAT_API_KEY ?? '').trim();
const key = raw === 'your_key_here' ? '' : raw;
const port = Number(process.env.PORT) || 8000;
let allowedOrigin;
if (production) {
  allowedOrigin = (process.env.ALLOWED_ORIGIN ?? '').trim().replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(allowedOrigin))
    fail('Set ALLOWED_ORIGIN to the site origin, for example https://user.github.io (lowercase, no path).');
}

const server = createApp({ key, allowedOrigin })
  .on('error', error => fail(error.code === 'EADDRINUSE' ? `Port ${port} is busy. Set PORT.` : error.message))
  .listen(port, production ? '0.0.0.0' : '127.0.0.1', () => {
    if (production) console.log(`Proxy on port ${port} for ${allowedOrigin}`);
    else console.log(`Meowji:  http://localhost:${port}\nHealth:  http://localhost:${port}/api/health`);
    console.log(key ? 'API key loaded.' : production ? 'CAT_API_KEY is not set.' : 'No API key. Copy .env.example to .env.local, add your key, and restart.');
  });
process.on('SIGTERM', () => server.close(() => process.exit(0)));
