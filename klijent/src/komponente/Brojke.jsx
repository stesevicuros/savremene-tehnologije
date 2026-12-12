import { NIVOI, imeStanice } from '../../../api/_lib/konfiguracija.js';
import { nivoUpozorenja } from '../../../api/_lib/obrada.js';
import { fmt, fmt1, fmtDatum, fmtDatumVrijeme } from '../format.js';

// Traka sa pet nivoa i crtom koja pokazuje gdje je rijeka sada.
function Ljestvica({ protok, pragovi }) {
  const granice = [0, pragovi.p90, pragovi.q2, pragovi.q5, pragovi.q20];
  const nivo = nivoUpozorenja(protok, pragovi);
  let udio = nivo < 4
    ? (protok - granice[nivo]) / (granice[nivo + 1] - granice[nivo])
    : (protok - pragovi.q20) / pragovi.q20;
  udio = Math.max(0, Math.min(1, isFinite(udio) ? udio : 0));
  const pozicija = (nivo + udio) / 5 * 100;
  return (
    <div className="ljestvica">
      <div className="segmenti">
        {NIVOI.map((n, i) => <div key={i} className="seg" style={{ background: n.boja, color: n.tekst }}>{n.naziv}</div>)}
        <div className="pokazivac" style={{ left: pozicija.toFixed(1) + '%' }}>
          {/* natpis se poravnava ka sredini trake da ne izađe van ekrana kad je crta blizu kraja */}
          <span style={pozicija > 80 ? { left: 'auto', right: 0, transform: 'none' } : pozicija < 20 ? { left: 0, transform: 'none' } : undefined}>
            sada: {fmt(protok)} m³/s
          </span>
        </div>
      </div>
      <div className="granice">
        {granice.slice(1).map((g, i) => <span key={i} style={{ left: (i + 1) * 20 + '%' }}>{fmt(g)}</span>)}
      </div>
      <p className="objasnjenje">Traka pokazuje pet nivoa opasnosti za ovu rijeku. Brojevi ispod su protoci (m³/s) od kojih počinje sljedeći nivo, a crna crta je današnji protok.</p>
    </div>
  );
}

// Tri najvažnije brojke za izabranu rijeku.
export default function Brojke({ stanica, stanje }) {
  if (!stanica || !stanje) {
    return (
      <>
        <h2 id="detaljNaslov">Podaci u brojkama</h2>
        <p className="objasnjenje">Podaci će se pojaviti čim se učitaju.</p>
      </>
    );
  }
  const p = stanje.procjena, pr = stanje.pragovi;
  const promjena = p.trend == null ? '–' : (p.trend > 0 ? '+' : '') + fmt1(p.trend) + ' %';
  return (
    <>
      <h2 id="detaljNaslov">Podaci u brojkama: {imeStanice(stanica)}</h2>
      <div className="plocice">
        <div className="plocica">
          <div className="naziv">Protok danas (koliko vode protiče)</div>
          <div className="vrijednost">{fmt(p.danasnji ? p.danasnji.protok : null)} m³/s</div>
          <div className="dodatak">prosjek za ovu rijeku: {fmt(pr.prosjek)} m³/s</div>
        </div>
        <div className="plocica">
          <div className="naziv">Promjena od juče</div>
          <div className="vrijednost">{promjena}</div>
          <div className="dodatak">{p.trend == null ? '' : p.trend > 5 ? 'rijeka raste' : p.trend < -5 ? 'rijeka opada' : 'bez veće promjene'}</div>
        </div>
        <div className="plocica">
          <div className="naziv">Najveći očekivani protok u narednih 7 dana</div>
          <div className="vrijednost">{fmt(p.vrh ? p.vrh.protok : null)} m³/s</div>
          <div className="dodatak">{p.vrh ? 'očekuje se ' + fmtDatum(p.vrh.datum) : ''}</div>
        </div>
      </div>
      {p.danasnji && <Ljestvica protok={p.danasnji.protok} pragovi={pr} />}
      <p className="objasnjenje" id="vrijemePodataka">
        Podaci preuzeti {fmtDatumVrijeme(stanje.azurirano)} ({stanje.izvor === 'server' ? 'preuzeo server' : 'preuzeo ovaj pregledač'}).
      </p>
    </>
  );
}
