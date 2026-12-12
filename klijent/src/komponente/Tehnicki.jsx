import { STANICE, NIVOI, INTERVAL_SATI, PRAG_KISE_MM, imeStanice } from '../../../api/_lib/konfiguracija.js';
import { fmt, fmtSekunde, fmtDatumVrijeme } from '../format.js';

// Tehnički dio (zatvoren dok ne zatreba): izvori podataka, način računanja, pragovi, istorija i dnevnik.
export default function Tehnicki({ stanja, server, lokalniDnevnik }) {
  const dnevnik = [
    ...lokalniDnevnik.map(z => ({ ...z, ko: 'pregledač' })),
    ...(server.dnevnik || []).map(z => ({ ...z, ko: 'server' })),
  ].sort((a, b) => (a.vrijeme < b.vrijeme ? 1 : -1)).slice(0, 80);
  const istorija = server.istorija || [];

  return (
    <details className="kartica" id="tehnicki">
      <summary>Kako sistem radi: izvori podataka, obrada i dnevnik (tehnički detalji)</summary>

      <h3>Kako je sistem građen</h3>
      <p className="objasnjenje">
        Stranica je napravljena u React-u. Podatke ne preuzima svaki posjetilac posebno, nego server (Node.js funkcije na Vercelu):
        on poziva javne API-je, računa nivoe i sve čuva u bazi podataka (Redis). Server provjerava rijeke jednom dnevno sam od sebe,
        a dodatno kad neko otvori stranicu i podaci su stariji od {INTERVAL_SATI} sati.
        {server.dostupan === false && ' Trenutno server nije dostupan, pa podatke preuzima ovaj pregledač direktno.'}
        {server.dostupan && !server.bazaPovezana && ' Baza još nije povezana, pa se podaci čuvaju samo privremeno, a nalozi ne rade.'}
      </p>

      <h3>Odakle su podaci</h3>
      <p className="objasnjenje">Dva javna servisa, besplatna i bez API ključa. Podaci su strukturirani (brojevi po danima u JSON formatu).</p>
      <div className="klizna">
        <table>
          <thead><tr><th>Izvor</th><th>Šta uzimamo</th><th>Koliko često se izvor ažurira</th><th>Naša funkcija</th></tr></thead>
          <tbody>
            <tr>
              <td><b>Open-Meteo Flood API</b><br />model GloFAS v4 (Copernicus), mreža oko 5 km</td>
              <td>Dnevni protok rijeke u m³/s: istorija od 1984, prognoza 30 dana i raspon prognoze</td>
              <td>Jednom dnevno</td>
              <td><code>preuzmiProtok()</code></td>
            </tr>
            <tr>
              <td><b>Open-Meteo Weather Forecast API</b></td>
              <td>Dnevna suma padavina u mm: 7 dana unazad i 7 unaprijed</td>
              <td>Na 1 do 6 sati, zavisno od modela</td>
              <td><code>preuzmiPadavine()</code></td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="objasnjenje" style={{ marginTop: 8 }}>Licenca podataka: CC BY 4.0.</p>

      <h3>Kako se računa nivo opasnosti</h3>
      <ol>
        <li>Za svaku rijeku uzmemo 30 hidroloških godina dnevnih protoka (okt. 1990 – sep. 2020) i izdvojimo najveći protok svake godine.</li>
        <li>Na te godišnje maksimume primijenimo Gumbelovu raspodjelu i dobijemo protoke koji se javljaju jednom u 2, 5 i 20 godina. To su pragovi za nivoe 2, 3 i 4. Prag za nivo 1 je protok koji je premašen samo u 10 % dana (90. percentil).</li>
        <li>Nivo rijeke je najviši od: nivoa današnjeg protoka, nivoa najvećeg prognoziranog protoka u narednih 7 dana, i nivoa 1 ako se očekuje više od {PRAG_KISE_MM} mm kiše za jedan dan.</li>
      </ol>

      <h3>Pragovi po stanicama</h3>
      <p className="objasnjenje">Od kog protoka (m³/s) počinje koji nivo, posebno izračunato za svaku mjernu tačku.</p>
      <div className="klizna">
        <table id="tabelaPragova">
          <thead>
            <tr><th>Mjerna tačka</th><th className="broj">Prosječan protok</th><th className="broj">Nivo 1 od</th><th className="broj">Nivo 2 od</th>
              <th className="broj">Nivo 3 od</th><th className="broj">Nivo 4 od</th><th>Ćelija modela (širina, dužina)</th></tr>
          </thead>
          <tbody>
            {STANICE.map(st => {
              const s = stanja[st.sifra];
              if (!s) return <tr key={st.sifra}><td>{imeStanice(st)}</td><td colSpan="6">nema podataka</td></tr>;
              const pr = s.pragovi;
              return (
                <tr key={st.sifra}>
                  <td>{imeStanice(st)}</td>
                  <td className="broj">{fmt(pr.prosjek)}</td><td className="broj">{fmt(pr.p90)}</td><td className="broj">{fmt(pr.q2)}</td>
                  <td className="broj">{fmt(pr.q5)}</td><td className="broj">{fmt(pr.q20)}</td>
                  <td>{s.celija ? Number(s.celija.lat).toFixed(3) + ', ' + Number(s.celija.lng).toFixed(3) : '–'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h3>Istorija promjena nivoa</h3>
      <p className="objasnjenje">Svaki put kad se nekoj rijeci promijeni nivo, server to zapiše u bazu i obavijesti korisnike koji prate tu rijeku.</p>
      <div className="klizna">
        <table id="istorijaNivoa">
          {istorija.length > 0 && <thead><tr><th>Vrijeme</th><th>Mjerna tačka</th><th>Promjena nivoa</th><th className="broj">Protok (m³/s)</th></tr></thead>}
          <tbody>
            {istorija.length === 0 && <tr><td>{server.dostupan === false ? 'Istorija se čuva na serveru, koji trenutno nije dostupan.' : 'Još nema zabilježenih promjena.'}</td></tr>}
            {istorija.map((z, i) => (
              <tr key={i}>
                <td>{fmtDatumVrijeme(z.vrijeme)}</td><td>{z.stanica}</td>
                <td>{z.sa == null ? 'prvo mjerenje' : NIVOI[z.sa].naziv} → <b>{NIVOI[z.na].naziv}</b></td>
                <td className="broj">{fmt(z.protok)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Dnevnik preuzimanja</h3>
      <p className="objasnjenje">Svaki red je jedan poziv javnog API-ja: ko ga je poslao, kada, koliko je dana podataka vratio i koliko je trajao.</p>
      <div className="klizna visoka">
        <table id="dnevnik">
          <thead><tr><th>Vrijeme</th><th>Poslao</th><th>Izvor</th><th>Tačka</th><th className="broj">Dana podataka</th><th className="broj">Trajanje (ms)</th><th>Ishod</th><th>Poslati zahtjev</th></tr></thead>
          <tbody>
            {dnevnik.length === 0 && <tr><td colSpan="8">Još nema zapisa.</td></tr>}
            {dnevnik.map((z, i) => (
              <tr key={i}>
                <td>{fmtSekunde(z.vrijeme)}</td><td>{z.ko}</td><td>{z.izvor}</td><td>{z.stanica}</td>
                <td className="broj">{z.redova}</td><td className="broj">{z.ms}</td>
                <td>{z.uspjeh ? <span className="ok">uspješno</span> : <span className="lose">{z.greska || 'neuspješno'}</span>}</td>
                <td><code>{z.url}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
