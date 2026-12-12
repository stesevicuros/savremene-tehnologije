// MONITORING: preuzmi → obradi → sačuvaj → zabilježi promjenu nivoa → obavijesti pretplatnike.

import {
  STANICE, REFERENTNI_OD, REFERENTNI_DO, DANA_UNAZAD, DANA_UNAPRIJED,
  INTERVAL_SATI, MIN_RAZMAK_MINUTA, NIVOI, imeStanice,
} from './konfiguracija.js';
import { preuzmiProtok, preuzmiPadavine } from './openMeteo.js';
import { izracunajPragove, procijeni, danasUTC, dodajDane } from './obrada.js';
import * as baza from './baza.js';

export function starostMinuta(stanje) {
  if (!stanje || !stanje.azurirano) return Infinity;
  return (Date.now() - Date.parse(stanje.azurirano)) / 60000;
}

// Podaci su zastarjeli ako ih nema ili su stariji od INTERVAL_SATI.
export function jeZastarjelo(stanje) {
  return !stanje || !stanje.procjena || starostMinuta(stanje) > INTERVAL_SATI * 60;
}

// Ako se nivo promijenio, upiši to u istoriju i pošalji obavještenje pretplatnicima te rijeke.
async function zabiljeziPromjenu(stanica, staro, novo) {
  const prosli = staro && staro.procjena ? staro.procjena.nivo : null;
  const sadasnji = novo.procjena.nivo;
  if (prosli === sadasnji) return;
  const zapis = {
    vrijeme: novo.azurirano, sifra: stanica.sifra, stanica: imeStanice(stanica),
    sa: prosli, na: sadasnji,
    protok: novo.procjena.danasnji ? novo.procjena.danasnji.protok : null,
  };
  await baza.dodajNaListu('istorija', [zapis], 100);
  if (prosli === null) return;                      // prvo mjerenje: nema koga obavijestiti
  const pretplatnici = (await baza.citaj('pretplatnici:' + stanica.sifra)) || [];
  const poruka = imeStanice(stanica) + ': nivo opasnosti je ' + (sadasnji > prosli ? 'porastao' : 'pao')
    + ' sa „' + NIVOI[prosli].naziv + '“ na „' + NIVOI[sadasnji].naziv + '“.';
  for (const email of pretplatnici) {
    await baza.dodajNaListu('obavjestenja:' + email, [{ ...zapis, poruka }], 50);
  }
}

// Osvježava jednu stanicu. Ne radi ništa ako su podaci svježi, osim kad je `prisilno`
// (ručno osvježavanje), a i tada najviše jednom u MIN_RAZMAK_MINUTA.
export async function osvjeziStanicu(stanica, opcije = {}) {
  const kljuc = 'stanje:' + stanica.sifra;
  const staro = await baza.citaj(kljuc);
  const starost = starostMinuta(staro);
  const treba = jeZastarjelo(staro) || (opcije.prisilno && starost >= MIN_RAZMAK_MINUTA);
  if (!treba) return { stanje: staro, osvjezeno: false };

  // brava sprečava da dva zahtjeva istovremeno preuzimaju istu rijeku
  if (!(await baza.zakljucaj('brava:' + stanica.sifra, 90))) {
    return { stanje: staro, osvjezeno: false, zauzeto: true };
  }
  const dnevnik = [];
  try {
    // 1) pragovi: iz baze, ili se jednom izračunaju iz 30 hidroloških godina istorije
    let sacuvano = await baza.citaj('pragovi:' + stanica.sifra);
    if (!sacuvano || !sacuvano.pragovi) {
      const istorija = await preuzmiProtok(stanica, REFERENTNI_OD, REFERENTNI_DO, false, dnevnik);
      sacuvano = { pragovi: izracunajPragove(istorija.serija), izracunato: new Date().toISOString() };
      await baza.pisi('pragovi:' + stanica.sifra, sacuvano);
    }
    // 2) tekući prozor: 30 dana unazad + 30 dana prognoze, sa rasponom ansambla
    const danas = danasUTC();
    const tekuci = await preuzmiProtok(stanica, dodajDane(danas, -DANA_UNAZAD), dodajDane(danas, DANA_UNAPRIJED), true, dnevnik);
    // 3) padavine (ako ovaj izvor zakaže, nastavljamo samo sa protokom)
    let padavine = (staro && staro.padavine) || [];
    try { padavine = await preuzmiPadavine(stanica, dnevnik); } catch { /* ostaju stare padavine */ }
    // 4) procjena nivoa opasnosti
    const procjena = procijeni(tekuci.serija, sacuvano.pragovi, padavine, danas);
    const novo = {
      sifra: stanica.sifra, pragovi: sacuvano.pragovi, celija: tekuci.celija,
      serija: tekuci.serija, padavine, procjena,
      azurirano: new Date().toISOString(), izvor: 'server',
    };
    // 5) čuvanje i istorija promjena
    await baza.pisi(kljuc, novo);
    await zabiljeziPromjenu(stanica, staro, novo);
    return { stanje: novo, osvjezeno: true };
  } catch (e) {
    // zadržavamo posljednje uspješno sačuvane podatke
    return { stanje: staro, osvjezeno: false, greska: String(e.message || e) };
  } finally {
    await baza.dodajNaListu('dnevnik', dnevnik, 80).catch(() => {});
    await baza.brisi('brava:' + stanica.sifra).catch(() => {});
  }
}

export async function procitajSvaStanja() {
  return baza.citajVise(STANICE.map(s => 'stanje:' + s.sifra));
}
