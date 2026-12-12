// Test cijelog backenda: funkcije iz api/ rade sa lažnim Open-Meteo serverom i lažnom Redis bazom.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lazniOpenMeteo, lazniRedis, pozovi, scenario } from './pomocno.mjs';

let meteo, redis, stanje, osvjezi, cron, istorija, nalog, STANICE;

before(async () => {
  meteo = await lazniOpenMeteo();
  redis = await lazniRedis();
  process.env.FLOOD_API_URL = meteo.adresa + '/v1/flood';
  process.env.WEATHER_API_URL = meteo.adresa + '/v1/forecast';
  process.env.KV_REST_API_URL = redis.adresa;
  process.env.KV_REST_API_TOKEN = redis.token;
  ({ STANICE } = await import('../api/_lib/konfiguracija.js'));
  stanje = (await import('../api/stanje.js')).default;
  osvjezi = (await import('../api/osvjezi.js')).default;
  cron = (await import('../api/cron.js')).default;
  istorija = (await import('../api/istorija.js')).default;
  nalog = (await import('../api/nalog.js')).default;
});
after(() => { meteo.server.close(); redis.server.close(); });

// pomjera vrijeme posljednjeg ažuriranja jedne rijeke unazad, da izgleda zastarjelo
function ostari(sifra, minuta) {
  const z = redis.podaci.get('stanje:' + sifra);
  const o = JSON.parse(z.v);
  o.azurirano = new Date(Date.now() - minuta * 60000).toISOString();
  z.v = JSON.stringify(o);
}
const post = (tijelo, token) => pozovi(nalog, { method: 'POST', body: tijelo, headers: token ? { authorization: 'Bearer ' + token } : {} });

test('na početku nema podataka i sve rijeke su zastarjele', async () => {
  const r = await pozovi(stanje);
  assert.equal(r.status, 200);
  assert.equal(r.tijelo.bazaPovezana, true);
  assert.equal(r.tijelo.zastarjele.length, 7);
  assert.ok(r.tijelo.stanice.every(s => s.stanje === null));
});

test('osvježavanje preuzima podatke, računa pragove i nivo, i čuva ih u bazi', async () => {
  for (const st of STANICE) {
    const r = await pozovi(osvjezi, { method: 'POST', query: { stanica: st.sifra } });
    assert.equal(r.status, 200);
    assert.equal(r.tijelo.osvjezeno, true, st.sifra + ': ' + r.tijelo.greska);
    const s = r.tijelo.stanje;
    assert.equal(s.serija.length, 61);
    assert.equal(s.padavine.length, 14);
    assert.equal(s.pragovi.brojGodina, 30);
    assert.ok(s.pragovi.p90 <= s.pragovi.q2 && s.pragovi.q2 < s.pragovi.q5 && s.pragovi.q5 < s.pragovi.q20);
    assert.ok(s.procjena.nivo >= 0 && s.procjena.nivo <= 4);
  }
  const posle = (await pozovi(stanje)).tijelo;
  assert.equal(posle.zastarjele.length, 0);
  assert.equal(posle.istorija.length, 7, 'prvo mjerenje svake rijeke je u istoriji');
  assert.ok(posle.dnevnik.length >= 21, 'dnevnik bilježi svaki poziv API-ja');
  assert.ok(posle.dnevnik.every(z => z.uspjeh && z.url.startsWith(meteo.adresa)));
});

test('svježi podaci se ne preuzimaju ponovo, a pragovi se računaju samo jednom', async () => {
  const prije = scenario.pozivi.flood;
  const r = await pozovi(osvjezi, { method: 'POST', query: { stanica: 'MOR' } });
  assert.equal(r.tijelo.osvjezeno, false);
  assert.equal(scenario.pozivi.flood, prije);
  ostari('MOR', 7 * 60);
  const r2 = await pozovi(osvjezi, { method: 'POST', query: { stanica: 'MOR' } });
  assert.equal(r2.tijelo.osvjezeno, true);
  assert.equal(scenario.pozivi.flood, prije + 1, 'samo tekući prozor, bez 30 godina istorije');
});

test('ručno osvježavanje je dozvoljeno najviše jednom u 10 minuta', async () => {
  const r = await pozovi(osvjezi, { method: 'POST', query: { stanica: 'TAR', prisilno: '1' } });
  assert.equal(r.tijelo.osvjezeno, false);
  ostari('TAR', 11);
  const r2 = await pozovi(osvjezi, { method: 'POST', query: { stanica: 'TAR', prisilno: '1' } });
  assert.equal(r2.tijelo.osvjezeno, true);
});

test('nepoznata stanica i pogrešna metoda se odbijaju', async () => {
  assert.equal((await pozovi(osvjezi, { query: { stanica: 'XYZ' } })).status, 400);
  assert.equal((await pozovi(nalog, { method: 'GET' })).status, 405);
});

let token;
test('registracija, prijava i zaštita lozinke', async () => {
  assert.equal((await post({ akcija: 'registracija', email: 'nije-email', lozinka: 'lozinka123' })).status, 400);
  assert.equal((await post({ akcija: 'registracija', email: 'ana@primjer.me', lozinka: 'kratka' })).status, 400);
  const reg = await post({ akcija: 'registracija', email: ' Ana@Primjer.me ', lozinka: 'lozinka123' });
  assert.equal(reg.status, 200);
  assert.equal(reg.tijelo.profil.email, 'ana@primjer.me');
  assert.match(reg.tijelo.token, /^[a-f0-9]{64}$/);
  assert.equal((await post({ akcija: 'registracija', email: 'ana@primjer.me', lozinka: 'lozinka123' })).status, 409);
  const sacuvano = redis.podaci.get('korisnik:ana@primjer.me').v;
  assert.ok(!sacuvano.includes('lozinka123'), 'lozinka se ne čuva u čitljivom obliku');
  assert.equal((await post({ akcija: 'prijava', email: 'ana@primjer.me', lozinka: 'pogresna-lozinka' })).status, 401);
  assert.equal((await post({ akcija: 'prijava', email: 'nema@primjer.me', lozinka: 'lozinka123' })).status, 401);
  const prijava = await post({ akcija: 'prijava', email: 'ana@primjer.me', lozinka: 'lozinka123' });
  assert.equal(prijava.status, 200);
  token = prijava.tijelo.token;
  assert.equal((await post({ akcija: 'ja' })).status, 401);
  assert.equal((await post({ akcija: 'ja' }, 'a'.repeat(64))).status, 401);
  assert.equal((await post({ akcija: 'ja' }, token)).tijelo.profil.email, 'ana@primjer.me');
});

test('pretplata na rijeke i obavještenje kad se nivo promijeni', async () => {
  const p = await post({ akcija: 'pretplate', pretplate: ['ZET', 'MOR', 'NEPOSTOJI', 'ZET'] }, token);
  assert.deepEqual(p.tijelo.profil.pretplate, ['ZET', 'MOR']);
  assert.deepEqual(JSON.parse(redis.podaci.get('pretplatnici:ZET').v), ['ana@primjer.me']);

  // Zeta naglo raste (protok ×40), a Tara takođe, ali na nju korisnik nije pretplaćen
  const zeta = STANICE.find(s => s.sifra === 'ZET'), tara = STANICE.find(s => s.sifra === 'TAR');
  scenario.mnozilac[zeta.lat.toFixed(3)] = 40;
  scenario.mnozilac[tara.lat.toFixed(3)] = 40;
  ostari('ZET', 7 * 60); ostari('TAR', 7 * 60);
  const rz = await pozovi(osvjezi, { method: 'POST', query: { stanica: 'ZET' } });
  await pozovi(osvjezi, { method: 'POST', query: { stanica: 'TAR' } });
  assert.equal(rz.tijelo.stanje.procjena.nivo, 4);

  const ja = (await post({ akcija: 'ja' }, token)).tijelo.profil;
  assert.equal(ja.obavjestenja.length, 1, 'obavještenje samo za rijeku na koju je pretplaćen');
  assert.equal(ja.obavjestenja[0].sifra, 'ZET');
  assert.equal(ja.obavjestenja[0].na, 4);
  assert.match(ja.obavjestenja[0].poruka, /porastao/);
  assert.equal(ja.neprocitano, 1);
  assert.equal((await post({ akcija: 'procitano' }, token)).tijelo.profil.neprocitano, 0);

  const ist = (await pozovi(stanje)).tijelo.istorija;
  assert.equal(ist[0].sifra, 'TAR'); assert.equal(ist[1].sifra, 'ZET');

  // odjava sa rijeke uklanja korisnika sa spiska pretplatnika
  await post({ akcija: 'pretplate', pretplate: ['MOR'] }, token);
  assert.deepEqual(JSON.parse(redis.podaci.get('pretplatnici:ZET').v), []);
  scenario.mnozilac = {};
});

test('ako izvor podataka ne radi, ostaju posljednji sačuvani podaci', async () => {
  const prije = (await pozovi(stanje)).tijelo.stanice.find(s => s.sifra === 'BOJ').stanje.azurirano;
  ostari('BOJ', 7 * 60);
  scenario.greska = 'Minutely API request limit exceeded. Please try again in one minute.';
  const r = await pozovi(osvjezi, { method: 'POST', query: { stanica: 'BOJ' } });
  scenario.greska = null;
  assert.equal(r.tijelo.osvjezeno, false);
  assert.match(r.tijelo.greska, /limit exceeded/);
  assert.ok(r.tijelo.stanje && r.tijelo.stanje.serija.length === 61);
  assert.ok(Date.parse(r.tijelo.stanje.azurirano) < Date.parse(prije));
  assert.equal(redis.podaci.has('brava:BOJ'), false, 'brava je otpuštena i poslije greške');
  const neuspjeli = (await pozovi(stanje)).tijelo.dnevnik.filter(z => !z.uspjeh);
  assert.ok(neuspjeli.length >= 1, 'neuspjeli poziv je u dnevniku');
});

test('dnevni cron osvježava sve zastarjele rijeke', async () => {
  for (const st of STANICE) ostari(st.sifra, 7 * 60);
  const r = await pozovi(cron);
  assert.equal(r.status, 200);
  assert.equal(r.tijelo.rezultati.length, 7);
  assert.ok(r.tijelo.rezultati.every(x => x.osvjezeno && x.greska === null));
  process.env.CRON_SECRET = 'tajna';
  assert.equal((await pozovi(cron)).status, 401);
  assert.equal((await pozovi(cron, { headers: { authorization: 'Bearer tajna' } })).status, 200);
  delete process.env.CRON_SECRET;
});

test('istorijski period (poplave 2010) se preuzima jednom i zatim čita iz baze', async () => {
  const prije = scenario.pozivi.flood;
  const r = await pozovi(istorija, { query: { stanica: 'ZET' } });
  assert.equal(r.status, 200);
  assert.equal(r.tijelo.serija.length, 92);
  assert.equal(r.tijelo.serija[0].datum, '2010-11-01');
  await pozovi(istorija, { query: { stanica: 'ZET' } });
  assert.equal(scenario.pozivi.flood, prije + 1);
});

test('odjava i brisanje naloga', async () => {
  const drugi = (await post({ akcija: 'prijava', email: 'ana@primjer.me', lozinka: 'lozinka123' })).tijelo.token;
  assert.equal((await post({ akcija: 'odjava' }, token)).status, 200);
  assert.equal((await post({ akcija: 'ja' }, token)).status, 401);
  assert.equal((await post({ akcija: 'obrisi' }, drugi)).status, 200);
  assert.equal(redis.podaci.has('korisnik:ana@primjer.me'), false);
  assert.deepEqual(JSON.parse(redis.podaci.get('pretplatnici:MOR').v), []);
  assert.equal((await post({ akcija: 'prijava', email: 'ana@primjer.me', lozinka: 'lozinka123' })).status, 401);
});
