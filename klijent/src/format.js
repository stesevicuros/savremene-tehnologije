// Formatiranje brojeva i datuma za prikaz.

export function fmt(x) {
  if (x == null || !isFinite(x)) return '–';
  const dec = Math.abs(x) < 10 ? 2 : Math.abs(x) < 100 ? 1 : 0;
  return x.toLocaleString('sr-Latn-ME', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
export function fmt1(x) {
  if (x == null || !isFinite(x)) return '–';
  return x.toLocaleString('sr-Latn-ME', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
// '2026-12-12' → '12.12.'
export function fmtDatum(datum) {
  return datum.slice(8, 10) + '.' + datum.slice(5, 7) + '.';
}
export function fmtDatumGodina(datum) {
  return fmtDatum(datum) + datum.slice(0, 4) + '.';
}
export function fmtVrijeme(d) {
  return new Date(d).toLocaleTimeString('sr-Latn-ME', { hour: '2-digit', minute: '2-digit' });
}
export function fmtSekunde(d) {
  return new Date(d).toLocaleTimeString('sr-Latn-ME', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
export function fmtDatumVrijeme(d) {
  return new Date(d).toLocaleString('sr-Latn-ME', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export function opisKise(mm, prag) {
  return mm >= prag ? 'obilna kiša' : mm >= 30 ? 'jaka kiša' : mm >= 10 ? 'umjerena kiša' : mm >= 1 ? 'slaba kiša' : 'bez kiše';
}
