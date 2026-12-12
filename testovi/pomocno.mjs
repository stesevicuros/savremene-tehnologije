// Pomoć za testove: lažni Open-Meteo i lažni Upstash Redis (da testovi ne zavise od interneta),
// i funkcija koja poziva Vercel funkciju kao što bi je pozvao Vercel.

import http from 'node:http';

export const dodajDane = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const danas = () => new Date().toISOString().slice(0, 10);

function slucajno(sjeme) { const x = Math.sin(sjeme * 12.9898) * 43758.5453; return x - Math.floor(x); }

// Stanje lažnog Open-Meteo servera, koje test može da mijenja.
export const scenario = { mnozilac: {}, greska: null, pozivi: { flood: 0, weather: 0 }, kisa: {} };

// Izmišljen, ali uvijek isti protok za zadatu širinu i datum (sezona + povremeni talasi).
export function protok(lat, datum) {
  const t = Date.parse(datum + 'T00:00:00Z') / 86400000;
  const osnova = 20 + (lat - 41) * 60;
  const sezona = 1 + 0.6 * Math.cos(((t % 365.25) / 365.25) * 2 * Math.PI);
  const talas = slucajno(Math.floor(t / 9) + lat * 100) > 0.93 ? 3 + 4 * slucajno(t * 0.37 + lat) : 0;
  let v = osnova * (sezona + talas) * (0.9 + 0.2 * slucajno(t + lat));
  if (datum >= danas()) v *= (scenario.mnozilac[lat.toFixed(3)] || 1);
  return Math.round(v * 100) / 100;
}

function pokreni(obrada) {
  return new Promise(gotovo => {
    const server = http.createServer(obrada);
    server.listen(0, '127.0.0.1', () => gotovo({ server, adresa: 'http://127.0.0.1:' + server.address().port }));
  });
}

export function lazniOpenMeteo() {
  return pokreni((req, res) => {
    const u = new URL(req.url, 'http://x');
    const json = (kod, o) => { res.writeHead(kod, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(o)); };
    if (scenario.greska) return json(429, { error: true, reason: scenario.greska });
    const lat = Number(u.searchParams.get('latitude'));
    if (u.pathname.endsWith('/flood')) {
      scenario.pozivi.flood++;
      const od = u.searchParams.get('start_date'), d0 = u.searchParams.get('end_date');
      const varijable = u.searchParams.get('daily').split(',');
      const time = []; for (let d = od; d <= d0; d = dodajDane(d, 1)) time.push(d);
      const daily = { time };
      for (const v of varijable) {
        daily[v] = time.map(d => {
          const q = protok(lat, d);
          if (v === 'river_discharge') return q;
          if (d <= danas()) return null;
          return { river_discharge_median: q * 0.98, river_discharge_min: q * 0.6, river_discharge_max: q * 1.6, river_discharge_p25: q * 0.85, river_discharge_p75: q * 1.2 }[v];
        });
      }
      return json(200, { latitude: Math.round(lat * 20) / 20 + 0.025, longitude: 19.275, daily_units: { river_discharge: 'm³/s' }, daily });
    }
    if (u.pathname.endsWith('/forecast')) {
      scenario.pozivi.weather++;
      const time = []; for (let i = -7; i < 7; i++) time.push(dodajDane(danas(), i));
      const dodatak = scenario.kisa[lat.toFixed(3)] || 0;
      return json(200, { latitude: lat, longitude: 19.3, daily: { time, precipitation_sum: time.map((d, i) => Math.round(slucajno(i + lat) * 120) / 10 + (i === 8 ? dodatak : 0)) } });
    }
    json(404, { error: true, reason: 'nepoznata putanja' });
  });
}

// Lažni Upstash Redis: iste komande i isti oblik odgovora kao pravi REST API.
export function lazniRedis(token = 'tajni-token') {
  const podaci = new Map();   // kljuc → { v, istice }
  const ziv = k => { const z = podaci.get(k); if (!z) return null; if (z.istice && z.istice < Date.now()) { podaci.delete(k); return null; } return z; };
  function izvrsi(k) {
    const [ime, ...a] = k; const op = String(ime).toUpperCase();
    if (op === 'GET') { const z = ziv(a[0]); return z ? z.v : null; }
    if (op === 'MGET') return a.map(x => { const z = ziv(x); return z ? z.v : null; });
    if (op === 'SET') {
      const opcije = a.slice(2).map(x => String(x).toUpperCase());
      if (opcije.includes('NX') && ziv(a[0])) return null;
      const i = opcije.indexOf('EX');
      podaci.set(a[0], { v: String(a[1]), istice: i >= 0 ? Date.now() + Number(a[2 + i + 1]) * 1000 : 0 });
      return 'OK';
    }
    if (op === 'DEL') { let n = 0; for (const x of a) if (podaci.delete(x)) n++; return n; }
    if (op === 'LPUSH') { const z = ziv(a[0]) || { v: [], istice: 0 }; for (const x of a.slice(1)) z.v.unshift(String(x)); podaci.set(a[0], z); return z.v.length; }
    if (op === 'LTRIM') { const z = ziv(a[0]); if (z) z.v = z.v.slice(Number(a[1]), Number(a[2]) + 1); return 'OK'; }
    if (op === 'LRANGE') { const z = ziv(a[0]); return z ? z.v.slice(Number(a[1]), Number(a[2]) + 1) : []; }
    if (op === 'INCR') { const z = ziv(a[0]); const n = Number(z ? z.v : 0) + 1; podaci.set(a[0], { v: String(n), istice: z ? z.istice : 0 }); return n; }
    if (op === 'EXPIRE') { const z = ziv(a[0]); if (!z) return 0; z.istice = Date.now() + Number(a[1]) * 1000; return 1; }
    throw new Error('ERR unknown command ' + op);
  }
  return pokreni(async (req, res) => {
    const dijelovi = []; for await (const d of req) dijelovi.push(d);
    const json = (kod, o) => { res.writeHead(kod, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.headers.authorization !== 'Bearer ' + token) return json(401, { error: 'WRONGPASS' });
    const tijelo = JSON.parse(Buffer.concat(dijelovi).toString('utf8'));
    try {
      if (req.url.replace(/\/+$/, '').endsWith('/pipeline')) {
        return json(200, tijelo.map(k => { try { return { result: izvrsi(k) }; } catch (e) { return { error: e.message }; } }));
      }
      json(200, { result: izvrsi(tijelo) });
    } catch (e) { json(400, { error: e.message }); }
  }).then(r => ({ ...r, podaci, token }));
}

// Poziva Vercel funkciju i vraća { status, tijelo }.
export async function pozovi(funkcija, { method = 'GET', query = {}, body, headers = {} } = {}) {
  let status = 200, tijelo = null;
  const zaglavlja = {};
  const req = { method, query, body, headers };
  const res = {
    setHeader: (k, v) => { zaglavlja[k] = v; },
    status(kod) { status = kod; return res; },
    json(o) { tijelo = o; return res; },
  };
  await funkcija(req, res);
  return { status, tijelo, zaglavlja };
}
