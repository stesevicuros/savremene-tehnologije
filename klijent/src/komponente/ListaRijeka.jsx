import { NIVOI, imeStanice } from '../../../api/_lib/konfiguracija.js';
import { fmt } from '../format.js';

export function Znacka({ nivo, children }) {
  const n = NIVOI[nivo];
  return <span className="znacka" style={{ background: n.boja, color: n.tekst }}>{children || n.naziv}</span>;
}

// Lista rijeka sa nivoom i današnjim protokom, i legenda nivoa ispod.
export default function ListaRijeka({ poredak, stanja, greske, izabrana, naIzbor, profil }) {
  return (
    <>
      <div id="lista">
        {poredak.map(st => {
          const stanje = stanja[st.sifra];
          if (!stanje) {
            return (
              <div key={st.sifra} className="stanica prazna" style={{ borderLeftColor: '#9aa5b1' }}>
                <div>
                  <div className="ime">{imeStanice(st)}</div>
                  <div className="malo">{greske[st.sifra] ? <span className="lose">nema podataka</span> : 'učitavanje…'}</div>
                </div>
              </div>
            );
          }
          const p = stanje.procjena;
          const kretanje = p.trend == null ? '' : p.trend > 5 ? 'raste' : p.trend < -5 ? 'opada' : 'bez promjene';
          const prati = profil && profil.pretplate.includes(st.sifra);
          return (
            <button key={st.sifra} type="button" data-sifra={st.sifra}
                    className={'stanica' + (izabrana === st.sifra ? ' izabrana' : '')}
                    style={{ borderLeftColor: NIVOI[p.nivo].boja }} onClick={() => naIzbor(st.sifra)}>
              <div>
                <div className="ime">{imeStanice(st)}</div>
                <div className="malo"><Znacka nivo={p.nivo} />{prati && <span className="prati"> · pratiš</span>}</div>
              </div>
              <div className="desno">
                <div className="ime">{fmt(p.danasnji ? p.danasnji.protok : null)} m³/s</div>
                <div className="malo">{kretanje}</div>
              </div>
            </button>
          );
        })}
      </div>
      <div className="legenda" id="legenda">
        {NIVOI.map((n, i) => (
          <span key={i}><i style={{ background: n.boja }} /><b>{i} – {n.naziv}</b>: {n.opis}</span>
        ))}
      </div>
    </>
  );
}
