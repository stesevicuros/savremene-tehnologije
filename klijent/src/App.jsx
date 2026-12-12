import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { STANICE, NIVOI, INTERVAL_SATI, imeStanice, nadjiStanicu } from '../../api/_lib/konfiguracija.js';
import { ucitajStanje, osvjeziNaServeru, ucitajUPregledacu, nalog, token, sacuvajToken } from './api.js';
import { fmtVrijeme } from './format.js';
import Sazetak from './komponente/Sazetak.jsx';
import ListaRijeka from './komponente/ListaRijeka.jsx';
import Savjeti from './komponente/Savjeti.jsx';
import Mapa from './komponente/Mapa.jsx';
import Brojke from './komponente/Brojke.jsx';
import Grafici from './komponente/Grafici.jsx';
import Tehnicki from './komponente/Tehnicki.jsx';
import Nalog from './komponente/Nalog.jsx';

export default function App() {
  const [stanja, setStanja] = useState({});            // šifra rijeke → posljednje stanje
  const [greske, setGreske] = useState({});            // šifra rijeke → poruka o grešci
  const [status, setStatus] = useState({ uToku: true, tekst: 'Učitavanje podataka…' });
  const [server, setServer] = useState({ dostupan: null, bazaPovezana: false, istorija: [], dnevnik: [] });
  const [lokalniDnevnik, setLokalniDnevnik] = useState([]);   // pozivi koje je pregledač sam poslao (rezervni način)
  const [azurirano, setAzurirano] = useState(null);
  const [izabrana, setIzabrana] = useState(null);
  const [profil, setProfil] = useState(null);
  const [nalogOtvoren, setNalogOtvoren] = useState(false);
  const uToku = useRef(false);
  const brojPokusaja = useRef(0);
  const savjetiRef = useRef(null);

  // Rezervni način: pregledač sam preuzima jednu rijeku direktno sa Open-Meteo.
  const ucitajBezServera = useCallback(async stanica => {
    const dnevnik = [];
    try {
      const stanje = await ucitajUPregledacu(stanica, dnevnik);
      setStanja(p => ({ ...p, [stanica.sifra]: stanje }));
      setGreske(p => ({ ...p, [stanica.sifra]: null }));
      return true;
    } catch (e) {
      setGreske(p => ({ ...p, [stanica.sifra]: String(e.message || e) }));
      return false;
    } finally {
      setLokalniDnevnik(p => [...dnevnik.reverse(), ...p].slice(0, 60));
    }
  }, []);

  // Jedan ciklus: pitaj server šta ima, pa za zastarjele rijeke traži da preuzme nove podatke.
  const ciklus = useCallback(async prisilno => {
    if (uToku.current) return;
    uToku.current = true;
    setStatus({ uToku: true, tekst: 'Učitavanje podataka…' });
    const bezPodataka = new Set(STANICE.map(s => s.sifra));
    let odgovor = null;
    try { odgovor = await ucitajStanje(); } catch { odgovor = null; }

    if (odgovor) {
      setServer({ dostupan: true, bazaPovezana: odgovor.bazaPovezana, istorija: odgovor.istorija, dnevnik: odgovor.dnevnik });
      const pocetna = {};
      for (const s of odgovor.stanice) if (s.stanje) { pocetna[s.sifra] = s.stanje; bezPodataka.delete(s.sifra); }
      setStanja(p => ({ ...p, ...pocetna }));
      const zaOsvjezavanje = prisilno ? STANICE.map(s => s.sifra) : odgovor.zastarjele;
      for (let i = 0; i < zaOsvjezavanje.length; i++) {
        const stanica = nadjiStanicu(zaOsvjezavanje[i]);
        setStatus({ uToku: true, tekst: 'Server preuzima: ' + imeStanice(stanica) + ' (' + (i + 1) + '/' + zaOsvjezavanje.length + ')…' });
        let r = null;
        try { r = await osvjeziNaServeru(stanica.sifra, prisilno); } catch (e) { r = { greska: String(e.message || e) }; }
        if (r.stanje) {
          setStanja(p => ({ ...p, [stanica.sifra]: r.stanje }));
          bezPodataka.delete(stanica.sifra);
        }
        setGreske(p => ({ ...p, [stanica.sifra]: r.greska || null }));
        // server nema podatke za ovu rijeku, ili nije uspio a sačuvani su stariji od 24 h → pregledač ih preuzme sam
        const prestaro = r.stanje && r.greska && Date.now() - Date.parse(r.stanje.azurirano) > 24 * 3600 * 1000;
        if ((!r.stanje || prestaro) && await ucitajBezServera(stanica)) bezPodataka.delete(stanica.sifra);
      }
      if (zaOsvjezavanje.length) {
        try {
          const novo = await ucitajStanje();
          setServer({ dostupan: true, bazaPovezana: novo.bazaPovezana, istorija: novo.istorija, dnevnik: novo.dnevnik });
        } catch { /* ostaje prethodni prikaz */ }
      }
    } else {
      // servera nema (npr. stranica otvorena kao običan fajl): sve radi pregledač
      setServer(p => ({ ...p, dostupan: false }));
      for (let i = 0; i < STANICE.length; i++) {
        setStatus({ uToku: true, tekst: 'Preuzimanje: ' + imeStanice(STANICE[i]) + ' (' + (i + 1) + '/' + STANICE.length + ')…' });
        if (await ucitajBezServera(STANICE[i])) bezPodataka.delete(STANICE[i].sifra);
      }
    }

    setAzurirano(new Date());
    setStatus({ uToku: false, tekst: '' });
    uToku.current = false;
    // ako za neku rijeku nema nikakvih podataka, pokušaj ponovo za 65 s (najviše 3 puta)
    if (bezPodataka.size && brojPokusaja.current < 3) {
      brojPokusaja.current++;
      setTimeout(() => ciklus(false), 65000);
    } else if (!bezPodataka.size) {
      brojPokusaja.current = 0;
    }
  }, [ucitajBezServera]);

  useEffect(() => {
    ciklus(false);
    const tajmer = setInterval(() => ciklus(false), INTERVAL_SATI * 3600 * 1000);
    return () => clearInterval(tajmer);
  }, [ciklus]);

  // ---------- nalog ----------
  const osvjeziProfil = useCallback(async () => {
    if (!token()) return;
    try { setProfil((await nalog('ja')).profil); }
    catch (e) { if (e.status === 401) { sacuvajToken(null); setProfil(null); } }
  }, []);
  useEffect(() => { osvjeziProfil(); }, [osvjeziProfil, azurirano]);

  const prijavi = async (email, lozinka, novaRegistracija) => {
    const r = await nalog(novaRegistracija ? 'registracija' : 'prijava', { email, lozinka });
    sacuvajToken(r.token);
    setProfil(r.profil);
  };
  const odjavi = async () => {
    try { await nalog('odjava'); } catch { /* svejedno brišemo token */ }
    sacuvajToken(null); setProfil(null);
  };
  const obrisiNalog = async () => {
    await nalog('obrisi');
    sacuvajToken(null); setProfil(null);
  };
  const promijeniPretplatu = async sifra => {
    if (!profil) { setNalogOtvoren(true); return; }
    const stare = profil.pretplate;
    const nove = stare.includes(sifra) ? stare.filter(s => s !== sifra) : [...stare, sifra];
    setProfil(p => ({ ...p, pretplate: nove }));                 // izbor se vidi odmah
    try { setProfil((await nalog('pretplate', { pretplate: nove })).profil); }
    catch (e) { setProfil(p => (p ? { ...p, pretplate: stare } : p)); throw e; }   // ako server odbije, vrati staro
  };
  const oznaciProcitano = async () => setProfil((await nalog('procitano')).profil);

  // ---------- izvedeni podaci ----------
  const poredak = useMemo(() => [...STANICE].sort((a, b) =>
    ((stanja[b.sifra] && stanja[b.sifra].procjena.nivo) || 0) - ((stanja[a.sifra] && stanja[a.sifra].procjena.nivo) || 0)), [stanja]);

  useEffect(() => {
    if (izabrana || status.uToku) return;
    const prva = poredak.find(st => stanja[st.sifra]);
    if (prva) setIzabrana(prva.sifra);
  }, [izabrana, status.uToku, poredak, stanja]);

  const izaberi = sifra => {
    if (!stanja[sifra]) return;
    setIzabrana(sifra);
    if (savjetiRef.current) savjetiRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const izabranaStanica = izabrana ? nadjiStanicu(izabrana) : null;
  const izabranoStanje = izabrana ? stanja[izabrana] : null;
  const saGreskom = STANICE.filter(st => greske[st.sifra] && !stanja[st.sifra]);
  const zastarjeliPrikaz = STANICE.filter(st => greske[st.sifra] && stanja[st.sifra]);

  let tekstStatusa = status.tekst;
  if (!status.uToku && azurirano) {
    tekstStatusa = 'Provjereno u ' + fmtVrijeme(azurirano) + ' · sljedeća provjera oko '
      + fmtVrijeme(new Date(azurirano.getTime() + INTERVAL_SATI * 3600 * 1000));
  }

  return (
    <>
      <header>
        <h1>Monitoring rijeka <span>rano upozorenje na poplave · Crna Gora</span></h1>
        <div className="zaglavlje-desno">
          <div id="stanje">{tekstStatusa}</div>
          <button id="dugmeOsvjezi" disabled={status.uToku} onClick={() => ciklus(true)}>Osvježi podatke</button>
          <button id="dugmeNalog" className={nalogOtvoren ? 'aktivno' : ''} onClick={() => setNalogOtvoren(o => !o)}>
            {profil ? 'Moj nalog' : 'Prijava'}
            {profil && profil.neprocitano > 0 && <span className="brojac">{profil.neprocitano}</span>}
          </button>
        </div>
      </header>

      <main>
        {nalogOtvoren && (
          <Nalog profil={profil} server={server} naPrijavu={prijavi} naOdjavu={odjavi} naBrisanje={obrisiNalog}
                 naPretplatu={promijeniPretplatu} naProcitano={oznaciProcitano} zatvori={() => setNalogOtvoren(false)} />
        )}

        <Sazetak stanja={stanja} uToku={status.uToku} />

        {saGreskom.length > 0 && !status.uToku && (
          <div className="greska" role="alert">
            <b>Podaci trenutno nijesu preuzeti za: {saGreskom.map(imeStanice).join(', ')}.</b>{' '}
            Razlog: {greske[saGreskom[0].sifra]}.{' '}
            {brojPokusaja.current < 3 ? 'Aplikacija sama pokušava ponovo za oko minut.' : 'Pokušaj kasnije dugmetom „Osvježi podatke“.'}
          </div>
        )}
        {zastarjeliPrikaz.length > 0 && !status.uToku && (
          <div className="obavijest">
            Za {zastarjeliPrikaz.map(imeStanice).join(', ')} posljednje preuzimanje nije uspjelo, pa su prikazani ranije sačuvani podaci.
          </div>
        )}

        <div className="red">
          <section className="kartica">
            <h2>Rijeke</h2>
            <p className="objasnjenje">Poređane od najvišeg nivoa opasnosti. Klikni na rijeku da vidiš savjete za nju.</p>
            <ListaRijeka poredak={poredak} stanja={stanja} greske={greske} izabrana={izabrana} naIzbor={izaberi} profil={profil} />
          </section>
          <section className="kartica glavna" id="savjeti" ref={savjetiRef}>
            <Savjeti stanica={izabranaStanica} stanje={izabranoStanje} profil={profil} server={server}
                     naPretplatu={promijeniPretplatu} otvoriNalog={() => setNalogOtvoren(true)} />
          </section>
        </div>

        <div className="red">
          <section className="kartica">
            <h2>Mapa</h2>
            <p className="objasnjenje">Svaki krug je jedna mjerna tačka na rijeci, a boja pokazuje nivo opasnosti. Klikni na krug za savjete.</p>
            <Mapa stanja={stanja} izabrana={izabrana} naIzbor={izaberi} />
          </section>
          <section className="kartica" id="detalj">
            <Brojke stanica={izabranaStanica} stanje={izabranoStanje} />
          </section>
        </div>

        <Grafici stanica={izabranaStanica} stanje={izabranoStanje} />

        <Tehnicki stanja={stanja} server={server} lokalniDnevnik={lokalniDnevnik} />
      </main>

      <p className="napomena">
        Podaci su simulacije modela GloFAS, a ne mjerenja sa vodomjera, i ovo nije zvanično upozorenje.
        Zvanična upozorenja izdaje Zavod za hidrometeorologiju i seizmologiju Crne Gore; hitni broj je 112.<br />
        Izvor podataka: <a href="https://open-meteo.com/">Open-Meteo.com</a> (CC BY 4.0), GloFAS / Copernicus Emergency Management Service
        · Projekat iz predmeta Savremene tehnologije
      </p>
    </>
  );
}
