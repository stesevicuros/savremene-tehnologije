// Bez povezane baze: prikaz podataka i dalje radi (čuva se u memoriji), a nalozi vraćaju jasnu poruku.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lazniOpenMeteo, pozovi } from './pomocno.mjs';

let meteo, stanje, osvjezi, nalog;
before(async () => {
  meteo = await lazniOpenMeteo();
  process.env.FLOOD_API_URL = meteo.adresa + '/v1/flood';
  process.env.WEATHER_API_URL = meteo.adresa + '/v1/forecast';
  delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN;
  stanje = (await import('../api/stanje.js')).default;
  osvjezi = (await import('../api/osvjezi.js')).default;
  nalog = (await import('../api/nalog.js')).default;
});
after(() => meteo.server.close());

test('bez baze: podaci rade iz memorije, nalozi su isključeni', async () => {
  assert.equal((await pozovi(stanje)).tijelo.bazaPovezana, false);
  const r = await pozovi(osvjezi, { method: 'POST', query: { stanica: 'MOR' } });
  assert.equal(r.tijelo.osvjezeno, true, r.tijelo.greska);
  const s = (await pozovi(stanje)).tijelo;
  assert.equal(s.zastarjele.length, 6);
  assert.equal(s.istorija.length, 1);
  assert.ok(s.dnevnik.length >= 3);
  const n = await pozovi(nalog, { method: 'POST', body: { akcija: 'registracija', email: 'a@b.me', lozinka: 'lozinka123' } });
  assert.equal(n.status, 503);
});
