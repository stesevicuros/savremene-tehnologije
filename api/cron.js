// GET /api/cron – Vercel ovo poziva sam jednom dnevno (vidi vercel.json) i osvježava sve rijeke,
// tako da se nivoi prate i upozorenja bilježe i kad niko nema otvoren sajt.

import { STANICE } from './_lib/konfiguracija.js';
import { osvjeziStanicu } from './_lib/monitoring.js';
import { odgovori, greska, bezbjedno } from './_lib/http.js';

export default bezbjedno(async (req, res) => {
  // ako je podešena tajna CRON_SECRET, Vercel je šalje u zaglavlju i tada primamo samo takve pozive
  const tajna = process.env.CRON_SECRET;
  if (tajna && req.headers.authorization !== 'Bearer ' + tajna) return greska(res, 401, 'Nije dozvoljeno.');
  const rezultati = [];
  for (const stanica of STANICE) {
    const r = await osvjeziStanicu(stanica, {});
    rezultati.push({
      sifra: stanica.sifra, osvjezeno: r.osvjezeno, greska: r.greska || null,
      nivo: r.stanje && r.stanje.procjena ? r.stanje.procjena.nivo : null,
    });
  }
  odgovori(res, 200, { vrijeme: new Date().toISOString(), rezultati });
});
