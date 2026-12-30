// Marcas y modelos del mercado argentino (0 km y usados), para sugerir al
// cargar y para cruzar compradores con autos por MODELO BASE (sin la version).
// Si falta alguna, igual se puede escribir a mano.

const AUTOS = {
  Toyota: 'Corolla|Corolla Cross|Etios|Yaris|Yaris Cross|Hilux|SW4|RAV4|Camry|Prius|C-HR|Land Cruiser|Land Cruiser Prado|86|GR86|GR Yaris|GR Corolla|Supra|Innova|Hiace|Avensis|Corona|Celica|4Runner|Tacoma|Tundra|Fortuner|bZ4X',
  Volkswagen: 'Gol|Gol Trend|Voyage|Fox|Suran|CrossFox|Polo|Polo Classic|Virtus|Vento|Bora|Golf|Jetta|Up|T-Cross|Taos|Tiguan|Tiguan Allspace|Nivus|Tera|Amarok|Saveiro|Passat|CC|Scirocco|Touareg|Sharan|Senda|Pointer|Caddy|Transporter|Multivan|Crafter|Beetle|New Beetle|Escarabajo|Quantum|Santana|Carat|Teramont|Atlas|ID.3|ID.4|ID.Buzz|Kombi|Delivery|Constellation|Worker',
  Chevrolet: 'Onix|Onix Plus|Prisma|Cruze|Tracker|Spin|S10|Equinox|Trailblazer|Montana|Corsa|Corsa Classic|Classic|Agile|Celta|Aveo|Sonic|Cobalt|Vectra|Astra|Meriva|Zafira|Captiva|Camaro|Silverado|Blazer|Malibu|Tahoe|Suburban|D-20|C-10|Chevette|Monza|Corvette|Bolt|Volt|Cavalier|Joy|Spark|N300',
  Ford: 'Ka|Ka+|Fiesta|Focus|Mondeo|EcoSport|Territory|Kuga|Escape|Bronco|Bronco Sport|Maverick|Ranger|F-100|F-150|Mustang|Mustang Mach-E|Explorer|Expedition|Edge|Everest|Transit|Courier|Escort|Sierra|Falcon|Taunus|Galaxy|S-Max|Puma|Fairlane|Orion',
  Fiat: 'Cronos|Argo|Mobi|Uno|Palio|Siena|Grand Siena|Punto|Linea|Strada|Toro|Fiorino|Qubo|Doblo|Ducato|Scudo|Idea|Stilo|Bravo|500|500X|500e|600|Pulse|Fastback|Titano|147|128|Duna|Regatta|Tipo|Tempra|Marea|Spazio|Brava|Elba',
  Renault: 'Sandero|Stepway|Logan|Kwid|Duster|Oroch|Captur|Koleos|Kangoo|Master|Trafic|Alaskan|Niagara|Clio|Symbol|Megane|Fluence|Scenic|Laguna|Kardian|Arkana|Boreal|Twingo|Zoe|R4|R5|R6|R9|R11|R12|R18|R19|R21|Fuego|Express|Torino|Latitude',
  Peugeot: '208|2008|308|3008|408|5008|508|206|207|306|307|405|406|407|504|505|106|Partner|Expert|Boxer|Landtrek|Rifter|RCZ|Traveller|e-208|e-2008',
  'Citroën': 'C3|C3 Aircross|C3 Picasso|C4|C4 Cactus|C4 Lounge|C4 Picasso|C4 Grand Picasso|C5|C5 Aircross|C-Elysée|Xsara|Xsara Picasso|Berlingo|Jumpy|Jumper|Saxo|Basalt|Aircross|3CV|Mehari|ZX|Xantia|Spacetourer|ë-C3',
  Nissan: 'Versa|March|Sentra|Kicks|X-Trail|Frontier|Note|Tiida|Leaf|Murano|Pathfinder|Patrol|370Z|Juke|Qashqai|Navara|Almera|Primera|Terrano|NP300|Pick-Up',
  Honda: 'Civic|City|Fit|HR-V|WR-V|CR-V|ZR-V|Accord|Pilot|Odyssey|Legend|Prelude|CR-Z|e:N1',
  Hyundai: 'HB20|Accent|Elantra|i10|Grand i10|i20|i30|Tucson|Santa Fe|Creta|Kona|Venue|Veloster|H-1|H100|Ioniq|Ioniq 5|Sonata|Atos|Matrix|Getz|Galloper|Staria|Palisade|Inster',
  Kia: 'Rio|Picanto|Cerato|Soul|Sportage|Sorento|Seltos|Carnival|Stonic|K2500|K3|Niro|EV5|EV6|EV9|Carens|Mohave|Optima|Sonet|Pregio|Besta',
  Jeep: 'Renegade|Compass|Commander|Cherokee|Grand Cherokee|Wrangler|Gladiator|Patriot|Liberty|Avenger',
  RAM: '700|1000|1500|2500|Rampage|Dakota|ProMaster',
  Dodge: 'Journey|Durango|Challenger|Charger|Caliber|Neon|Dakota|Polara|Coronado|GTX|Ram',
  Chrysler: 'PT Cruiser|Town & Country|300C|Sebring|Neon|Grand Caravan|Caravan|Voyager|Pacifica',
  Mitsubishi: 'L200|Outlander|ASX|Eclipse Cross|Montero|Pajero|Lancer|Galant|Space Wagon|Nativa|Mirage|Colt|Triton|Xpander',
  Suzuki: 'Swift|Vitara|Grand Vitara|Jimny|S-Cross|Fun|Baleno|Celerio|Alto|SX4|Ignis|Ertiga|Dzire|Fronx|Samurai',
  Subaru: 'Forester|XV|Crosstrek|Outback|Impreza|WRX|Legacy|BRZ|Evoltis',
  Mazda: '2|3|6|Mazda2|Mazda3|Mazda6|CX-3|CX-30|CX-5|CX-50|CX-9|CX-90|MX-5|BT-50|626|323|RX-8',
  Audi: 'A1|A3|A4|A5|A6|A7|A8|Q2|Q3|Q5|Q7|Q8|TT|R8|e-tron|Q4 e-tron|Q8 e-tron|RS3|RS4|RS5|RS6|S3|S4',
  BMW: 'Serie 1|Serie 2|Serie 3|Serie 4|Serie 5|Serie 6|Serie 7|Serie 8|X1|X2|X3|X4|X5|X6|X7|XM|Z4|M2|M3|M4|M5|i3|i4|i5|i7|iX|iX1|iX3|116i|118i|120i|125i|218i|220i|318i|320i|320d|325i|328i|330i|335i|420i|520i|530i|540i',
  'Mercedes-Benz': 'Clase A|Clase B|Clase C|Clase E|Clase S|Clase G|Clase V|Clase X|CLA|CLS|GLA|GLB|GLC|GLE|GLS|GLK|ML|SLK|SLC|SL|AMG GT|Sprinter|Vito|Accelo|Atego|Actros|Axor|EQA|EQB|EQC|EQE|EQS|A200|A250|B200|C180|C200|C250|C300|E250|E300|E350',
  MINI: 'Cooper|Cooper S|Countryman|Clubman|Paceman|John Cooper Works|Aceman',
  Porsche: '911|Cayenne|Macan|Panamera|Boxster|Cayman|718|Taycan',
  Volvo: 'XC40|XC60|XC90|S40|S60|S80|S90|V40|V60|C30|C40|EX30|EX40|EX90',
  'Land Rover': 'Range Rover|Range Rover Sport|Range Rover Evoque|Range Rover Velar|Discovery|Discovery Sport|Defender|Freelander',
  Jaguar: 'XE|XF|XJ|F-Pace|E-Pace|I-Pace|F-Type',
  Lexus: 'UX|NX|RX|ES|IS|LX|GX|LS|RC|LC|LBX|TX',
  'Alfa Romeo': 'Giulia|Stelvio|Giulietta|MiTo|Tonale|Junior|145|146|147|155|156|159|166|Brera|Spider|GT',
  DS: 'DS3|DS3 Crossback|DS4|DS5|DS7|DS7 Crossback|DS9',
  Seat: 'Ibiza|León|Toledo|Córdoba|Altea|Arona|Arosa|Ateca|Tarraco|Alhambra',
  Cupra: 'Formentor|León|Born|Ateca|Terramar|Tavascan',
  Skoda: 'Fabia|Octavia|Superb|Kodiaq|Karoq|Kamiq|Yeti|Rapid',
  Opel: 'Corsa|Astra|Vectra|Zafira|Meriva|Mokka|Insignia|Combo',
  Isuzu: 'D-Max|MU-X|Trooper|Amigo|Rodeo|Pick-Up',
  Daihatsu: 'Terios|Feroza|Cuore|Charade|Sirion|Applause|Rocky|Move|Delta',
  SsangYong: 'Musso|Musso Grand|Actyon|Rexton|Kyron|Korando|Tivoli|Torres|Stavic',
  Daewoo: 'Matiz|Tico|Lanos|Nubira|Leganza|Espero|Cielo|Racer|Damas|Labo',
  Lada: 'Niva|Samara|Laika|2107|Kalina|Granta|Vesta|Priora',
  Rover: '200|214|216|416|420|620|75|25|Mini',
  Saab: '9-3|9-5|900|9000',
  Tesla: 'Model 3|Model Y|Model S|Model X|Cybertruck',
  smart: 'Fortwo|Forfour|#1|#3',
  IKA: 'Torino|Rambler|Estanciera|Gladiator|Bergantín|Carabela',
  Infiniti: 'Q50|QX50|QX60|QX80',
  Cadillac: 'Escalade|CTS|SRX|XT5|Lyriq',
  Hummer: 'H1|H2|H3',
  Maserati: 'Ghibli|Levante|Quattroporte|Grecale|MC20|GranTurismo',
  Ferrari: 'Roma|Portofino|296|F8|812|SF90|Purosangue|California|458|488',
  Lamborghini: 'Urus|Huracán|Revuelto|Aventador',
  Bentley: 'Bentayga|Continental|Flying Spur',
  'Rolls-Royce': 'Ghost|Phantom|Cullinan|Wraith|Spectre',
  'Aston Martin': 'DB11|DB12|Vantage|DBX',
  McLaren: '720S|750S|Artura|GT',
  Polestar: '2|3|4',
  Abarth: '595|695|500e',
  Mahindra: 'Scorpio|XUV500|XUV700|Pik-Up|Thar',
  Tata: 'Xenon|Safari|Nexon',
  Proton: 'Persona|Saga|X50|X70',
  Piaggio: 'Porter',
  'Asia Motors': 'Towner|Topic|Rocsta',
  Agrale: 'Marruá|Furgovan|8700|10000|13000|14000',
  Iveco: 'Daily|Tector|Stralis|Eurocargo|Trakker|Cursor|S-Way|Hi-Way',
  Scania: 'R|P|G|S|112|113|114|124',
  'Sero Electric': 'Cabina|Urban|Sedán',
  // Marcas chinas
  BYD: 'Dolphin|Dolphin Mini|Seal|Seal U|Seagull|Yuan Plus|Atto 2|Atto 3|Song Plus|Song Pro|Tang|Han|Shark|Sealion 6|Sealion 7|King|Qin|Destroyer 05|Frigate 07',
  BAIC: 'X35|X55|BJ30|BJ40|BJ60|EU5|D20|X25|X65|Senova|U5 Plus',
  Chery: 'Tiggo 2|Tiggo 2 Pro|Tiggo 3|Tiggo 4|Tiggo 4 Pro|Tiggo 5|Tiggo 7|Tiggo 7 Pro|Tiggo 8|Tiggo 8 Pro|Arrizo 5|QQ|Fulwin|Face|Skin|Tiggo',
  Haval: 'H6|H6 GT|Jolion|H2|H9|Dargo',
  GWM: 'Poer|Wingle|Hover|Cannon|Ora 03|Tank 300|Tank 500',
  Tank: '300|500',
  JAC: 'S2|S3|S4|S5|S7|T6|T8|T9|J2|J3|J4|J5|J6|Refine|E-JS1|E-JS4|E-J7|Sunray|X200',
  JMC: 'Vigus|N800|Grand Avenue|Touring',
  JMEV: 'Easy 3|Elight',
  Changan: 'CS15|CS35|CS35 Plus|CS55|CS55 Plus|CS75|UNI-T|UNI-K|Hunter|Alsvin|Lumin|Deepal S07',
  DFSK: '580|Glory 500|Glory 580|C31|C35|K01|K07|Fengon 5|Seres 3|E5',
  Dongfeng: 'Rich 6|Rich 7|AX7|Mage|Shine|Box|Nammi|Forthing T5|S50|Huge',
  Geely: 'Coolray|Emgrand|EX2|EX5|Geometry C|Okavango|GX3|Azkarra|Starray|Monjaro|Cityray',
  MG: 'ZS|ZS EV|HS|MG3|MG4|MG5|MG6|RX5|One|Marvel R|Cyberster',
  KYC: 'Mamut|V7',
  Kaiyi: 'X3 Pro|X7|E5|Kunlun',
  Jetour: 'X70|X90|Dashing|T1|T2',
  Omoda: 'C5|E5|5|7',
  Jaecoo: 'J7|7|6|8',
  Leapmotor: 'T03|C10|C11|C16|B05|B10',
  Foton: 'Tunland|Tunland G7|Tunland V9|View|Gratour|Aumark|Ollin|Toano|Wonder|Midi',
  Shineray: 'T30|T32|X30|SWM G01|SWM G05',
  SWM: 'G01|G03|G05',
  Lifan: '320|520|620|X50|X60|X70|Foison|Myway',
  Zotye: 'T600|Z100|Z300|Nomada',
  Hafei: 'Lobo|Ruiyi|Towner',
  Exeed: 'TXL|VX|RX|LX',
  Zeekr: '001|X|7X|009',
  GAC: 'GS3|GS4|GS8|Emkoo|Aion Y|Aion V',
  Hongqi: 'H5|H9|HS5|HS7|E-HS9',
  Maxus: 'T60|T90|G10|V80|Deliver 9|eDeliver 3',
  Wuling: 'Air EV|Bingo|Hongguang Mini EV',
  Xpeng: 'G6|G9|P7|X9',
  Neta: 'V|U|Aya|X',
  Riddara: 'RD6',
};

const MOTOS = {
  Honda: 'Wave|Wave 110|Biz|CB 125|CB 190R|CB 250 Twister|Twister|CB 300F|CB 500|CB 650R|CBR|CG 150|CG 160|Titan|XR 150L|XR 190L|XR 250 Tornado|Tornado|XRE 300|Sahara 300|Falcon|Elite|Navi|PCX|ADV|Africa Twin|NC 750X|Transalp|Rebel|GLH|Cargo|Forza|CRF|Shadow',
  Yamaha: 'YBR 125|YBR 250|FZ|FZ-S|FZ25|FZ16|XTZ 125|XTZ 150|XTZ 250|Ténéré|MT-03|MT-07|MT-09|MT-15|R3|R15|R1|R6|Crypton|NMax|XMax|Ray|Fascino|Tracer|SZ-RR|YZ|WR|Blaster|Raptor',
  Motomel: 'Blitz|B110|Skua|Skua 150|Skua 250|CG 150|S2|Strato|Sirius|Max|Dakar|Victory|Cappa|Custom|Motard|DLX|Eco|Go|CX 150',
  Gilera: 'Smash|Smash 110|VC|Sahel|AKT|YL 150|SMX|GLA|Stork|Frontier|Futura|QM|EC|Runner|Fuoco|Nexus',
  Keller: 'Stratus|Miracle|Quasar|KN|Crono|Delta|Fenix|Jet|Polo|Kiwi|Halley',
  Corven: 'Energy|Hunter|Triax|Mirage|TXR|Expert|Indiana|Terrain|DXR|Milano',
  Zanella: 'ZB|Due|RX|ZR|Sapucai|Styler|Ceccato|Patagonian Eagle|Exclusive|Hot|Tito|FX|RZ|Madness|ZT',
  Bajaj: 'Rouser|Dominar|Boxer|Pulsar|Avenger|NS 200|RS 200|Discover|Platina',
  Benelli: 'TNT|TRK|TRK 251|TRK 502|Leoncino|Imperiale|302S|502C|180S|BN|Tornado',
  Kawasaki: 'Ninja|Z400|Z650|Z900|Z1000|Z1100|Versys|KLR 650|KLX|Vulcan|ZX-6R|ZX-10R|Eliminator|W800',
  Suzuki: 'GN 125|EN 125|AX 100|GSX|Gixxer|V-Strom|Hayabusa|DR|Address|Burgman|GSX-R|SV650',
  KTM: 'Duke|RC|Adventure|EXC|SX|Freeride|390 Duke|200 Duke|250 Duke|790 Duke|890 Adventure|1290',
  'Royal Enfield': 'Classic 350|Meteor 350|Hunter 350|Himalayan|Interceptor 650|Continental GT|Scram 411|Bullet|Super Meteor',
  'Harley-Davidson': 'Sportster|Iron 883|Forty-Eight|Fat Boy|Street Glide|Road Glide|Softail|Pan America|Nightster|Street Bob|Low Rider|Heritage|Breakout',
  BMW: 'G 310 R|G 310 GS|F 750 GS|F 800 GS|F 850 GS|F 900 R|R 1250 GS|R 1300 GS|S 1000 RR|R nineT|C 400|K 1600',
  Ducati: 'Monster|Scrambler|Multistrada|Panigale|Diavel|Hypermotard|DesertX|Streetfighter',
  Triumph: 'Tiger|Bonneville|Street Triple|Speed Triple|Trident|Scrambler|Rocket 3|Speed 400',
  Kymco: 'Agility|People|Like|Downtown|AK 550|X-Town|Super 8|Dink',
  Beta: 'Motard|Tempo|BK|RR|Xtrainer|Alp',
  Voge: '300R|300 Rally|500DS|525DSX|650DS|900DSX',
  CFMoto: '300NK|450SR|450MT|650NK|650MT|800MT',
  Hero: 'Hunk|Ignitor|Dash|Xpulse|Splendor|Glamour',
  TVS: 'Apache|Ntorq|Raider|Rockz|Star',
  Mondial: 'HD|LD|TD|RD|Max|FD|KS',
  Guerrero: 'GMX|GTL|G110|Trip|Day|Flash|GXL',
  Siambretta: 'Lambretta|Dalia',
  Brava: 'Altino|Nevada|Centaurus|Pegasus',
  Okinoi: 'Box|Freedom|Thunder',
  Jawa: '350|42|Perak',
  Vespa: 'Primavera|Sprint|GTS|LX',
  Piaggio: 'Liberty|Beverly|Medley|MP3|Zip',
  Aprilia: 'RS|Tuono|Tuareg|SR|SXR',
  Husqvarna: 'Svartpilen|Vitpilen|TE|FE',
  'Moto Guzzi': 'V7|V85 TT|Stelvio',
  SYM: 'Symphony|Jet|Fiddle',
  Zontes: 'T310|G1|ZT350',
  Kove: '450 Rally|800X',
  'QJ Motor': 'SRK|SRV|SRT',
  Hyosung: 'GT|GV|Aquila',
  'MV Agusta': 'Brutale|Dragster|F3|Turismo Veloce',
};

// Sobrenombres frecuentes -> marca
const ALIAS = {
  vw: 'Volkswagen', volks: 'Volkswagen', wolkswagen: 'Volkswagen', volkwagen: 'Volkswagen',
  chevy: 'Chevrolet', chevrolet: 'Chevrolet', gm: 'Chevrolet',
  mercedes: 'Mercedes-Benz', mercedesbenz: 'Mercedes-Benz', mb: 'Mercedes-Benz', benz: 'Mercedes-Benz',
  citroen: 'Citroën', mini: 'MINI', smart: 'smart',
  greatwall: 'GWM', gwm: 'GWM', ram: 'RAM', dodgeram: 'RAM',
  rangerover: 'Land Rover', landrover: 'Land Rover',
  harley: 'Harley-Davidson', harleydavidson: 'Harley-Davidson', royal: 'Royal Enfield', royalenfield: 'Royal Enfield',
  kgm: 'SsangYong', ssangyong: 'SsangYong', alfa: 'Alfa Romeo', alfaromeo: 'Alfa Romeo',
  cf: 'CFMoto', cfmoto: 'CFMoto', qj: 'QJ Motor', motoguzzi: 'Moto Guzzi', mvagusta: 'MV Agusta',
  ds: 'DS', ika: 'IKA', baic: 'BAIC', byd: 'BYD', jac: 'JAC', mg: 'MG', dfsk: 'DFSK', ktm: 'KTM', tvs: 'TVS', sym: 'SYM',
};

// Cada texto se resuelve una sola vez: el cruce de clientes y autos pregunta lo mismo miles de veces
const recordar = (fn, claveDe = a => a) => {
  const hechos = new Map();
  return (a, b) => {
    const k = claveDe(a, b);
    if (hechos.has(k)) return hechos.get(k);
    if (hechos.size > 20000) hechos.clear();
    const r = fn(a, b);
    hechos.set(k, r);
    return r;
  };
};
const losDos = (a, b) => `${a ?? ''}\n${b ?? ''}`;

// Clave de comparacion: sin acentos, mayusculas, espacios ni guiones ("C-HR" = "chr", "CX 5" = "cx5")
export const clave = recordar(s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9+]/g, ''));
const lista = s => s.split('|');

const TODAS = [...new Set([...Object.keys(AUTOS), ...Object.keys(MOTOS)])].sort((a, b) => a.localeCompare(b, 'es'));
const POR_CLAVE = Object.fromEntries(TODAS.map(m => [clave(m), m]));

export function marcasSugeridas(tipo) {
  const base = tipo === 'moto' ? Object.keys(MOTOS) : Object.keys(AUTOS);
  return [...new Set([...base.sort((a, b) => a.localeCompare(b, 'es')), ...TODAS])];
}

// "vw" -> "Volkswagen", "TOYOTA" -> "Toyota"; si no la conoce, devuelve lo escrito
export const marcaCanonica = recordar(texto => {
  const k = clave(texto);
  if (!k) return '';
  return ALIAS[k] || POR_CLAVE[k] || String(texto).trim();
});
export const marcaConocida = texto => !!(ALIAS[clave(texto)] || POR_CLAVE[clave(texto)]);

export function modelosDe(marca, tipo) {
  const m = marcaCanonica(marca);
  const autos = AUTOS[m] ? lista(AUTOS[m]) : [];
  const motos = MOTOS[m] ? lista(MOTOS[m]) : [];
  return tipo === 'moto' ? [...motos, ...autos] : [...autos, ...motos];
}

// Palabras originales del texto, para poder devolver el resto (la version) tal como se escribio
const palabras = t => String(t || '').trim().split(/\s+/).filter(Boolean);

// Busca la marca al principio de un texto: "Toyota Corolla XEI" -> { marca: 'Toyota', resto: 'Corolla XEI' }
export function marcaEnTexto(texto) {
  const p = palabras(texto);
  for (let n = Math.min(3, p.length); n >= 1; n--) {
    const k = clave(p.slice(0, n).join(' '));
    const m = ALIAS[k] || POR_CLAVE[k];
    if (m) return { marca: m, resto: p.slice(n).join(' ') };
  }
  return null;
}

// Dos nombres del MISMO vehiculo: se guardan y comparan con el nombre de la derecha
const MODELO_ALIAS = {
  Honda: { 'CB 250 Twister': 'Twister', 'XR 250 Tornado': 'Tornado', 'Wave 110': 'Wave' },
  Gilera: { 'Smash 110': 'Smash' },
  DFSK: { 580: 'Glory 580' },
  MINI: { 'Cooper S': 'Cooper' },
  Chevrolet: { Classic: 'Corsa Classic' },
  Yamaha: { 'FZ-S': 'FZ' },
  Mazda: { Mazda2: '2', Mazda3: '3', Mazda6: '6' },
  Nissan: { NP300: 'Frontier' },
};
// Nombres de familia: "Tiggo" (sin numero) abarca cualquier Tiggo
const FAMILIAS = {
  Chery: ['Tiggo'], Motomel: ['Skua'], KTM: ['Duke', 'Adventure'], Benelli: ['TRK'], Suzuki: ['GSX'],
};
// Series y clases: "Serie 3" abarca al 320i y al 330i, "Clase C" al C200 y "Dodge Ram" a la 1500 y la 2500
const SERIES = {
  BMW: [/^serie([1-8])$/, /^m?([1-8])\d\d[a-z]*$/],
  'Mercedes-Benz': [/^clase([a-z])$/, /^([a-z])\d{2,3}[a-z]*$/],
  RAM: [/^ram()$/, /^(?:1500|2500|3500)()$/],
};
export const esFamilia = (marca, a, b) => {
  const canon = marcaCanonica(marca);
  const w = t => String(t || '').toLowerCase().split(/[\s-]+/).filter(Boolean);
  const porNombre = (FAMILIAS[canon] || []).some(f => {
    const kf = clave(f);
    return [a, b].some(x => clave(x) === kf) && [a, b].every(x => w(x).some(p => clave(p) === kf));
  });
  if (porNombre || !SERIES[canon]) return porNombre;
  const [serie, modelo] = SERIES[canon];
  return [[clave(a), clave(b)], [clave(b), clave(a)]].some(([x, y]) => {
    const [fam, mod] = [x.match(serie), y.match(modelo)];
    // "320" a secas abarca al 320i y al 320d
    return (fam && mod && fam[1] === mod[1]) || (modelo.test(x) && /\d$/.test(x) && x !== y && y.startsWith(x) && /^[a-z]+$/.test(y.slice(x.length)));
  });
};
// Palabras que suelen ser version aunque exista un modelo con ese nombre
const NO_ES_MODELO = new Set(['max', 'go', 'eco', 'custom', 'sport', 'classic', 'plus', 'pro', 'gt', 'way']);
// Lo mismo, pero solo atras de ese modelo: la Kangoo Express es una Kangoo (la Renault Express es otra)
const ES_VERSION = { Renault: { Kangoo: ['Express'] }, Chevrolet: { Prisma: ['Joy'] } };
// Como abrevia la gente: Renault "19" es el R19, BMW "3" la Serie 3, "Trend" el Gol Trend
const PREFIJO = { Renault: 'R', BMW: 'Serie ', 'Mercedes-Benz': 'Clase ', Volkswagen: 'Gol ', 'Land Rover': 'Range Rover ', Tesla: 'Model ' };
// Lo que se escribe adelante del modelo: "Nueva Ranger", "250 Twister"
const ADELANTE = /^(nuev[oa]|new|el|la|un|una|\d+([.,]\d+)?)$/i;

const conClave = modelos => modelos.map(modelo => ({ modelo, k: clave(modelo) }));
const modelosEn = { autos: recordar(m => conClave(AUTOS[m] ? lista(AUTOS[m]) : [])), motos: recordar(m => conClave(MOTOS[m] ? lista(MOTOS[m]) : [])) };
const todosDe = recordar(m => [...modelosEn.autos(m), ...modelosEn.motos(m)]);
// Modelo conocido mas largo que coincide con las palabras que siguen a la palabra "desde"
function buscarModelo(modelos, p, desde) {
  let mejor = null;
  for (const { modelo, k } of modelos) {
    let acum = '';
    for (let n = desde + 1; n <= p.length; n++) {
      acum += clave(p[n - 1]);
      if (acum === k) {
        if (!mejor || k.length > mejor.k.length) mejor = { modelo, n, k };
        break;
      }
      if (!k.startsWith(acum)) break;
    }
  }
  return mejor;
}
function leerModelo(canon, p) {
  let mejor = buscarModelo(todosDe(canon), p, 0);
  if (!mejor) return null;
  // "Hilux SW4" es una SW4, "S10 Trailblazer" es una Trailblazer: si lo que sigue es otro modelo, manda ese
  const otro = mejor.n < p.length ? buscarModelo(todosDe(canon), p, mejor.n) : null;
  if (otro && otro.k.length >= 3 && !NO_ES_MODELO.has(otro.k) && !/^\d+$/.test(otro.k) && !ES_VERSION[canon]?.[mejor.modelo]?.includes(otro.modelo)) mejor = otro;
  return { modelo: MODELO_ALIAS[canon]?.[mejor.modelo] || mejor.modelo, version: p.slice(mejor.n).join(' '), conocido: true };
}
// Separa modelo base y version usando la lista de modelos de la marca.
// "Corolla XEI 2.0 CVT" -> { modelo: 'Corolla', version: 'XEI 2.0 CVT', conocido: true }
// "Corolla Cross XEI"   -> { modelo: 'Corolla Cross', version: 'XEI', conocido: true }
export const separarModelo = recordar((marca, texto) => {
  const p = palabras(texto);
  if (!p.length) return Object.freeze({ modelo: '', version: '', conocido: false });
  const canon = marcaCanonica(marca);
  let r = leerModelo(canon, p);
  if (!r && canon) {
    const dentro = marcaEnTexto(texto); // la marca repetida en el modelo: "Toyota Hilux"
    if (dentro?.marca === canon && dentro.resto) return separarModelo(marca, dentro.resto);
    for (const antes of [canon, PREFIJO[canon]]) if (antes && !r) r = leerModelo(canon, [antes + p[0], ...p.slice(1)]);
    if (!r && p.length > 1 && ADELANTE.test(p[0])) {
      r = leerModelo(canon, p.slice(1));
      if (r && /\d/.test(p[0])) r.version = `${p[0]} ${r.version}`.trim();
    }
    if (!r && /[a-z]\+/i.test(texto)) return separarModelo(marca, texto.replace(/\+/g, ' Plus ')); // "Onix+"
  }
  return Object.freeze(r || { modelo: p[0], version: p.slice(1).join(' '), conocido: false });
}, losDos);

// Marca deducida del modelo cuando no se cargo ("Gol Trend" -> Volkswagen). Solo si es una sola marca
// (si es un auto y tambien una moto, vale la del tipo que se pide; sin tipo, la del auto).
export const marcaPorModelo = recordar((texto, tipo) => {
  const p = palabras(texto);
  if (!p.length || clave(p[0]).length < 2) return '';
  const con = (base, modelos) => Object.keys(base).filter(m => buscarModelo(modelos(m), p, 0));
  const autos = con(AUTOS, modelosEn.autos);
  const motos = con(MOTOS, modelosEn.motos);
  const orden = tipo === 'moto' ? [motos, autos] : [autos, motos];
  const cuales = orden[0].length ? orden[0] : orden[1];
  return cuales.length === 1 ? cuales[0] : '';
}, losDos);

// ---------------------------------------------------------------------
// Errores de tipeo: una letra de mas, de menos, cambiada o dos dadas vuelta. Solo cuando lo escrito no existe
// y se parece a uno solo ("Corola" es Corolla; "Goll" puede ser Gol o Golf: no se adivina).
// ---------------------------------------------------------------------
function aUnaLetra(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
const soloLetras = k => k.length >= 4 && !/[\d+]/.test(k);
const sinRepetir = k => k.replace(/(.)\1+/g, '$1');
// De los que estan a una letra, primero los que solo tienen una letra repetida de mas o de menos ("Corola": Corolla y no Corona)
function elParecido(k, opciones) {
  const cerca = opciones.filter(o => aUnaLetra(k, o.k));
  const dobles = cerca.filter(o => sinRepetir(o.k) === sinRepetir(k));
  const u = [...new Map((dobles.length ? dobles : cerca).map(o => [o.da, o])).values()];
  return u.length === 1 && soloLetras(u[0].k) ? u[0].da : '';
}
const esModelo = texto => { const p = palabras(texto); return TODAS.some(m => buscarModelo(todosDe(m), p, 0)); };
const NOMBRES_MARCA = [...Object.entries(ALIAS), ...Object.entries(POR_CLAVE)].filter(([k]) => k.length > 4).map(([k, da]) => ({ k, da }));
// "Peugot" -> Peugeot. '' si la marca existe, si no se parece a ninguna o si es un modelo ("Bravo")
export const marcaParecida = recordar(texto => {
  const k = clave(texto);
  return k.length < 5 || !soloLetras(k) || marcaConocida(texto) || esModelo(texto) ? '' : elParecido(k, NOMBRES_MARCA);
});
// "Corola XEI" -> "Corolla XEI", "Gol Tren" -> "Gol Trend". '' si esta bien escrito o si no se parece a uno solo
export const modeloParecido = recordar((marca, texto) => {
  const canon = marcaCanonica(marca);
  const leido = canon && separarModelo(canon, texto);
  if (!leido || (leido.conocido && !leido.version)) return '';
  const p = palabras(texto);
  // "Clase A" y "Clase C", o "HR-V" y "CR-V", se diferencian en una sola letra: ahi no se adivina
  const modelos = todosDe(canon).filter(m => !/\b[a-z]\b/i.test(m.modelo) && (!leido.conocido || m.modelo.includes(' '))).map(m => ({ k: m.k, da: MODELO_ALIAS[canon]?.[m.modelo] || m.modelo }));
  for (let n = Math.min(3, p.length); n >= (leido.conocido ? 2 : 1); n--) {
    const k = clave(p.slice(0, n).join(''));
    const m = soloLetras(k) && elParecido(k, modelos);
    if (m && m !== leido.modelo) return [m, ...p.slice(n)].join(' ');
  }
  return '';
}, losDos);

// Sin la marca: "Amarock" solo puede ser la Amarok de Volkswagen. null si no se parece a uno solo
export const parecidoSinMarca = recordar(texto => {
  if (clave(palabras(texto)[0]).length < 6 || esModelo(texto)) return null;
  const casi = Object.keys(AUTOS).map(marca => ({ marca, modelo: modeloParecido(marca, texto) })).filter(x => x.modelo);
  return casi.length === 1 ? casi[0] : null;
});

// Tipo segun el modelo, para corregir vehiculos cargados como "Auto" por defecto
const UTILITARIOS = 'Kangoo|Master|Trafic|Partner|Expert|Boxer|Berlingo|Jumpy|Jumper|Fiorino|Doblo|Ducato|Qubo|Scudo|Caddy|Transporter|Crafter|Multivan|Delivery|Transit|Transit Connect|Sprinter|Vito|Hiace|Express|N300|Combo|Dokker|H1|Staria|Daily|K01|C31|C35|EC35|Glory 580|Porter|H100|Kangoo E-Tech|e-Partner|ë-Berlingo';
const FURGONES = 'V7';
const PICKUPS = 'Courier|Rampage|Titano|Niagara|Landtrek|BT-50|Dakota|Tacoma|Tundra|Silverado|D-20|C-10|Triton|Vigus|RD6|T60|T90|Rich 6|Rich 7|Cannon|Mamut|Hilux|Ranger|Amarok|S10|Frontier|NP300|Navara|Alaskan|Oroch|Toro|Strada|Saveiro|Montana|Maverick|F-150|F-100|Ranchera|L200|D-Max|Tunland|Tunland G7|Tunland V9|Wingle|Poer|Hunter|Shark|Gladiator|Ram 1500|Ram 2500|1500|2500|Musso|Musso Grand';
const SUVS = 'Kardian|Boreal|Arkana|C-HR|Escape|Edge|Puma|Expedition|Avenger|Patriot|Liberty|Venue|Palisade|Niro|Mohave|Juke|Qashqai|Patrol|X2|X4|X7|GLB|GLS|GLK|Q2|Q4 e-tron|Macan|Cayenne|XC40|XC60|XC90|Freelander|E-Pace|F-Pace|Arona|Ateca|Tarraco|Formentor|Kodiaq|Karoq|Kamiq|Trooper|Terios|Actyon|Kyron|Torres|Basalt|S-Cross|Fronx|CX-50|CX-90|DS7|DS7 Crossback|DS3 Crossback|Stelvio|Tonale|Evoltis|CS15|CS75|SW4|Trailblazer|Duster|Captur|Koleos|Ecosport|Kuga|Territory|Bronco|Bronco Sport|Everest|Explorer|Tracker|Equinox|Captiva|Blazer|Tahoe|Suburban|Compass|Renegade|Commander|Cherokee|Grand Cherokee|Wrangler|T-Cross|Taos|Tiguan|Tiguan Allspace|Nivus|Tera|Touareg|Teramont|Atlas|2008|3008|5008|C3 Aircross|C4 Cactus|C5 Aircross|Pulse|Fastback|Corolla Cross|Yaris Cross|RAV4|Land Cruiser|Land Cruiser Prado|Fortuner|4Runner|HR-V|WR-V|CR-V|ZR-V|Pilot|Kicks|X-Trail|Murano|Pathfinder|Tucson|Creta|Santa Fe|Kona|Sportage|Seltos|Sorento|Stonic|Jimny|Vitara|Grand Vitara|Tiggo|Tiggo 2|Tiggo 3|Tiggo 4|Tiggo 5|Tiggo 7|Tiggo 8|Tiggo 2 Pro|Tiggo 4 Pro|Tiggo 7 Pro|Tiggo 8 Pro|H6|H6 GT|Jolion|Q3|Q5|Q7|Q8|X1|X3|X5|X6|GLA|GLC|GLE|Evoque|Range Rover|Range Rover Sport|Range Rover Evoque|Range Rover Velar|Discovery|Discovery Sport|Defender|Outlander|Eclipse Cross|ASX|Pajero|Montero|Forester|Outback|XV|Crosstrek|CX-3|CX-30|CX-5|CX-9|ZS|HS|CS35|CS35 Plus|CS55|CS55 Plus|Song|Song Plus|Yuan Plus|Atto 3|Seal U|Rexton|Korando|Tivoli';
// Carroceria de autos comunes (solo los que no tienen version hatchback y sedan con el mismo nombre)
const HATCHBACKS = 'Gol|Gol Trend|Fox|Up|Polo|Golf|Mobi|Uno|Argo|Punto|Palio|Celta|Agile|Onix|Sandero|Stepway|Kwid|Twingo|206|208|C3|March|Micra|Note|Swift|Celerio|i10|i20|Picanto|Clio Mio|Fit|Ka|Spark|Joy|Up!|Bravo|Stilo|500|Dolphin|Dolphin Mini|Zoe|A1|Serie 1|Cooper|i30|HB20';
const SEDANES = 'Voyage|Vento|Virtus|Bora|Jetta|Passat|Logan|Symbol|Fluence|Corolla|Camry|Cronos|Siena|Grand Siena|Linea|Prisma|Onix Plus|Classic|Corsa Classic|Cobalt|Sentra|Versa|City|Accord|301|408|508|Elantra|Mondeo|Fusion|Kinetic|Joy Plus|Ka+|Ka Sedan';
const RURALES = 'Suran|Spacefox|Space Cross|Weekend|Palio Weekend|Gol Country|Parati|Mégane Grandtour|Megane Grandtour|Variant|Passat Variant|Focus Wagon';
const MONOVOLUMENES = 'Spin|Meriva|Zafira|Scenic|Scénic|Grand Scenic|Idea|C4 Picasso|C4 Grand Picasso|Xsara Picasso|Sharan|Touran|Carens|Lodgy|Livina|Grand Livina';
const COUPES = 'Scirocco|Camaro|Mustang|86|GT86|BRZ|TT|Z4|MX-5|RCZ|Tigra|Eos|Beetle Cabrio';
const TIPO_MODELO = {};
for (const [lista, tipo] of [[HATCHBACKS, 'hatchback'], [SEDANES, 'sedan'], [RURALES, 'rural'], [MONOVOLUMENES, 'monovolumen'],
  [COUPES, 'coupe'], [SUVS, 'suv'], [PICKUPS, 'pickup'], [FURGONES, 'furgon'], [UTILITARIOS, 'utilitario']]) {
  for (const m of lista.split('|')) TIPO_MODELO[clave(m)] = tipo;
}
export const tipoPorModelo = recordar((marca, modelo) => {
  const canon = marcaCanonica(marca);
  const k = clave(modelo);
  if (!k) return '';
  const enMotos = MOTOS[canon] && lista(MOTOS[canon]).some(m => clave(m) === k);
  const enAutos = AUTOS[canon] && lista(AUTOS[canon]).some(m => clave(m) === k);
  if (enMotos && !enAutos) return 'moto';
  if (MOTOS[canon] && !AUTOS[canon]) return 'moto';
  if (canon && !enAutos && !enMotos) return '';
  return TIPO_MODELO[k] || '';
}, losDos);
// Marcas que solo hacen motos
export const soloMotos = marca => { const m = marcaCanonica(marca); return !!MOTOS[m] && !AUTOS[m]; };

export { AUTOS, MOTOS };
