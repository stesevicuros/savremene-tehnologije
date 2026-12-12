// OBRADA PODATAKA (metodologija). Čiste funkcije bez pristupa mreži i bazi,
// pa ih koriste i server i klijent, i lako se testiraju.

import { HORIZONT_UPOZORENJA, PRAG_KISE_MM } from './konfiguracija.js';

// Hidrološka godina počinje 1. oktobra: oktobar 1990 – septembar 1991 je hidrološka 1991.
export function hidroloskaGodina(datum) {
  const godina = Number(datum.slice(0, 4));
  const mjesec = Number(datum.slice(5, 7));
  return mjesec >= 10 ? godina + 1 : godina;
}

// Najveći dnevni protok u svakoj hidrološkoj godini.
export function godisnjiMaksimumi(serija) {
  const poGodini = new Map();
  for (const d of serija) {
    if (d.protok == null) continue;
    const g = hidroloskaGodina(d.datum);
    if (!poGodini.has(g) || d.protok > poGodini.get(g)) poGodini.set(g, d.protok);
  }
  return [...poGodini.values()];
}

// Gumbelova raspodjela (metoda momenata): protok sa povratnim periodom T godina.
//   Q_T = srednja − (√6/π) · σ · [0,5772 + ln(ln(T/(T−1)))]
export function gumbelPragovi(maksimumi) {
  const n = maksimumi.length;
  const srednja = maksimumi.reduce((a, b) => a + b, 0) / n;
  const varijansa = maksimumi.reduce((a, b) => a + (b - srednja) ** 2, 0) / (n - 1);
  const sigma = Math.sqrt(varijansa);
  const kvantil = T => srednja - (Math.sqrt(6) / Math.PI) * sigma * (0.5772 + Math.log(Math.log(T / (T - 1))));
  return { q2: kvantil(2), q5: kvantil(5), q20: kvantil(20), srednjiMaks: srednja, sigma, brojGodina: n };
}

// Percentil sa linearnom interpolacijom (p od 0 do 1).
export function percentil(vrijednosti, p) {
  const s = vrijednosti.filter(v => v != null).sort((a, b) => a - b);
  if (!s.length) return null;
  const poz = (s.length - 1) * p;
  const dolje = Math.floor(poz), gore = Math.ceil(poz);
  return s[dolje] + (s[gore] - s[dolje]) * (poz - dolje);
}

// Iz referentne serije (30 hidroloških godina) računa sve pragove jedne stanice.
export function izracunajPragove(referentnaSerija) {
  const dnevni = referentnaSerija.map(d => d.protok).filter(v => v != null);
  if (dnevni.length < 365 * 5) throw new Error('Premalo istorijskih podataka za računanje pragova');
  const g = gumbelPragovi(godisnjiMaksimumi(referentnaSerija));
  const p90 = Math.min(percentil(dnevni, 0.90), g.q2);
  const prosjek = dnevni.reduce((a, b) => a + b, 0) / dnevni.length;
  return { p90, q2: g.q2, q5: g.q5, q20: g.q20, prosjek, brojGodina: g.brojGodina, brojDana: dnevni.length };
}

// Nivo 0–4 za zadati protok.
export function nivoUpozorenja(protok, pragovi) {
  if (protok == null) return 0;
  if (protok >= pragovi.q20) return 4;
  if (protok >= pragovi.q5) return 3;
  if (protok >= pragovi.q2) return 2;
  if (protok >= pragovi.p90) return 1;
  return 0;
}

export function dodajDane(datum, n) {
  const d = new Date(datum + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function danasUTC() {
  return new Date().toISOString().slice(0, 10);
}

// Glavna procjena: današnji protok + prognoza 7 dana + padavine → nivo opasnosti.
export function procijeni(serija, pragovi, padavine, danas) {
  const doHorizonta = dodajDane(danas, HORIZONT_UPOZORENJA);
  const protekli = serija.filter(d => d.datum <= danas && d.protok != null);
  const danasnji = protekli.length ? protekli[protekli.length - 1] : null;
  const jucerasnji = protekli.length > 1 ? protekli[protekli.length - 2] : null;
  const prognoza = serija.filter(d => d.datum > danas && d.datum <= doHorizonta && d.protok != null);

  const nivoDanas = danasnji ? nivoUpozorenja(danasnji.protok, pragovi) : 0;
  let vrh = danasnji, prviPrelazak = null;
  for (const d of prognoza) {
    if (!vrh || d.protok > vrh.protok) vrh = d;
    if (!prviPrelazak && nivoUpozorenja(d.protok, pragovi) > nivoDanas) prviPrelazak = d;
  }
  const nivoPrognoza = vrh ? nivoUpozorenja(vrh.protok, pragovi) : 0;

  // najnepovoljniji scenario prognoze u horizontu (ako su dostupni podaci o maksimumu ansambla)
  const maksAnsambla = prognoza.reduce((m, d) => (d.max != null && d.max > m ? d.max : m), 0);
  const nivoNajgori = nivoUpozorenja(maksAnsambla, pragovi);

  // padavine: najveća dnevna suma danas i u naredna 2 dana
  const kisa = (padavine || []).filter(p => p.datum >= danas && p.datum <= dodajDane(danas, 2) && p.mm != null);
  const kisaMaks = kisa.reduce((m, p) => Math.max(m, p.mm), 0);
  const nivoKisa = kisaMaks >= PRAG_KISE_MM ? 1 : 0;

  const nivo = Math.max(nivoDanas, nivoPrognoza, nivoKisa);
  const trend = (danasnji && jucerasnji && jucerasnji.protok > 0)
    ? (danasnji.protok - jucerasnji.protok) / jucerasnji.protok * 100 : null;

  return {
    nivo, nivoDanas, nivoPrognoza, nivoNajgori, nivoKisa,
    danasnji: danasnji ? { datum: danasnji.datum, protok: danasnji.protok } : null,
    vrh: vrh ? { datum: vrh.datum, protok: vrh.protok } : null,
    prviPrelazak: prviPrelazak ? { datum: prviPrelazak.datum, protok: prviPrelazak.protok } : null,
    trend, kisaMaks,
  };
}
