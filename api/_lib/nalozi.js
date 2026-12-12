// NALOZI: lozinke se čuvaju samo kao heš (scrypt sa nasumičnom solju), a prijava je preko
// nasumičnog tokena sesije koji važi 30 dana.

import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import * as baza from './baza.js';

const TRAJANJE_SESIJE = 30 * 24 * 3600;

export function urediEmail(email) {
  return String(email || '').trim().toLowerCase();
}
export function ispravanEmail(email) {
  return email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function hesirajLozinku(lozinka) {
  const so = randomBytes(16).toString('hex');
  const hes = scryptSync(String(lozinka), so, 64).toString('hex');
  return { so, hes };
}
export function provjeriLozinku(lozinka, so, hes) {
  const a = scryptSync(String(lozinka), so, 64);
  const b = Buffer.from(hes, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function napraviSesiju(email) {
  const token = randomBytes(32).toString('hex');
  await baza.pisi('sesija:' + token, { email }, TRAJANJE_SESIJE);
  return token;
}

export function tokenIzZahtjeva(req) {
  const zaglavlje = req.headers.authorization || req.headers.Authorization || '';
  const m = /^Bearer\s+([a-f0-9]{64})$/i.exec(zaglavlje);
  return m ? m[1] : null;
}

// Vraća { token, korisnik } ako je zahtjev poslao važeći token sesije, inače null.
export async function prijavljeniKorisnik(req) {
  const token = tokenIzZahtjeva(req);
  if (!token) return null;
  const sesija = await baza.citaj('sesija:' + token);
  if (!sesija) return null;
  const korisnik = await baza.citaj('korisnik:' + sesija.email);
  return korisnik ? { token, korisnik } : null;
}
