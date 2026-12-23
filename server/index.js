import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createApp } from './proxy.js';

let env = {};
try { env = parseEnv(readFileSync(new URL('../.env.local', import.meta.url), 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const raw = (env.CAT_API_KEY ?? process.env.CAT_API_KEY ?? '').trim();
const key = raw === 'your_key_here' ? '' : raw;
const port = Number(env.PORT ?? process.env.PORT) || 8000;

createApp({ key })
  .on('error', error => { console.error(error.code === 'EADDRINUSE' ? `Port ${port} is busy. Set PORT in .env.local.` : error.message); process.exit(1); })
  .listen(port, '127.0.0.1', () => {
    console.log(`Meowji:  http://localhost:${port}`);
    console.log(`Health:  http://localhost:${port}/api/health`);
    console.log(key ? 'API key loaded.' : 'No API key. Copy .env.example to .env.local, add your key, and restart.');
  });
