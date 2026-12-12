// GET /api/istorija?stanica=MOR – protok u periodu velikih poplava (nov. 2010 – jan. 2011),
// za provjeru da li bi sistem tada digao uzbunu. Istorijski podaci se ne mijenjaju, pa se čuvaju trajno.

import { nadjiStanicu } from './_lib/konfiguracija.js';
import { preuzmiProtok } from './_lib/openMeteo.js';
import * as baza from './_lib/baza.js';
import { odgovori, greska, bezbjedno } from './_lib/http.js';

const OD = '2010-11-01', DO = '2011-01-31';

export default bezbjedno(async (req, res) => {
  const stanica = nadjiStanicu(String(req.query.stanica || ''));
  if (!stanica) return greska(res, 400, 'Nepoznata stanica.');
  const kljuc = 'poplave2010:' + stanica.sifra;
  let serija = await baza.citaj(kljuc);
  if (!serija) {
    const dnevnik = [];
    try {
      serija = (await preuzmiProtok(stanica, OD, DO, false, dnevnik)).serija;
      await baza.pisi(kljuc, serija);
    } catch (e) {
      return greska(res, 502, String(e.message || e));
    } finally {
      await baza.dodajNaListu('dnevnik', dnevnik, 80).catch(() => {});
    }
  }
  odgovori(res, 200, { sifra: stanica.sifra, od: OD, do: DO, serija });
});
