// Sitne pomoćne funkcije za HTTP odgovore Vercel funkcija.

export function odgovori(res, status, tijelo) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(tijelo);
}

export function greska(res, status, poruka) {
  odgovori(res, status, { greska: poruka });
}

// Tijelo zahtjeva kao objekat (Vercel ga sam parsira kad je JSON; ovo pokriva i ostale slučajeve).
export function tijeloZahtjeva(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body) {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return {};
}

// Hvata neočekivane greške da funkcija uvijek vrati čitljiv JSON odgovor.
export function bezbjedno(obrada) {
  return async (req, res) => {
    try {
      await obrada(req, res);
    } catch (e) {
      console.error(e);
      greska(res, 500, 'Greška na serveru: ' + String(e.message || e).slice(0, 200));
    }
  };
}
