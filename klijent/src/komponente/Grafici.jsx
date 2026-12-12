import { useEffect, useRef, useState } from 'react';
import { NIVOI, PRAG_KISE_MM, imeStanice } from '../../../api/_lib/konfiguracija.js';
import { nivoUpozorenja, danasUTC } from '../../../api/_lib/obrada.js';
import { ucitajPoplave2010 } from '../api.js';
import { fmt, fmt1, fmtDatum, fmtDatumGodina } from '../format.js';
import { Znacka } from './ListaRijeka.jsx';

const PLAVA = '#1c6fd1';
const SVIJETLOPLAVA = '#8fb8ea';

// Širina elementa, da se grafik prilagodi ekranu.
function useSirina() {
  const ref = useRef(null);
  const [sirina, setSirina] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setSirina(el.clientWidth);
    const posmatrac = new ResizeObserver(unosi => setSirina(unosi[0].contentRect.width));
    posmatrac.observe(el);
    return () => posmatrac.disconnect();
  }, []);
  return [ref, sirina];
}

// „Lijepi“ podjeljci za osu: 0, 50, 100, 150…
function podjeljci(maks, broj) {
  const sirov = (maks || 1) / broj;
  const red = Math.pow(10, Math.floor(Math.log10(sirov)));
  const norm = sirov / red;
  const korak = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * red;
  const lista = [];
  for (let v = 0; v <= maks + korak * 0.001; v += korak) lista.push(v);
  return lista;
}

// Broj na osi: bez nepotrebnih decimala (0, 50, 1.000…).
function fmtOsa(v) {
  return v === 0 ? '0' : v.toLocaleString('sr-Latn-ME', { maximumFractionDigits: v < 10 ? 1 : 0 });
}

// Linijski grafik protoka: prošlost (puna linija), prognoza (isprekidana), raspon prognoze i pragovi.
function GrafikProtoka({ serija, pragovi, danas }) {
  const [ref, sirina] = useSirina();
  const [hover, setHover] = useState(null);
  const W = Math.max(sirina, 300), H = 330;
  const sirok = W >= 600;
  const n = serija.length;
  const iDanas = danas ? serija.findIndex(d => d.datum === danas) : -1;
  const granica = iDanas >= 0 ? iDanas : n - 1;

  const maksPodataka = serija.reduce((mx, d) => Math.max(mx, d.protok || 0, d.p75 || 0), 0);
  // prikazujemo pragove do prvog koji je iznad svih podataka, da grafik ostane čitljiv
  const sviPragovi = [pragovi.p90, pragovi.q2, pragovi.q5, pragovi.q20].map((v, i) => ({ v, nivo: i + 1 }));
  const prviIznad = sviPragovi.findIndex(t => t.v > maksPodataka);
  const vidljivi = prviIznad === -1 ? sviPragovi : sviPragovi.slice(0, prviIznad + 1);
  const yMaks = Math.max(maksPodataka, ...vidljivi.map(t => t.v)) * 1.08 || 1;
  const oznakeY = podjeljci(yMaks, 5);
  const najduza = Math.max(...oznakeY.map(v => fmtOsa(v).length));
  const m = { l: Math.max(54, 32 + najduza * 7.2), r: sirok ? 132 : 40, t: 18, b: 30 };
  const plotW = W - m.l - m.r, plotH = H - m.t - m.b;

  const x = i => m.l + (n > 1 ? i * plotW / (n - 1) : 0);
  const y = v => m.t + (1 - v / yMaks) * plotH;

  const putanja = (odI, doI) => {
    let d = '', crta = false;
    for (let i = odI; i <= doI; i++) {
      const v = serija[i].protok;
      if (v == null) { crta = false; continue; }
      d += (crta ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1);
      crta = true;
    }
    return d;
  };
  const saRasponom = serija.map((d, i) => ({ d, i })).filter(o => o.d.p25 != null && o.d.p75 != null);
  const traka = saRasponom.length > 1
    ? 'M' + saRasponom.map(o => x(o.i).toFixed(1) + ' ' + y(o.d.p75).toFixed(1)).join('L')
      + 'L' + saRasponom.slice().reverse().map(o => x(o.i).toFixed(1) + ' ' + y(o.d.p25).toFixed(1)).join('L') + 'Z'
    : null;

  // natpisi pragova desno, razmaknuti da se ne preklapaju
  const natpisi = vidljivi.map(t => ({ ...t, yLinije: y(t.v), yNatpisa: y(t.v) })).sort((a, b) => a.yNatpisa - b.yNatpisa);
  for (let i = 1; i < natpisi.length; i++) {
    if (natpisi[i].yNatpisa - natpisi[i - 1].yNatpisa < 15) natpisi[i].yNatpisa = natpisi[i - 1].yNatpisa + 15;
  }
  const dno = m.t + plotH;
  if (natpisi.length && natpisi[natpisi.length - 1].yNatpisa > dno) {
    natpisi[natpisi.length - 1].yNatpisa = dno;
    for (let i = natpisi.length - 2; i >= 0; i--) {
      if (natpisi[i + 1].yNatpisa - natpisi[i].yNatpisa < 15) natpisi[i].yNatpisa = natpisi[i + 1].yNatpisa - 15;
    }
  }

  const korakX = Math.max(1, Math.ceil(n / (sirok ? 10 : 5)));
  const tacka = hover != null ? serija[hover] : null;
  const pomjeri = e => {
    const okvir = e.currentTarget.getBoundingClientRect();
    const i = Math.round((e.clientX - okvir.left - m.l) / (plotW / Math.max(1, n - 1)));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <div className="grafikon" ref={ref}>
      <svg width={W} height={H} role="img" aria-label="Grafik protoka rijeke po danima sa pragovima nivoa opasnosti"
           onPointerMove={pomjeri} onPointerLeave={() => setHover(null)}>
        {oznakeY.map(v => (
          <g key={v}>
            <line x1={m.l} x2={m.l + plotW} y1={y(v)} y2={y(v)} className="mreza" />
            <text x={m.l - 8} y={y(v) + 4} textAnchor="end" className="osa">{fmtOsa(v)}</text>
          </g>
        ))}
        <text x={14} y={m.t + plotH / 2} transform={`rotate(-90 14 ${m.t + plotH / 2})`} textAnchor="middle" className="osa">Protok (m³/s)</text>
        {serija.map((d, i) => i % korakX === 0 && (
          <text key={d.datum} x={x(i)} y={H - 9} textAnchor="middle" className="osa">{fmtDatum(d.datum)}</text>
        ))}

        {traka && <path d={traka} fill={PLAVA} opacity="0.16" />}

        {natpisi.map(t => (
          <g key={t.nivo}>
            <line x1={m.l} x2={m.l + plotW} y1={t.yLinije} y2={t.yLinije} stroke={NIVOI[t.nivo].boja} strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1={m.l + plotW + 6} x2={m.l + plotW + 16} y1={t.yNatpisa} y2={t.yNatpisa} stroke={NIVOI[t.nivo].boja} strokeWidth="3" />
            <text x={m.l + plotW + 20} y={t.yNatpisa + 4} className="natpis">
              {sirok ? 'nivo ' + t.nivo + ' od ' + fmt(t.v) : 'N' + t.nivo}
            </text>
          </g>
        ))}

        {iDanas >= 0 && (
          <g>
            <line x1={x(iDanas)} x2={x(iDanas)} y1={m.t} y2={m.t + plotH} className="danas" />
            <text x={x(iDanas) + 5} y={m.t + 11} className="natpis">danas</text>
          </g>
        )}

        <path d={putanja(0, granica)} fill="none" stroke={PLAVA} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {danas && granica < n - 1 && (
          <path d={putanja(granica, n - 1)} fill="none" stroke={PLAVA} strokeWidth="2.5" strokeDasharray="6 5" strokeLinejoin="round" />
        )}
        {iDanas >= 0 && serija[iDanas].protok != null && (
          <circle cx={x(iDanas)} cy={y(serija[iDanas].protok)} r="5" fill={PLAVA} stroke="#fff" strokeWidth="2" />
        )}

        {tacka && tacka.protok != null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={m.t + plotH} stroke="#1b2733" strokeWidth="1" opacity="0.35" />
            <circle cx={x(hover)} cy={y(tacka.protok)} r="5" fill="#fff" stroke={PLAVA} strokeWidth="2.5" />
          </g>
        )}
      </svg>
      {tacka && tacka.protok != null && (
        <div className="oblacic" style={x(hover) > W / 2 ? { right: W - x(hover) + 12, top: m.t + 6 } : { left: x(hover) + 12, top: m.t + 6 }}>
          <b>{fmtDatumGodina(tacka.datum)}</b>{danas && hover > granica ? ' · prognoza' : ''}<br />
          Protok: <b>{fmt(tacka.protok)} m³/s</b><br />
          {tacka.p25 != null && <>Raspon: {fmt(tacka.p25)} – {fmt(tacka.p75)} m³/s<br /></>}
          <Znacka nivo={nivoUpozorenja(tacka.protok, pragovi)} />
        </div>
      )}
    </div>
  );
}

// Stubičasti grafik padavina: 7 dana unazad i 7 unaprijed.
function GrafikKise({ padavine }) {
  const [ref, sirina] = useSirina();
  const [hover, setHover] = useState(null);
  const W = Math.max(sirina, 300), H = 160;
  const m = { l: 54, r: 14, t: 12, b: 28 };
  const plotW = W - m.l - m.r, plotH = H - m.t - m.b;
  const danas = danasUTC();
  const maks = Math.max(10, ...padavine.map(k => k.mm || 0)) * 1.1;
  const korak = plotW / padavine.length;
  const sirinaStuba = Math.max(4, Math.min(34, korak - 4));
  const y = v => m.t + (1 - v / maks) * plotH;
  const boja = k => (k.mm >= PRAG_KISE_MM ? NIVOI[3].boja : k.datum > danas ? SVIJETLOPLAVA : PLAVA);
  const stub = (cx, vrh) => {
    const dno = m.t + plotH, r = Math.min(4, sirinaStuba / 2, Math.max(0, dno - vrh));
    const l = cx - sirinaStuba / 2, d = cx + sirinaStuba / 2;
    return `M${l} ${dno}V${vrh + r}Q${l} ${vrh} ${l + r} ${vrh}H${d - r}Q${d} ${vrh} ${d} ${vrh + r}V${dno}Z`;
  };
  const k = hover != null ? padavine[hover] : null;
  return (
    <div className="grafikon mali" ref={ref}>
      <svg width={W} height={H} role="img" aria-label="Grafik dnevnih padavina" onPointerLeave={() => setHover(null)}>
        {podjeljci(maks, 3).map(v => (
          <g key={v}>
            <line x1={m.l} x2={m.l + plotW} y1={y(v)} y2={y(v)} className="mreza" />
            <text x={m.l - 8} y={y(v) + 4} textAnchor="end" className="osa">{fmtOsa(v)}</text>
          </g>
        ))}
        <text x={14} y={m.t + plotH / 2} transform={`rotate(-90 14 ${m.t + plotH / 2})`} textAnchor="middle" className="osa">mm</text>
        {maks >= PRAG_KISE_MM && (
          <line x1={m.l} x2={m.l + plotW} y1={y(PRAG_KISE_MM)} y2={y(PRAG_KISE_MM)} stroke={NIVOI[3].boja} strokeWidth="1.5" strokeDasharray="4 4" />
        )}
        {padavine.map((p, i) => {
          const cx = m.l + korak * (i + 0.5);
          return (
            <g key={p.datum} onPointerEnter={() => setHover(i)}>
              <rect x={cx - korak / 2} y={m.t} width={korak} height={plotH + m.b} fill="transparent" />
              {p.mm > 0 && <path d={stub(cx, y(p.mm))} fill={boja(p)} opacity={hover === i ? 0.8 : 1} />}
              {(W >= 600 || i % 2 === 0) && <text x={cx} y={H - 8} textAnchor="middle" className="osa">{fmtDatum(p.datum)}</text>}
            </g>
          );
        })}
      </svg>
      {k && (
        <div className="oblacic" style={hover > padavine.length / 2 ? { right: W - (m.l + korak * (hover + 0.5)) + 14, top: 4 } : { left: m.l + korak * (hover + 0.5) + 14, top: 4 }}>
          <b>{fmtDatumGodina(k.datum)}</b>{k.datum > danas ? ' · prognoza' : ''}<br />
          Kiša: <b>{k.mm == null ? '–' : fmt1(k.mm) + ' mm'}</b>{k.mm >= PRAG_KISE_MM && <><br />više od {PRAG_KISE_MM} mm: obilna kiša</>}
        </div>
      )}
    </div>
  );
}

function Tabela({ serija, pragovi, saRasponom }) {
  return (
    <details className="tabela-podataka">
      <summary>Prikaži ove podatke kao tabelu</summary>
      <div className="klizna">
        <table>
          <thead><tr><th>Datum</th><th className="broj">Protok (m³/s)</th>{saRasponom && <th className="broj">Raspon prognoze</th>}<th>Nivo</th></tr></thead>
          <tbody>
            {serija.filter(d => d.protok != null).map(d => (
              <tr key={d.datum}>
                <td>{fmtDatumGodina(d.datum)}</td>
                <td className="broj">{fmt(d.protok)}</td>
                {saRasponom && <td className="broj">{d.p25 != null ? fmt(d.p25) + ' – ' + fmt(d.p75) : ''}</td>}
                <td>{NIVOI[nivoUpozorenja(d.protok, pragovi)].naziv}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// Kartica sa graficima: sadašnji period ili provjera na poplavama iz 2010.
export default function Grafici({ stanica, stanje }) {
  const [period, setPeriod] = useState('sada');
  const [poplave, setPoplave] = useState({});     // šifra → serija ili { greska }
  const sifra = stanica ? stanica.sifra : null;

  useEffect(() => { setPeriod('sada'); }, [sifra]);
  useEffect(() => {
    if (period !== '2010' || !stanica || poplave[stanica.sifra]) return;
    let aktivno = true;
    ucitajPoplave2010(stanica)
      .then(serija => { if (aktivno) setPoplave(p => ({ ...p, [stanica.sifra]: serija })); })
      .catch(e => { if (aktivno) setPoplave(p => ({ ...p, [stanica.sifra]: { greska: String(e.message || e) } })); });
    return () => { aktivno = false; };
  }, [period, stanica, poplave]);

  if (!stanica || !stanje) {
    return (
      <section className="kartica">
        <h2 id="naslovGrafika">Protok rijeke</h2>
        <p className="objasnjenje">Grafik će se pojaviti čim se podaci učitaju.</p>
      </section>
    );
  }
  const pr = stanje.pragovi;
  const istorijski = period === '2010' ? poplave[stanica.sifra] : null;
  let opis = null;
  if (Array.isArray(istorijski)) {
    const vrh = istorijski.reduce((mx, d) => (d.protok != null && (!mx || d.protok > mx.protok) ? d : mx), null);
    const dana = [0, 0, 0, 0, 0];
    istorijski.forEach(d => { if (d.protok != null) dana[nivoUpozorenja(d.protok, pr)]++; });
    const nv = nivoUpozorenja(vrh.protok, pr);
    opis = (
      <p className="znacenje" id="opisPerioda">
        Ovdje iste pragove primjenjujemo na period velikih poplava, da provjerimo da li bi sistem tada digao uzbunu.
        Najveći protok bio je <b>{fmt(vrh.protok)} m³/s</b> ({fmtDatumGodina(vrh.datum)}), što je <Znacka nivo={nv}>nivo {nv}: {NIVOI[nv].naziv}</Znacka>.{' '}
        Broj dana po nivoima: {dana.map((b, i) => <span key={i}>{i > 0 && ' · '}{NIVOI[i].naziv} <b>{b}</b></span>)}.
      </p>
    );
  }

  return (
    <section className="kartica">
      <h2 id="naslovGrafika">
        {period === '2010'
          ? 'Protok: ' + imeStanice(stanica) + ', 1. novembar 2010 – 31. januar 2011.'
          : 'Protok: ' + imeStanice(stanica) + ', posljednjih 30 dana i prognoza za 30 dana'}
      </h2>
      <p className="objasnjenje" id="kakoCitati">
        {period === '2010'
          ? 'Plava linija je dnevni protok. Vodoravne isprekidane linije su pragovi: kad plava linija pređe prag, rijeka ulazi u taj nivo opasnosti.'
          : 'Puna plava linija je protok do danas, a isprekidana je prognoza. Svijetloplava traka pokazuje raspon u kom se prognoza najvjerovatnije kreće. Vodoravne isprekidane linije su pragovi nivoa opasnosti.'}
      </p>
      <div className="dugmad">
        <button type="button" id="dugmeSada" className={period === 'sada' ? 'aktivno' : ''} onClick={() => setPeriod('sada')}>Sada i prognoza</button>
        <button type="button" id="dugme2010" className={period === '2010' ? 'aktivno' : ''} onClick={() => setPeriod('2010')}>Provjera na poplavama iz 2010.</button>
      </div>

      {period === 'sada' && (
        <>
          <GrafikProtoka serija={stanje.serija} pragovi={pr} danas={danasUTC()} />
          <div className="legenda-grafika">
            <span><i className="linija" />Protok do danas</span>
            <span><i className="linija isprekidana" />Prognoza</span>
            <span><i className="traka" />Raspon prognoze</span>
          </div>
          <Tabela serija={stanje.serija} pragovi={pr} saRasponom />
          {stanje.padavine && stanje.padavine.length > 0 && (
            <div id="okvirKise">
              <h3>Padavine na ovoj lokaciji</h3>
              <p className="objasnjenje">Kiša po danima: 7 dana unazad (tamnije) i prognoza za 7 dana (svjetlije). Crveni stub i crvena linija znače više od {PRAG_KISE_MM} mm za jedan dan.</p>
              <GrafikKise padavine={stanje.padavine} />
            </div>
          )}
        </>
      )}
      {period === '2010' && !istorijski && <p className="objasnjenje">Preuzimanje istorijskih podataka…</p>}
      {period === '2010' && istorijski && istorijski.greska && <p className="lose">Istorijski podaci nijesu preuzeti: {istorijski.greska}</p>}
      {period === '2010' && Array.isArray(istorijski) && (
        <>
          {opis}
          <GrafikProtoka serija={istorijski} pragovi={pr} danas={null} />
          <Tabela serija={istorijski} pragovi={pr} />
        </>
      )}
    </section>
  );
}
