# Monitoring rijeka Crne Gore

Demo: https://monitoring-rijeka.vercel.app

Rano upozorenje na poplave: sajt prati protok na sedam mjernih tačaka na šest rijeka (Bojana, Morača, Zeta, Lim, Tara, Ćehotina),
računa nivo opasnosti od 0 do 4 i za svaku rijeku objašnjava šta podaci znače i šta treba uraditi.

Projekat iz predmeta Savremene tehnologije (oblast: Zelena agenda).

## Kako radi

1. **Prikupljanje.** Server poziva dva javna API-ja: Open-Meteo Flood API (dnevni protok rijeke, model GloFAS v4) i
   Open-Meteo Weather Forecast API (dnevne padavine). Funkcije su u `api/_lib/openMeteo.js`.
2. **Obrada.** Iz 30 hidroloških godina podataka računaju se pragovi (Gumbelova raspodjela nad godišnjim maksimumima),
   a zatim se današnji protok i prognoza za 7 dana porede sa pragovima. Funkcije su u `api/_lib/obrada.js`.
3. **Monitoring.** Server čuva stanje svake rijeke u bazi, bilježi svaku promjenu nivoa i šalje obavještenje korisnicima
   koji prate tu rijeku (`api/_lib/monitoring.js`). Podaci se osvježavaju jednom dnevno sami (Vercel cron) i kad neko otvori
   sajt, a podaci su stariji od 6 sati.
4. **Prikaz.** React stranica: sažetak, lista rijeka, savjeti, mapa, brojke, grafici i tehnički detalji.

## Tehnologije

| Dio | Tehnologija |
|---|---|
| Frontend | React 19 (izvorni kod u `klijent/src`, gotov paket u `public/app.js`), Leaflet za mapu, grafici u SVG-u |
| Backend | Node.js funkcije na Vercelu (folder `api/`), bez dodatnih biblioteka |
| Baza | Upstash Redis preko REST API-ja (`api/_lib/baza.js`) |
| Nalozi | lozinke kao scrypt heš, sesije preko nasumičnog tokena (`api/_lib/nalozi.js`) |
| Testovi | `node --test` (folder `testovi/`) |

## Struktura

```
api/            funkcije servera: stanje, osvjezi, cron, istorija, nalog
api/_lib/       zajednički kod: konfiguracija, openMeteo, obrada, monitoring, baza, nalozi
klijent/        React izvorni kod i skripta koja pravi public/app.js
public/         ono što Vercel služi posjetiocima: index.html, app.js, stil.css
testovi/        testovi obrade i cijelog backenda (sa lažnim API-jem i lažnom bazom)
lokalno.mjs     pokretanje na svom računaru bez Vercela
objavi.bat      objava na Vercel jednim klikom
```

## Objava na Vercel

1. Dupli klik na `objavi.bat` (ili u ovom folderu pokreni `vercel --prod --yes`).
2. Poveži bazu: na vercel.com otvori projekat → **Storage** → **Create Database** → **Upstash for Redis** → besplatni plan →
   **Connect** na ovaj projekat. Vercel sam doda promjenljive `KV_REST_API_URL` i `KV_REST_API_TOKEN`.
3. Još jednom pokreni `objavi.bat`, da sajt počne da koristi bazu.

Bez baze sajt i dalje prikazuje podatke, ali nalozi, istorija i obavještenja ne rade.

## Pokretanje na svom računaru

```
node lokalno.mjs        →  http://localhost:3000
npm test                →  pokreće sve testove
```

Za lokalni rad sa bazom napravi fajl `.env.local` sa `KV_REST_API_URL=...` i `KV_REST_API_TOKEN=...`.

Poslije izmjene React koda:

```
cd klijent
npm install             (samo prvi put)
npm run napravi         →  pravi novi public/app.js
```

## Napomene

- Podaci su simulacije modela GloFAS (mreža oko 5 km), a ne mjerenja sa vodomjera. Ovo nije zvanično upozorenje;
  zvanična upozorenja izdaje Zavod za hidrometeorologiju i seizmologiju Crne Gore.
- Savjeti po nivoima su opšte mjere zaštite od poplava.
- Izvor podataka: Open-Meteo.com (CC BY 4.0), GloFAS / Copernicus Emergency Management Service.
