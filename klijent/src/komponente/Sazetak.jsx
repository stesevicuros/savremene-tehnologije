import { STANICE, NIVOI, imeStanice } from '../../../api/_lib/konfiguracija.js';

// Obojena traka na vrhu: jednom rečenicom kaže ima li opasnosti i na kojim rijekama.
export default function Sazetak({ stanja, uToku }) {
  const ucitane = STANICE.filter(st => stanja[st.sifra]);
  const povisene = ucitane.filter(st => stanja[st.sifra].procjena.nivo > 0)
    .sort((a, b) => stanja[b.sifra].procjena.nivo - stanja[a.sifra].procjena.nivo);

  if (!ucitane.length) {
    return (
      <div className="sazetak" id="sazetak" style={{ background: '#5f6c7b', color: '#fff' }}>
        {uToku ? 'Preuzimanje podataka… prvo otvaranje može trajati do pola minuta.' : 'Nema podataka.'}
      </div>
    );
  }
  if (!povisene.length) {
    return (
      <div className="sazetak" id="sazetak" style={{ background: NIVOI[0].boja, color: NIVOI[0].tekst }}>
        <b className="veliko">Nema opasnosti od poplava</b>
        Svih {ucitane.length} praćenih rijeka je u granicama uobičajenog protoka.
      </div>
    );
  }
  const najvisi = NIVOI[stanja[povisene[0].sifra].procjena.nivo];
  return (
    <div className="sazetak" id="sazetak" style={{ background: najvisi.boja, color: najvisi.tekst }}>
      <b className="veliko">{povisene.length} od {ucitane.length} rijeka ima povišen nivo opasnosti</b>
      <ul>
        {povisene.map(st => (
          <li key={st.sifra}><b>{imeStanice(st)}</b>: {NIVOI[stanja[st.sifra].procjena.nivo].naziv}</li>
        ))}
      </ul>
    </div>
  );
}
