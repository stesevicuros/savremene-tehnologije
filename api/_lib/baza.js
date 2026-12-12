// BAZA PODATAKA: Upstash Redis preko REST API-ja (običan fetch, bez dodatnih biblioteka).
// Vercel sam upisuje adresu i ključ u promjenljive okruženja kad se baza poveže sa projektom.
// Ako baza nije povezana, koristi se memorija jedne instance funkcije (nije trajna),
// tako da prikaz podataka radi i bez baze, a nalozi ne rade.

const okruzenje = process.env;
const ADRESA = (okruzenje.KV_REST_API_URL || okruzenje.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
const KLJUC = okruzenje.KV_REST_API_TOKEN || okruzenje.UPSTASH_REDIS_REST_TOKEN || '';

export const bazaPodesena = Boolean(ADRESA && KLJUC);

async function posalji(putanja, tijelo) {
  const odgovor = await fetch(ADRESA + putanja, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + KLJUC, 'Content-Type': 'application/json' },
    body: JSON.stringify(tijelo),
    signal: AbortSignal.timeout(10000),
  });
  const json = await odgovor.json().catch(() => null);
  if (!odgovor.ok || !json) throw new Error('Baza: HTTP ' + odgovor.status);
  return json;
}

// Jedna Redis komanda, npr. redis('GET', 'kljuc').
async function redis(...komanda) {
  const json = await posalji('', komanda);
  if (json.error) throw new Error('Baza: ' + json.error);
  return json.result;
}

// Više komandi u jednom zahtjevu.
async function redisVise(komande) {
  if (!komande.length) return [];
  const json = await posalji('/pipeline', komande);
  return json.map(r => {
    if (r.error) throw new Error('Baza: ' + r.error);
    return r.result;
  });
}

// ---------- rezerva u memoriji (kad baza nije povezana) ----------
const memorija = new Map();   // kljuc → { v, istice }
function memCitaj(kljuc) {
  const z = memorija.get(kljuc);
  if (!z) return null;
  if (z.istice && z.istice < Date.now()) { memorija.delete(kljuc); return null; }
  return z.v;
}
function memPisi(kljuc, v, ttl) {
  memorija.set(kljuc, { v, istice: ttl ? Date.now() + ttl * 1000 : 0 });
}

const izTeksta = t => { if (t == null) return null; try { return JSON.parse(t); } catch { return null; } };

// ---------- javne funkcije ----------
export async function citaj(kljuc) {
  if (!bazaPodesena) return izTeksta(memCitaj(kljuc));
  return izTeksta(await redis('GET', kljuc));
}

export async function citajVise(kljucevi) {
  if (!kljucevi.length) return [];
  if (!bazaPodesena) return kljucevi.map(k => izTeksta(memCitaj(k)));
  return (await redis('MGET', ...kljucevi)).map(izTeksta);
}

export async function pisi(kljuc, vrijednost, ttlSekundi) {
  const tekst = JSON.stringify(vrijednost);
  if (!bazaPodesena) { memPisi(kljuc, tekst, ttlSekundi); return; }
  if (ttlSekundi) await redis('SET', kljuc, tekst, 'EX', String(ttlSekundi));
  else await redis('SET', kljuc, tekst);
}

export async function brisi(...kljucevi) {
  if (!kljucevi.length) return;
  if (!bazaPodesena) { kljucevi.forEach(k => memorija.delete(k)); return; }
  await redis('DEL', ...kljucevi);
}

// Dodaje stavke na početak liste i čuva samo najnovijih `maks`.
export async function dodajNaListu(kljuc, stavke, maks) {
  if (!stavke.length) return;
  const tekstovi = stavke.map(s => JSON.stringify(s));
  if (!bazaPodesena) {
    const stara = izTeksta(memCitaj(kljuc)) || [];
    memPisi(kljuc, JSON.stringify([...tekstovi.slice().reverse(), ...stara].slice(0, maks)));
    return;
  }
  await redisVise([['LPUSH', kljuc, ...tekstovi], ['LTRIM', kljuc, '0', String(maks - 1)]]);
}

export async function procitajListu(kljuc, koliko) {
  if (!bazaPodesena) return (izTeksta(memCitaj(kljuc)) || []).slice(0, koliko).map(izTeksta).filter(Boolean);
  return (await redis('LRANGE', kljuc, '0', String(koliko - 1))).map(izTeksta).filter(Boolean);
}

// Brava: vraća true samo prvom koji je zatraži; sama se otpušta poslije `ttlSekundi`.
export async function zakljucaj(kljuc, ttlSekundi) {
  if (!bazaPodesena) {
    if (memCitaj(kljuc)) return false;
    memPisi(kljuc, '1', ttlSekundi);
    return true;
  }
  return (await redis('SET', kljuc, '1', 'NX', 'EX', String(ttlSekundi))) === 'OK';
}

// Brojač sa rokom trajanja (za ograničavanje broja pokušaja prijave).
export async function uvecaj(kljuc, ttlSekundi) {
  if (!bazaPodesena) {
    const n = Number(memCitaj(kljuc) || 0) + 1;
    memPisi(kljuc, String(n), ttlSekundi);
    return n;
  }
  const [n] = await redisVise([['INCR', kljuc], ['EXPIRE', kljuc, String(ttlSekundi)]]);
  return Number(n);
}
