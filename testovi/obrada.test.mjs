import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hidroloskaGodina, godisnjiMaksimumi, gumbelPragovi, percentil,
  izracunajPragove, nivoUpozorenja, procijeni, dodajDane,
} from '../api/_lib/obrada.js';

const blizu = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} nije blizu ${b}`);

test('hidrološka godina počinje 1. oktobra', () => {
  assert.equal(hidroloskaGodina('1990-09-30'), 1990);
  assert.equal(hidroloskaGodina('1990-10-01'), 1991);
  assert.equal(hidroloskaGodina('1991-01-15'), 1991);
});

test('godišnji maksimumi uzimaju najveći protok po hidrološkoj godini', () => {
  const serija = [
    { datum: '2000-10-05', protok: 10 }, { datum: '2001-02-01', protok: 50 }, { datum: '2001-09-30', protok: 20 },
    { datum: '2001-10-01', protok: 7 }, { datum: '2002-03-03', protok: null }, { datum: '2002-05-05', protok: 9 },
  ];
  assert.deepEqual(godisnjiMaksimumi(serija), [50, 9]);
});

test('Gumbelovi pragovi odgovaraju poznatim faktorima učestalosti', () => {
  // za Gumbelovu raspodjelu: Q_T = srednja + K_T·σ, gdje je K_2 = −0,1643, K_5 = 0,7195, K_20 = 1,8658
  const maks = [120, 95, 210, 180, 150, 99, 310, 175, 140, 160, 205, 130];
  const n = maks.length, sr = maks.reduce((a, b) => a + b) / n;
  const sd = Math.sqrt(maks.reduce((a, b) => a + (b - sr) ** 2, 0) / (n - 1));
  const g = gumbelPragovi(maks);
  blizu(g.q2, sr - 0.1643 * sd, 0.02);
  blizu(g.q5, sr + 0.7195 * sd, 0.02);
  blizu(g.q20, sr + 1.8658 * sd, 0.02);
  assert.ok(g.q2 < g.q5 && g.q5 < g.q20);
});

test('percentil sa linearnom interpolacijom', () => {
  assert.equal(percentil([1, 2, 3, 4, 5], 0.5), 3);
  blizu(percentil([10, 20, 30, 40], 0.9), 37);
  assert.equal(percentil([], 0.9), null);
});

test('nivo upozorenja po pragovima', () => {
  const pr = { p90: 100, q2: 300, q5: 500, q20: 800 };
  assert.deepEqual([50, 100, 299, 300, 500, 799, 800, null].map(q => nivoUpozorenja(q, pr)), [0, 1, 1, 2, 3, 3, 4, 0]);
});

test('izracunajPragove traži dovoljno podataka i daje rastuće pragove', () => {
  assert.throws(() => izracunajPragove([{ datum: '2000-01-01', protok: 5 }]));
  const serija = [];
  for (let d = '1990-10-01'; d <= '2000-09-30'; d = dodajDane(d, 1)) {
    const t = Date.parse(d) / 86400000;
    serija.push({ datum: d, protok: 50 + 40 * Math.sin(t / 58) + (t % 97 === 0 ? 400 : 0) });
  }
  const pr = izracunajPragove(serija);
  assert.equal(pr.brojGodina, 10);
  assert.ok(pr.p90 <= pr.q2 && pr.q2 < pr.q5 && pr.q5 < pr.q20);
});

test('procjena: nivo je najviši od današnjeg stanja, prognoze i kiše', () => {
  const pr = { p90: 100, q2: 300, q5: 500, q20: 800, prosjek: 60 };
  const danas = '2026-12-10';
  const serija = [
    { datum: '2026-12-09', protok: 40 }, { datum: '2026-12-10', protok: 50 },
    { datum: '2026-12-11', protok: 120 }, { datum: '2026-12-12', protok: 520, max: 900 },
    { datum: '2026-12-13', protok: 200 }, { datum: '2026-12-25', protok: 5000 },   // van horizonta od 7 dana
  ];
  const p = procijeni(serija, pr, [], danas);
  assert.equal(p.nivoDanas, 0);
  assert.equal(p.nivoPrognoza, 3);
  assert.equal(p.nivo, 3);
  assert.equal(p.nivoNajgori, 4);
  assert.deepEqual(p.vrh, { datum: '2026-12-12', protok: 520 });
  assert.deepEqual(p.prviPrelazak, { datum: '2026-12-11', protok: 120 });
  blizu(p.trend, 25);

  const mirno = procijeni([{ datum: '2026-12-09', protok: 40 }, { datum: '2026-12-10', protok: 40 }], pr,
    [{ datum: '2026-12-11', mm: 62 }], danas);
  assert.equal(mirno.nivoDanas, 0);
  assert.equal(mirno.nivo, 1, 'obilna kiša podiže nivo najmanje na 1');
  assert.equal(mirno.kisaMaks, 62);
});
