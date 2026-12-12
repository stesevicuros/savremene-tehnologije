// Veza sa serverom (funkcije u /api) i rezervni način rada bez servera.

import {
  REFERENTNI_OD, REFERENTNI_DO, DANA_UNAZAD, DANA_UNAPRIJED,
} from '../../api/_lib/konfiguracija.js';
import { preuzmiProtok, preuzmiPadavine } from '../../api/_lib/openMeteo.js';
import { izracunajPragove, procijeni, danasUTC, dodajDane } from '../../api/_lib/obrada.js';

// ---------- čuvanje u pregledaču (token prijave i pragovi u rezervnom načinu rada) ----------
function procitaj(kljuc) {
  try { return JSON.parse(localStorage.getItem('rijeke-' + kljuc)); } catch { return null; }
}
function upisi(kljuc, vrijednost) {
  try {
    if (vrijednost == null) localStorage.removeItem('rijeke-' + kljuc);
    else localStorage.setItem('rijeke-' + kljuc, JSON.stringify(vrijednost));
  } catch { /* radi i bez čuvanja */ }
}
export const token = () => procitaj('token');
export const sacuvajToken = t => upisi('token', t);

// ---------- pozivi servera ----------
async function zahtjev(putanja, opcije = {}) {
  const zaglavlja = {};
  if (opcije.tijelo) zaglavlja['Content-Type'] = 'application/json';
  if (opcije.saTokenom && token()) zaglavlja.Authorization = 'Bearer ' + token();
  const odgovor = await fetch(putanja, {
    method: opcije.metoda || 'GET',
    headers: zaglavlja,
    body: opcije.tijelo ? JSON.stringify(opcije.tijelo) : undefined,
  });
  const json = await odgovor.json().catch(() => null);
  if (!odgovor.ok || !json) {
    const greska = new Error((json && json.greska) || ('Server nije dostupan (HTTP ' + odgovor.status + ')'));
    greska.status = odgovor.status;
    throw greska;
  }
  return json;
}

export const ucitajStanje = () => zahtjev('/api/stanje');
export const osvjeziNaServeru = (sifra, prisilno) =>
  zahtjev('/api/osvjezi?stanica=' + sifra + (prisilno ? '&prisilno=1' : ''), { metoda: 'POST' });
export const nalog = (akcija, podaci = {}) =>
  zahtjev('/api/nalog', { metoda: 'POST', tijelo: { akcija, ...podaci }, saTokenom: true });

// ---------- rezervni način: pregledač sam preuzima podatke sa Open-Meteo ----------
// Koristi se kad server nije dostupan ili kad za neku rijeku još nema podataka.
// Koristi iste funkcije za preuzimanje i obradu kao server.
export async function ucitajUPregledacu(stanica, dnevnik) {
  let pragovi = (procitaj('pragovi-' + stanica.sifra) || {}).pragovi;
  if (!pragovi) {
    const istorija = await preuzmiProtok(stanica, REFERENTNI_OD, REFERENTNI_DO, false, dnevnik);
    pragovi = izracunajPragove(istorija.serija);
    upisi('pragovi-' + stanica.sifra, { pragovi, izracunato: new Date().toISOString() });
  }
  const danas = danasUTC();
  const tekuci = await preuzmiProtok(stanica, dodajDane(danas, -DANA_UNAZAD), dodajDane(danas, DANA_UNAPRIJED), true, dnevnik);
  let padavine = [];
  try { padavine = await preuzmiPadavine(stanica, dnevnik); } catch { /* samo protok */ }
  return {
    sifra: stanica.sifra, pragovi, celija: tekuci.celija, serija: tekuci.serija, padavine,
    procjena: procijeni(tekuci.serija, pragovi, padavine, danas),
    azurirano: new Date().toISOString(), izvor: 'pregledač',
  };
}

// Protok u periodu poplava 2010/11: prvo sa servera, a ako ne uspije, direktno iz pregledača.
export async function ucitajPoplave2010(stanica) {
  try {
    return (await zahtjev('/api/istorija?stanica=' + stanica.sifra)).serija;
  } catch {
    return (await preuzmiProtok(stanica, '2010-11-01', '2011-01-31', false)).serija;
  }
}
