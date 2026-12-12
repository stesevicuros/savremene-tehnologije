// Zajednička podešavanja za server (Vercel funkcije) i za React klijent.

const okruzenje = (globalThis.process && globalThis.process.env) || {};

// Javni izvori podataka (adrese se mogu zamijeniti u testovima)
export const FLOOD_API = okruzenje.FLOOD_API_URL || 'https://flood-api.open-meteo.com/v1/flood';     // protok rijeka
export const WEATHER_API = okruzenje.WEATHER_API_URL || 'https://api.open-meteo.com/v1/forecast';    // padavine

export const REFERENTNI_OD = '1990-10-01';   // 30 hidroloških godina (1. oktobar – 30. septembar)
export const REFERENTNI_DO = '2020-09-30';
export const DANA_UNAZAD = 30;               // koliko proteklih dana čuvamo i prikazujemo
export const DANA_UNAPRIJED = 30;            // koliko dana prognoze čuvamo i prikazujemo
export const HORIZONT_UPOZORENJA = 7;        // za upozorenje gledamo narednih 7 dana
export const PRAG_KISE_MM = 50;              // obilna kiša: mm za jedan dan (podesiv parametar)
export const INTERVAL_SATI = 6;              // podaci stariji od ovoga se ponovo preuzimaju
export const MIN_RAZMAK_MINUTA = 10;         // najkraći razmak između dva ručna osvježavanja iste rijeke

// Mjerne tačke. API sam bira najveću rijeku u krugu od oko 5 km oko zadatih koordinata.
export const STANICE = [
  { sifra: 'BOJ', rijeka: 'Bojana',   mjesto: 'Fraskanjel (Ulcinj)', lat: 41.920, lng: 19.370 },
  { sifra: 'MOR', rijeka: 'Morača',   mjesto: 'Podgorica',           lat: 42.441, lng: 19.259 },
  { sifra: 'ZET', rijeka: 'Zeta',     mjesto: 'Danilovgrad',         lat: 42.554, lng: 19.108 },
  { sifra: 'LBP', rijeka: 'Lim',      mjesto: 'Bijelo Polje',        lat: 43.039, lng: 19.748 },
  { sifra: 'LBE', rijeka: 'Lim',      mjesto: 'Berane',              lat: 42.843, lng: 19.873 },
  { sifra: 'TAR', rijeka: 'Tara',     mjesto: 'Mojkovac',            lat: 42.960, lng: 19.583 },
  { sifra: 'CEH', rijeka: 'Ćehotina', mjesto: 'Pljevlja',            lat: 43.357, lng: 19.358 },
];

export function nadjiStanicu(sifra) {
  return STANICE.find(s => s.sifra === sifra) || null;
}
export function imeStanice(st) {
  return st.rijeka + ' – ' + st.mjesto;
}

// Pet nivoa opasnosti. Boje su provjerene da se razlikuju i kod daltonizma; uz boju uvijek ide i naziv.
export const NIVOI = [
  { naziv: 'Normalno',       boja: '#2a9d5c', tekst: '#ffffff', opis: 'uobičajen protok' },
  { naziv: 'Povišen protok', boja: '#dcab06', tekst: '#1b2733', opis: 'protok viši nego u 90 % dana u godini, ili se očekuje obilna kiša' },
  { naziv: 'Upozorenje',     boja: '#ea580c', tekst: '#ffffff', opis: 'protok koji se javlja u prosjeku jednom u 2 godine' },
  { naziv: 'Visok rizik',    boja: '#be123c', tekst: '#ffffff', opis: 'protok koji se javlja u prosjeku jednom u 5 godina' },
  { naziv: 'Ekstremno',      boja: '#7e22ce', tekst: '#ffffff', opis: 'protok koji se javlja u prosjeku jednom u 20 godina' },
];

// Konkretni savjeti po nivou opasnosti (opšte mjere zaštite od poplava).
export const SAVJETI = [
  [ 'Nije potrebna nikakva mjera. Uslovi uz rijeku su uobičajeni.',
    'Provjerite ponovo ako se najavi jaka kiša ili naglo otopljenje snijega.' ],
  [ 'Pratite stanje jednom dnevno dok se protok ne smiri.',
    'Izbjegavajte kupanje, ribolov iz vode i vožnju čamcem: voda je brža i mutnija nego inače.',
    'Ne ostavljajte čamce, pumpe i opremu na samoj obali.',
    'Poljoprivrednici: odložite radove na najnižim parcelama uz rijeku.' ],
  [ 'Sklonite vozila, stoku i mehanizaciju sa obale i iz plavnog područja.',
    'Podignite vrijedne stvari iz podruma i prizemlja objekata uz rijeku.',
    'Očistite odvode i kanale oko kuće da voda može oticati.',
    'Ne prelazite preko poplavljenih puteva i mostića, ni pješke ni vozilom.',
    'Pripremite dokumenta, ljekove, baterijsku lampu i napunjen telefon.',
    'Pratite obavještenja opštinske službe zaštite i spašavanja.' ],
  [ 'Odmah preselite stoku i mehanizaciju na viši teren.',
    'Zaštitite ulaze u objekte (vreće s pijeskom) i isključite struju u prostorijama koje mogu biti poplavljene.',
    'Pripremite se za moguću evakuaciju: torba sa dokumentima, ljekovima, vodom i toplom odjećom.',
    'Dogovorite se sa ukućanima i komšijama gdje idete ako voda dođe i pomozite starijima.',
    'Ne zadržavajte se na obali, mostovima i nasipima.',
    'Pratite i poštujte uputstva službe zaštite i spašavanja.' ],
  [ 'Postupajte po uputstvima nadležnih službi. Ako se naredi evakuacija, krenite odmah.',
    'Ako ste u opasnosti, pozovite 112.',
    'Napustite podrum i prizemlje: idite na viši sprat ili na viši teren.',
    'Ne ulazite u vodu koja teče, ni pješke ni vozilom.',
    'Isključite struju i gas ako to možete uraditi bezbjedno.',
    'Ne vraćajte se dok nadležni ne potvrde da je bezbjedno.' ],
];
