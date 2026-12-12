// POST /api/osvjezi?stanica=MOR[&prisilno=1] – server preuzima nove podatke za jednu rijeku.

import { nadjiStanicu } from './_lib/konfiguracija.js';
import { osvjeziStanicu } from './_lib/monitoring.js';
import { odgovori, greska, bezbjedno } from './_lib/http.js';

export default bezbjedno(async (req, res) => {
  const stanica = nadjiStanicu(String(req.query.stanica || ''));
  if (!stanica) return greska(res, 400, 'Nepoznata stanica.');
  const rezultat = await osvjeziStanicu(stanica, { prisilno: req.query.prisilno === '1' });
  odgovori(res, 200, rezultat);
});
