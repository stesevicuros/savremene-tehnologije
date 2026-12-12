import { NIVOI, SAVJETI, PRAG_KISE_MM, imeStanice } from '../../../api/_lib/konfiguracija.js';
import { fmt, fmt1, fmtDatum, opisKise } from '../format.js';

// GLAVNI DIO STRANICE: šta treba uraditi i šta podaci znače, običnim riječima.
export default function Savjeti({ stanica, stanje, profil, server, naPretplatu, otvoriNalog }) {
  if (!stanica || !stanje) {
    return (
      <>
        <h2 id="savjetiNaslov">Savjeti</h2>
        <p className="objasnjenje">Savjeti će se pojaviti čim se podaci učitaju.</p>
      </>
    );
  }
  const p = stanje.procjena, pr = stanje.pragovi, n = NIVOI[p.nivo];
  const q = p.danasnji ? p.danasnji.protok : null;
  const granice = [pr.p90, pr.q2, pr.q5, pr.q20];
  const odnos = q != null ? q / pr.prosjek : null;
  const prati = profil && profil.pretplate.includes(stanica.sifra);
  const naloziRade = server.dostupan && server.bazaPovezana;

  return (
    <>
      <h2 id="savjetiNaslov">Savjeti za: {imeStanice(stanica)}</h2>
      <div className="nivo-traka" style={{ background: n.boja, color: n.tekst }}>
        Nivo opasnosti: {p.nivo} od 4 – {n.naziv}
        <small>{p.nivo > p.nivoDanas
          ? 'Nivo je viši od današnjeg stanja zbog prognoze za naredne dane.'
          : 'Nivo se određuje iz današnjeg protoka i prognoze za 7 dana.'}</small>
      </div>

      <h3>Šta treba uraditi</h3>
      <ul className="uraditi">
        {SAVJETI[p.nivo].map((t, i) => <li key={i}>{t}</li>)}
      </ul>
      <p className="objasnjenje">Ovo su opšti savjeti. Ako nadležne službe izdaju uputstva, važe njihova.</p>

      <h3>Šta ovi podaci znače</h3>
      <ul className="znaci">
        {q != null && (
          <li>
            Kroz rijeku danas protiče <b>{fmt(q)} m³/s</b>, to jest oko {fmt(q >= 10 ? Math.round(q) * 1000 : Math.round(q * 10) * 100)} litara
            vode svake sekunde. To je {odnos >= 1.3 ? <><b>{fmt1(odnos)} puta više</b> od prosjeka za ovu rijeku</>
              : odnos <= 0.7 ? 'manje od prosjeka za ovu rijeku' : 'približno prosjek za ovu rijeku'} ({fmt(pr.prosjek)} m³/s).
          </li>
        )}
        {p.trend != null && (
          <li>
            {p.trend > 50 ? <>Od juče je protok porastao za {fmt1(p.trend)} %: rijeka <b>naglo raste</b>.</>
              : p.trend > 5 ? <>Od juče je protok porastao za {fmt1(p.trend)} %: rijeka raste.</>
              : p.trend < -5 ? <>Od juče je protok pao za {fmt1(-p.trend)} %: rijeka opada.</>
              : 'Protok je skoro isti kao juče: rijeka je stabilna.'}
          </li>
        )}
        {q != null && (
          <li>
            {p.nivoDanas === 0
              ? <>Današnji protok je ispod prvog praga ({fmt(pr.p90)} m³/s), pa rijeka danas sama po sebi nije opasna.</>
              : <>Današnji protok odgovara nivou <b>{p.nivoDanas} od 4 ({NIVOI[p.nivoDanas].naziv})</b>: {NIVOI[p.nivoDanas].opis}.</>}
          </li>
        )}
        {q != null && p.nivoDanas < 4 && (
          <li>Do sljedećeg nivoa ({NIVOI[p.nivoDanas + 1].naziv}) nedostaje još {fmt(granice[p.nivoDanas] - q)} m³/s.</li>
        )}
        {p.vrh && p.danasnji && (
          <li>
            {p.vrh.datum === p.danasnji.datum
              ? 'Prognoza za narednih 7 dana ne pokazuje dalji rast: današnji protok je najveći u tom periodu.'
              : <>Prognoza: najveći protok u narednih 7 dana očekuje se {fmtDatum(p.vrh.datum)} i iznosi oko <b>{fmt(p.vrh.protok)} m³/s</b>,
                  što je nivo {p.nivoPrognoza} ({NIVOI[p.nivoPrognoza].naziv}).</>}
          </li>
        )}
        {p.nivoNajgori > p.nivo && (
          <li>Prognoza nije sigurna: u najnepovoljnijem scenariju moguć je nivo {p.nivoNajgori} ({NIVOI[p.nivoNajgori].naziv}).</li>
        )}
        {stanje.padavine && stanje.padavine.length > 0 && (
          <li>
            Kiša na ovoj lokaciji u naredna 3 dana: najviše {fmt1(p.kisaMaks)} mm za jedan dan ({opisKise(p.kisaMaks, PRAG_KISE_MM)}).
            {p.kisaMaks >= PRAG_KISE_MM && ' Zbog toga je nivo podignut najmanje na 1.'}
          </li>
        )}
      </ul>

      <div className="pretplata">
        {profil ? (
          <>
            <button type="button" id="dugmePrati" className={prati ? 'aktivno' : ''} onClick={() => naPretplatu(stanica.sifra)}>
              {prati ? 'Pratiš ovu rijeku (klikni da prestaneš)' : 'Prati ovu rijeku'}
            </button>
            <span className="objasnjenje">{prati ? 'Kad se nivo promijeni, obavještenje stiže na tvoj nalog.' : 'Dobijaćeš obavještenje kad se nivo ove rijeke promijeni.'}</span>
          </>
        ) : naloziRade ? (
          <>
            <button type="button" id="dugmePrati" onClick={otvoriNalog}>Prati ovu rijeku</button>
            <span className="objasnjenje">Prijavi se da dobijaš obavještenje kad se nivo ove rijeke promijeni.</span>
          </>
        ) : null}
      </div>

      <div className="pojmovi">
        <div><b>Protok (m³/s)</b>: koliko kubnih metara vode prođe rijekom u jednoj sekundi. Jedan m³ je 1.000 litara.</div>
        <div><b>Prag</b>: protok od kog počinje viši nivo opasnosti. Računa se posebno za svaku rijeku iz 30 godina podataka.</div>
        <div><b>Nivo 0–4</b>: 0 je uobičajeno stanje, a 4 je protok koji se javlja u prosjeku jednom u 20 godina.</div>
        <div><b>Prognoza</b>: procjena računarskog modela za naredne dane. Što dalje u budućnost, to je manje pouzdana.</div>
      </div>
    </>
  );
}
