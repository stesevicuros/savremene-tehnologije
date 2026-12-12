// GET /api/stanje – posljednje sačuvano stanje svih rijeka, istorija promjena i dnevnik preuzimanja.

import { STANICE, INTERVAL_SATI } from './_lib/konfiguracija.js';
import { procitajSvaStanja, jeZastarjelo } from './_lib/monitoring.js';
import * as baza from './_lib/baza.js';
import { odgovori, bezbjedno } from './_lib/http.js';

export default bezbjedno(async (req, res) => {
  const stanja = await procitajSvaStanja();
  const [istorija, dnevnik] = await Promise.all([
    baza.procitajListu('istorija', 40),
    baza.procitajListu('dnevnik', 60),
  ]);
  odgovori(res, 200, {
    stanice: STANICE.map((s, i) => ({ sifra: s.sifra, stanje: stanja[i] })),
    zastarjele: STANICE.filter((s, i) => jeZastarjelo(stanja[i])).map(s => s.sifra),
    istorija,
    dnevnik,
    bazaPovezana: baza.bazaPodesena,
    intervalSati: INTERVAL_SATI,
    vrijeme: new Date().toISOString(),
  });
});
