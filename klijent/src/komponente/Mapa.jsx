import { useEffect, useRef, useState } from 'react';
import { STANICE, NIVOI, imeStanice } from '../../../api/_lib/konfiguracija.js';

function ucitajSkriptu(src) {
  return new Promise(gotovo => {
    const s = document.createElement('script');
    s.src = src; s.onload = () => gotovo(true); s.onerror = () => gotovo(false);
    document.head.appendChild(s);
  });
}

// Mapa mjernih tačaka (Leaflet). Boja kruga je nivo opasnosti, a izabrana rijeka ima tamni obrub.
export default function Mapa({ stanja, izabrana, naIzbor }) {
  const element = useRef(null);
  const mapa = useRef(null);
  const markeri = useRef({});
  const izbor = useRef(naIzbor);
  izbor.current = naIzbor;
  const [spremna, setSpremna] = useState(Boolean(window.L));
  const [nedostupna, setNedostupna] = useState(false);

  // ako biblioteka za mapu nije stigla sa prvog CDN-a, probaj drugi
  useEffect(() => {
    if (window.L) return;
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(css);
    ucitajSkriptu('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js').then(() => {
      if (window.L) setSpremna(true); else setNedostupna(true);
    });
  }, []);

  useEffect(() => {
    if (!spremna || mapa.current || !element.current) return;
    const L = window.L;
    const m = L.map(element.current).setView([42.72, 19.35], 8);
    // Podloge: Esri (rade bez API ključa)
    const esri = ime => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/' + ime + '/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 18, attribution: 'Podloga &copy; Esri',
    });
    const reljef = esri('World_Topo_Map').addTo(m);
    L.control.layers({ 'Reljef i rijeke': reljef, 'Ulice': esri('World_Street_Map'), 'Satelit': esri('World_Imagery') }, null, { collapsed: true }).addTo(m);
    for (const st of STANICE) {
      markeri.current[st.sifra] = L.circleMarker([st.lat, st.lng], { radius: 12, color: '#fff', weight: 2.5, fillColor: '#9aa5b1', fillOpacity: 1 })
        .addTo(m)
        .bindTooltip(imeStanice(st))
        .on('click', () => izbor.current(st.sifra));
    }
    mapa.current = m;
    return () => { m.remove(); mapa.current = null; markeri.current = {}; };
  }, [spremna]);

  useEffect(() => {
    if (!mapa.current) return;
    for (const st of STANICE) {
      const marker = markeri.current[st.sifra];
      if (!marker) continue;
      const stanje = stanja[st.sifra];
      const izabranaOva = izabrana === st.sifra;
      marker.setStyle({
        fillColor: stanje ? NIVOI[stanje.procjena.nivo].boja : '#9aa5b1',
        color: izabranaOva ? '#0f2b46' : '#fff',
        weight: izabranaOva ? 4 : 2.5,
      });
      marker.setTooltipContent(imeStanice(st) + (stanje ? ' – ' + NIVOI[stanje.procjena.nivo].naziv : ''));
      if (izabranaOva) marker.bringToFront();
    }
  }, [stanja, izabrana, spremna]);

  return (
    <div id="mapa" ref={element}>
      {nedostupna && <p className="objasnjenje" style={{ padding: 16 }}>Mapa trenutno nije dostupna. Rijeke možeš izabrati u listi iznad.</p>}
    </div>
  );
}
