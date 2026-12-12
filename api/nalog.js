// POST /api/nalog  { akcija: ... } – registracija, prijava, odjava, pretplate i obavještenja.

import { STANICE } from './_lib/konfiguracija.js';
import * as baza from './_lib/baza.js';
import {
  urediEmail, ispravanEmail, hesirajLozinku, provjeriLozinku,
  napraviSesiju, prijavljeniKorisnik,
} from './_lib/nalozi.js';
import { odgovori, greska, tijeloZahtjeva, bezbjedno } from './_lib/http.js';

const SVE_SIFRE = STANICE.map(s => s.sifra);

async function profil(korisnik) {
  const obavjestenja = await baza.procitajListu('obavjestenja:' + korisnik.email, 30);
  const procitanoDo = korisnik.procitanoDo || '';
  return {
    email: korisnik.email,
    pretplate: korisnik.pretplate || [],
    obavjestenja,
    neprocitano: obavjestenja.filter(o => o.vrijeme > procitanoDo).length,
  };
}

// Usklađuje spiskove pretplatnika po rijekama sa novim izborom korisnika.
async function postaviPretplate(korisnik, nove) {
  const stare = korisnik.pretplate || [];
  for (const sifra of SVE_SIFRE) {
    const bio = stare.includes(sifra), jeste = nove.includes(sifra);
    if (bio === jeste) continue;
    const kljuc = 'pretplatnici:' + sifra;
    const spisak = (await baza.citaj(kljuc)) || [];
    const novi = jeste ? [...new Set([...spisak, korisnik.email])] : spisak.filter(e => e !== korisnik.email);
    await baza.pisi(kljuc, novi);
  }
  korisnik.pretplate = nove;
  await baza.pisi('korisnik:' + korisnik.email, korisnik);
}

export default bezbjedno(async (req, res) => {
  if (req.method !== 'POST') return greska(res, 405, 'Koristi POST.');
  if (!baza.bazaPodesena) return greska(res, 503, 'Baza podataka još nije povezana, pa nalozi trenutno ne rade.');
  const t = tijeloZahtjeva(req);
  const akcija = String(t.akcija || '');

  if (akcija === 'registracija' || akcija === 'prijava') {
    const email = urediEmail(t.email);
    const lozinka = String(t.lozinka || '');
    if (!ispravanEmail(email)) return greska(res, 400, 'Unesi ispravnu e-mail adresu.');
    if (lozinka.length < 8 || lozinka.length > 100) return greska(res, 400, 'Lozinka mora imati najmanje 8 znakova.');
    const kljuc = 'korisnik:' + email;

    if (akcija === 'registracija') {
      // najviše 5 novih naloga na sat sa iste IP adrese
      const ip = String(req.headers['x-forwarded-for'] || 'nepoznato').split(',')[0].trim();
      if ((await baza.uvecaj('registracije:' + ip, 3600)) > 5) {
        return greska(res, 429, 'Previše novih naloga sa ove adrese. Pokušaj ponovo za sat vremena.');
      }
      if (await baza.citaj(kljuc)) return greska(res, 409, 'Nalog sa ovom adresom već postoji. Prijavi se.');
      const { so, hes } = hesirajLozinku(lozinka);
      const korisnik = { email, so, hes, pretplate: [], kreiran: new Date().toISOString(), procitanoDo: new Date().toISOString() };
      await baza.pisi(kljuc, korisnik);
      return odgovori(res, 200, { token: await napraviSesiju(email), profil: await profil(korisnik) });
    }

    // prijava: najviše 10 pokušaja u 15 minuta po adresi
    if ((await baza.uvecaj('pokusaji:' + email, 900)) > 10) {
      return greska(res, 429, 'Previše pokušaja prijave. Pokušaj ponovo za 15 minuta.');
    }
    const korisnik = await baza.citaj(kljuc);
    if (!korisnik || !provjeriLozinku(lozinka, korisnik.so, korisnik.hes)) {
      return greska(res, 401, 'Pogrešna e-mail adresa ili lozinka.');
    }
    return odgovori(res, 200, { token: await napraviSesiju(email), profil: await profil(korisnik) });
  }

  // sve ostale akcije traže prijavu
  const prijava = await prijavljeniKorisnik(req);
  if (!prijava) return greska(res, 401, 'Nijesi prijavljen.');
  const { token, korisnik } = prijava;

  if (akcija === 'ja') {
    return odgovori(res, 200, { profil: await profil(korisnik) });
  }
  if (akcija === 'pretplate') {
    const nove = Array.isArray(t.pretplate) ? [...new Set(t.pretplate.map(String))].filter(s => SVE_SIFRE.includes(s)) : [];
    await postaviPretplate(korisnik, nove);
    return odgovori(res, 200, { profil: await profil(korisnik) });
  }
  if (akcija === 'procitano') {
    korisnik.procitanoDo = new Date().toISOString();
    await baza.pisi('korisnik:' + korisnik.email, korisnik);
    return odgovori(res, 200, { profil: await profil(korisnik) });
  }
  if (akcija === 'odjava') {
    await baza.brisi('sesija:' + token);
    return odgovori(res, 200, { ok: true });
  }
  if (akcija === 'obrisi') {
    await postaviPretplate(korisnik, []);
    await baza.brisi('korisnik:' + korisnik.email, 'obavjestenja:' + korisnik.email, 'sesija:' + token);
    return odgovori(res, 200, { ok: true });
  }
  return greska(res, 400, 'Nepoznata akcija.');
});
