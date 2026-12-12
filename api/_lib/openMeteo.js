// PRIBAVLJANJE PODATAKA: funkcije koje pozivaju javne Open-Meteo API-je.
// Rade i na serveru (Node.js) i u pregledaču, jer koriste standardni fetch.

import { FLOOD_API, WEATHER_API } from './konfiguracija.js';

const pauza = ms => new Promise(gotovo => setTimeout(gotovo, ms));

// Šalje jedan HTTP GET zahtjev i vraća JSON. Ako API javi da ima previše istovremenih
// zahtjeva, sačeka i pokuša ponovo (najviše 3 puta). Svaki pokušaj se upisuje u dnevnik.
export async function getJson(url, izvor, sifra, dnevnik) {
  for (let pokusaj = 1; ; pokusaj++) {
    const zapis = { vrijeme: new Date().toISOString(), izvor, stanica: sifra, url, uspjeh: false, redova: 0, ms: 0, greska: '' };
    const t0 = Date.now();
    try {
      const odgovor = await fetch(url, { signal: AbortSignal.timeout(25000) });
      const json = await odgovor.json().catch(() => null);
      if (!odgovor.ok || !json || json.error) {
        throw new Error((json && json.reason) || ('HTTP ' + odgovor.status));
      }
      zapis.uspjeh = true;
      zapis.redova = (json.daily && json.daily.time) ? json.daily.time.length : 0;
      zapis.ms = Date.now() - t0;
      if (dnevnik) dnevnik.push(zapis);
      return json;
    } catch (e) {
      zapis.greska = String(e.message || e).slice(0, 200);
      zapis.ms = Date.now() - t0;
      if (dnevnik) dnevnik.push(zapis);
      if (pokusaj >= 3 || !/concurrent/i.test(zapis.greska)) throw new Error(izvor + ': ' + zapis.greska);
      await pauza(2000 * pokusaj);
    }
  }
}

// Izvor 1 – Open-Meteo Flood API: dnevni protok rijeke (m³/s) za zadati opseg datuma.
// Vraća i koordinate ćelije modela koja je stvarno korišćena.
export async function preuzmiProtok(stanica, odDatuma, doDatuma, saAnsamblom, dnevnik) {
  const varijable = saAnsamblom
    ? 'river_discharge,river_discharge_median,river_discharge_min,river_discharge_max,river_discharge_p25,river_discharge_p75'
    : 'river_discharge';
  const url = FLOOD_API
    + '?latitude=' + stanica.lat + '&longitude=' + stanica.lng
    + '&daily=' + varijable
    + '&start_date=' + odDatuma + '&end_date=' + doDatuma;
  const json = await getJson(url, 'Flood API', stanica.sifra, dnevnik);
  const d = json.daily;
  if (!d || !Array.isArray(d.time)) throw new Error('Flood API: neočekivan oblik odgovora');
  const uzmi = (ime, i) => (d[ime] && d[ime][i] != null) ? d[ime][i] : null;
  const serija = d.time.map((datum, i) => {
    const red = {
      datum,
      // za buduće dane, ako nema osnovne vrijednosti, uzimamo medijanu ansambla
      protok: uzmi('river_discharge', i) != null ? uzmi('river_discharge', i) : uzmi('river_discharge_median', i),
    };
    if (saAnsamblom) {
      red.min = uzmi('river_discharge_min', i);
      red.max = uzmi('river_discharge_max', i);
      red.p25 = uzmi('river_discharge_p25', i);
      red.p75 = uzmi('river_discharge_p75', i);
    }
    return red;
  });
  return { celija: { lat: json.latitude, lng: json.longitude }, serija };
}

// Izvor 2 – Open-Meteo Weather Forecast API: dnevna suma padavina (mm), 7 dana unazad i 7 unaprijed.
export async function preuzmiPadavine(stanica, dnevnik) {
  const url = WEATHER_API
    + '?latitude=' + stanica.lat + '&longitude=' + stanica.lng
    + '&daily=precipitation_sum&past_days=7&forecast_days=7&timezone=GMT';
  const json = await getJson(url, 'Weather API', stanica.sifra, dnevnik);
  const d = json.daily;
  if (!d || !Array.isArray(d.time)) throw new Error('Weather API: neočekivan oblik odgovora');
  return d.time.map((datum, i) => ({ datum, mm: d.precipitation_sum ? d.precipitation_sum[i] : null }));
}
