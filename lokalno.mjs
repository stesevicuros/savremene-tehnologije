// Lokalno pokretanje bez Vercela:  node lokalno.mjs   →  http://localhost:3000
// Služi fajlove iz public/ i poziva funkcije iz api/ isto kao Vercel.
// Ako postoji fajl .env.local (npr. sa KV_REST_API_URL i KV_REST_API_TOKEN), učitava ga.

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const KORIJEN = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT || 3000);

if (existsSync(join(KORIJEN, '.env.local'))) {
  for (const red of readFileSync(join(KORIJEN, '.env.local'), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/.exec(red);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}

const TIPOVI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.map': 'application/json' };

async function pozoviFunkciju(ime, req, res, url) {
  const putanja = join(KORIJEN, 'api', ime + '.js');
  if (!/^[a-z]+$/.test(ime) || !existsSync(putanja)) { res.writeHead(404).end('Nema te funkcije'); return; }
  const dijelovi = [];
  for await (const dio of req) dijelovi.push(dio);
  const sirovo = Buffer.concat(dijelovi).toString('utf8');
  let tijelo = sirovo;
  if ((req.headers['content-type'] || '').includes('application/json') && sirovo) {
    try { tijelo = JSON.parse(sirovo); } catch { tijelo = {}; }
  }
  // isti dodaci koje Vercel daje funkcijama: req.query, req.body, res.status(), res.json()
  req.query = Object.fromEntries(url.searchParams);
  req.body = tijelo;
  res.status = kod => { res.statusCode = kod; return res; };
  res.json = objekat => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(objekat)); return res; };
  const modul = await import(pathToFileURL(putanja).href);
  await modul.default(req, res);
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await pozoviFunkciju(url.pathname.slice(5), req, res, url);
    let relativno = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    if (!relativno || relativno.endsWith('/') || relativno.endsWith('\\')) relativno += 'index.html';
    const fajl = join(KORIJEN, 'public', relativno);
    if (!fajl.startsWith(join(KORIJEN, 'public'))) { res.writeHead(403).end(); return; }
    const sadrzaj = await readFile(fajl);
    res.writeHead(200, { 'Content-Type': TIPOVI[extname(fajl)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(sadrzaj);
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'EISDIR') res.writeHead(404).end('Nije nađeno');
    else { console.error(e); if (!res.headersSent) res.writeHead(500); res.end('Greška: ' + e.message); }
  }
}).listen(PORT, () => {
  console.log('Monitoring rijeka radi na http://localhost:' + PORT);
  console.log(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
    ? 'Baza: povezana (Upstash Redis).'
    : 'Baza: nije povezana – podaci se čuvaju samo u memoriji, a nalozi ne rade.');
});
