import { useState } from 'react';
import { STANICE, NIVOI, imeStanice } from '../../../api/_lib/konfiguracija.js';
import { fmtDatumVrijeme } from '../format.js';

// Prijava i registracija, izbor rijeka koje korisnik prati i spisak obavještenja.
export default function Nalog({ profil, server, naPrijavu, naOdjavu, naBrisanje, naPretplatu, naProcitano, zatvori }) {
  const [nova, setNova] = useState(false);          // false = prijava, true = registracija
  const [email, setEmail] = useState('');
  const [lozinka, setLozinka] = useState('');
  const [greska, setGreska] = useState('');
  const [ceka, setCeka] = useState(false);
  const [potvrdaBrisanja, setPotvrdaBrisanja] = useState(false);

  const uradi = async posao => {
    setGreska(''); setCeka(true);
    try { await posao(); } catch (e) { setGreska(String(e.message || e)); } finally { setCeka(false); }
  };
  const posalji = e => {
    e.preventDefault();
    uradi(async () => { await naPrijavu(email, lozinka, nova); setLozinka(''); });
  };

  let sadrzaj;
  if (server.dostupan === false) {
    sadrzaj = <p className="objasnjenje">Nalozi rade samo kad je stranica otvorena sa servera. Trenutno server nije dostupan.</p>;
  } else if (server.dostupan && !server.bazaPovezana) {
    sadrzaj = <p className="objasnjenje">Baza podataka još nije povezana sa sajtom, pa registracija i prijava trenutno ne rade.</p>;
  } else if (!profil) {
    sadrzaj = (
      <form onSubmit={posalji} className="obrazac">
        <div className="dugmad" style={{ margin: '0 0 12px' }}>
          <button type="button" className={!nova ? 'aktivno' : ''} onClick={() => { setNova(false); setGreska(''); }}>Prijava</button>
          <button type="button" id="dugmeNovaRegistracija" className={nova ? 'aktivno' : ''} onClick={() => { setNova(true); setGreska(''); }}>Novi nalog</button>
        </div>
        <p className="objasnjenje">
          {nova ? 'Napravi nalog da pratiš rijeke i dobijaš obavještenje kad se nekoj promijeni nivo opasnosti.'
                : 'Prijavi se da vidiš svoja obavještenja i rijeke koje pratiš.'}
        </p>
        <label>E-mail adresa
          <input type="email" name="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label>Lozinka (najmanje 8 znakova)
          <input type="password" name="lozinka" autoComplete={nova ? 'new-password' : 'current-password'} required minLength={8}
                 value={lozinka} onChange={e => setLozinka(e.target.value)} />
        </label>
        {greska && <p className="lose" role="alert">{greska}</p>}
        <button type="submit" className="aktivno" disabled={ceka}>{ceka ? 'Sačekaj…' : nova ? 'Napravi nalog' : 'Prijavi se'}</button>
      </form>
    );
  } else {
    sadrzaj = (
      <div className="nalog-mreza">
        <div>
          <h3>Rijeke koje pratim</h3>
          <p className="objasnjenje">Označi rijeke za koje želiš obavještenje kad im se promijeni nivo opasnosti.</p>
          <div className="pretplate">
            {STANICE.map(st => (
              <label key={st.sifra} className="stavka">
                <input type="checkbox" checked={profil.pretplate.includes(st.sifra)} disabled={ceka}
                       onChange={() => uradi(() => naPretplatu(st.sifra))} />
                {imeStanice(st)}
              </label>
            ))}
          </div>
        </div>
        <div>
          <h3>Obavještenja {profil.neprocitano > 0 && <span className="brojac">{profil.neprocitano} novo</span>}</h3>
          {profil.obavjestenja.length === 0
            ? <p className="objasnjenje">Još nema obavještenja. Stići će kad se nekoj rijeci koju pratiš promijeni nivo.</p>
            : (
              <ul className="obavjestenja">
                {profil.obavjestenja.map((o, i) => (
                  <li key={i} style={{ borderLeftColor: NIVOI[o.na].boja }}>
                    <span className="malo">{fmtDatumVrijeme(o.vrijeme)}</span><br />{o.poruka}
                  </li>
                ))}
              </ul>
            )}
          {profil.neprocitano > 0 && <button type="button" disabled={ceka} onClick={() => uradi(naProcitano)}>Označi kao pročitano</button>}
        </div>
        <div className="nalog-dno">
          <span className="objasnjenje">Prijavljen si kao <b>{profil.email}</b>.</span>
          <button type="button" id="dugmeOdjava" disabled={ceka} onClick={() => uradi(naOdjavu)}>Odjavi se</button>
          {!potvrdaBrisanja
            ? <button type="button" disabled={ceka} onClick={() => setPotvrdaBrisanja(true)}>Obriši nalog</button>
            : <button type="button" className="opasno" disabled={ceka} onClick={() => uradi(naBrisanje)}>Potvrdi: trajno obriši moj nalog</button>}
          {greska && <span className="lose" role="alert">{greska}</span>}
        </div>
      </div>
    );
  }

  return (
    <section className="kartica" id="nalog">
      <div className="nalog-vrh">
        <h2>{profil ? 'Moj nalog' : 'Nalog'}</h2>
        <button type="button" onClick={zatvori} aria-label="Zatvori nalog">Zatvori</button>
      </div>
      {sadrzaj}
    </section>
  );
}
