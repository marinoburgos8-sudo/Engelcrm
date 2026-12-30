// Pruebas de la lectura de autos de proveedores sacados de MercadoLibre. Uso: node tests/aviso-ml.mjs
// Regla del dueño: NUNCA se completa el dominio (se confundia con los caballos de fuerza).
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { addEventListener() {} };
const { leerListaML, leerAvisoML, superaTope, pedidoClaude } = await import('../web/js/aviso-ml.js');

const sinDominio = lista => lista.forEach(a => assert.ok(!('dominio' in a), `no debe tener dominio: ${JSON.stringify(a)}`));

// Tabla en Markdown, como la escribe Claude en el chat (con una columna Dominio que se ignora)
const md = `Acá tenés la tabla:

| Marca | Modelo | Versión | Año | Km | Precio | Moneda | Combustible | Transmisión | Color | Carrocería | Dominio | Link |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Volkswagen | Polo | 1.0 MSI 110 CV Highline | 2021 | 45.000 | 19500 | USD | Nafta | Automática | Gris | Hatchback | MSI110 | https://auto.mercadolibre.com.ar/MLA-123-volkswagen-polo |
| Toyota | Hilux | 2.8 SRV 177 HP 4x4 | 2019 | 98000 km | US$ 31.000 |  | Diésel | Manual | Blanco | Pick-Up | | https://auto.mercadolibre.com.ar/MLA-456 |
| Fiat | Cronos | 1.3 Drive GSE | 2022 | 30000 | $ 21.500.000 | ARS | Nafta | Manual | Rojo | Sedán | AE123BC | |
`;
const a = leerListaML(md);
sinDominio(a);
assert.equal(a.length, 3);
assert.deepEqual(
  [a[0].marca, a[0].modelo, a[0].anio, a[0].km, a[0].precio, a[0].moneda, a[0].transmision, a[0].tipo, a[0].link],
  ['Volkswagen', 'Polo 1.0 MSI 110 CV Highline', 2021, 45000, 19500, 'USD', 'Automática', 'hatchback', 'https://auto.mercadolibre.com.ar/MLA-123-volkswagen-polo']);
assert.deepEqual([a[1].modelo, a[1].km, a[1].precio, a[1].moneda, a[1].combustible, a[1].tipo], ['Hilux 2.8 SRV 177 HP 4x4', 98000, 31000, 'USD', 'Diésel', 'pickup']);
assert.deepEqual([a[2].precio, a[2].moneda, a[2].tipo, a[2].link], [21500000, 'ARS', 'sedan', undefined]);

// Tabla copiada del chat (con tabuladores)
const tsv = 'Marca\tModelo\tVersión\tAño\tKm\tPrecio\tMoneda\nPeugeot\t208\tAllure 1.6 115 CV\t2021\t30000\t17000\tUSD\n';
const b = leerListaML(tsv);
sinDominio(b);
assert.deepEqual([b[0].marca, b[0].modelo, b[0].anio, b[0].precio], ['Peugeot', '208 Allure 1.6 115 CV', 2021, 17000]);

// JSON
const c = leerListaML('[{"marca":"Ford","modelo":"Ranger","version":"XLT 3.2 200 CV","anio":2018,"km":120000,"precio":26000,"moneda":"USD","patente":"AB123CD"}]');
sinDominio(c);
assert.deepEqual([c[0].marca, c[0].modelo, c[0].anio, c[0].precio], ['Ford', 'Ranger XLT 3.2 200 CV', 2018, 26000]);

// El texto de un aviso copiado de la página
const aviso = `Nuevo · Usado
Volkswagen Amarok 2.0 Highline 180 CV 4x4
2020 | 85.000 km · Publicado hace 3 días
US$
28.900
Hasta 12 cuotas
Características principales
Marca	Volkswagen
Modelo	Amarok
Año	2020
Versión	2.0 Highline 180 CV 4x4
Color	Negro
Tipo de combustible	Diésel
Transmisión	Automática
Kilómetros	85000 km
Tipo de carrocería	Pick-Up
https://auto.mercadolibre.com.ar/MLA-999-amarok`;
const d = leerAvisoML(aviso);
sinDominio([d]);
assert.deepEqual([d.marca, d.modelo, d.anio, d.km, d.precio, d.moneda, d.combustible, d.transmision, d.tipo, d.color],
  ['Volkswagen', 'Amarok 2.0 Highline 180 CV 4x4', 2020, 85000, 28900, 'USD', 'Diésel', 'Automática', 'pickup', 'Negro']);
assert.equal(leerListaML(aviso).length, 1, 'un aviso suelto se lee igual');
assert.deepEqual(leerListaML(''), []);

// Lo que Claude aclara debajo de la tabla (avisos sin fecha, cuántos quedaron afuera) no se lee como autos
assert.equal(leerListaML(`${md}
Avisos sin fecha de publicación:
- Fiat Cronos 1.3 Drive 2022: https://auto.mercadolibre.com.ar/MLA-789

Dejé afuera 4 avisos por viejos.`).length, leerListaML(md).length);
assert.equal(leerListaML('Marca,Modelo,Versión,Año,Km,Precio,Moneda\nFiat,Cronos,Drive,2022,30000,15000,USD\n\nDejé afuera 4 avisos, todos por viejos.').length, 1);

// Solo autos de menos de US$ 35.000 (los de pesos ya vienen filtrados por Claude)
assert.equal(superaTope({ precio: 34999, moneda: 'USD' }), false);
assert.equal(superaTope({ precio: 35000, moneda: 'USD' }), true);
assert.equal(superaTope({ precio: 52000 }), true, 'sin moneda se toma como dólares');
assert.equal(superaTope({ precio: 55000000, moneda: 'ARS' }), false);
const PEDIDO_CLAUDE = pedidoClaude('2026-12-30');
assert.match(PEDIDO_CLAUDE, /desde el 02\/08\/2026 inclusive \(150 días/);
assert.match(PEDIDO_CLAUDE, /SOLO los autos de menos de US\$ 35\.000/);
assert.match(PEDIDO_CLAUDE, /en pesos, pasalo a dólares/);

// ---- Lista de un proveedor: sin repetidos, y qué se agrega, actualiza o borra ----
const { sinRepetidos, compararLista } = await import('../web/js/lista-proveedor.js');
const csv = `Marca,Modelo,Versión,Año,Km,Precio,Moneda,Combustible,Transmisión,Color,Carrocería,Link
Mercedes-Benz,B200,1.3 163cv Progressive,2019,78000,27900,USD,Nafta,Automática,Negro,Sedán,https://auto.mercadolibre.com.ar/MLA-101-b200
Mercedes-Benz,Clase B,1.3 163cv Progressive,2019,78000,27900,USD,Nafta,Automática,Negro,Sedán,https://auto.mercadolibre.com.ar/MLA-102-clase-b
Mercedes-Benz,Clase GLA,200 PROGRESSIVE AT,2020,70000,33900,USD,Nafta,Automática,Gris,Hatchback,https://auto.mercadolibre.com.ar/MLA-103-gla
Volkswagen,Amarok,3.0 V6 Cd Highline,2022,76000,31200,USD,Diésel,Automática,Azul,Pick-Up,https://auto.mercadolibre.com.ar/MLA-104
Volkswagen,Amarok,3.0 Cd Tdi 258Cv V6 Highline 4X4 At,2022,76000,30900,USD,Diésel,Automática,Azul,Pick-Up,https://auto.mercadolibre.com.ar/MLA-105
Audi,A4,2.0 Tfsi Stronic Front,2019,90500,27300,USD,Nafta,Manual,Negro,Sedán,https://auto.mercadolibre.com.ar/MLA-106
Audi,A4,2.0 Tfsi Stronic Front 252Cv,2019,90500,27300,USD,Nafta,Automática,Negro,Sedán,https://auto.mercadolibre.com.ar/MLA-107
Jeep,Compass,2.4 Sport At,2021,75000,16800,USD,Nafta,Automática,Gris,SUV,https://auto.mercadolibre.com.ar/MLA-108
Jeep,Compass,2.4 Sport At,2021,74400,16900,USD,Nafta,Automática,Marrón,SUV,https://auto.mercadolibre.com.ar/MLA-109
BYD,Dolphin Mini,"0.0 Gs 4As (43,2Kwh)",2026,0,26500,USD,Eléctrico,Automática,Blanco,Hatchback,https://auto.mercadolibre.com.ar/MLA-110
GAC,Aion ut,0.0 Premium (60 Kwh),2026,0,26490,USD,Eléctrico,Automática,Beige,Hatchback,https://auto.mercadolibre.com.ar/MLA-111
GAC,Aion ut,0.0 Premium (60 Kwh),2026,0,27490,USD,Eléctrico,Automática,Verde,Hatchback,https://auto.mercadolibre.com.ar/MLA-112
Audi,A5 Sportback,2.0 Tfsi Stronic Quattro 230cv,2018,108000,28500,USD,Nafta,Automática,Gris,Hatchback,https://auto.mercadolibre.com.ar/MLA-113
Audi,A5 Sportback,2.0 Tfsi Stronic Quattro 230cv,2017,71000,30500,USD,Nafta,Automática,Gris,Hatchback,https://auto.mercadolibre.com.ar/MLA-114
`;
const lista = leerListaML(csv);
const u = sinRepetidos(lista);
assert.deepEqual([lista.length, u.length], [14, 11], 'tres avisos repetidos');
assert.deepEqual([u[0].auto.modelo, u[0].auto.version, u[0].avisos], ['Clase B', 'B200 1.3 163cv Progressive', ['101', '102']]);
assert.deepEqual([u[1].auto.modelo, u[1].auto.version], ['GLA', '200 PROGRESSIVE AT']);
assert.equal(u[2].auto.precio, 30900, 'del repetido queda el más barato');
assert.equal(u[3].auto.transmision, 'Automática', 'un S tronic no puede ser manual');
assert.equal(u[6].auto.version, 'Gs 4As (43,2Kwh)', 'sin el "0.0" de los eléctricos');

const nada = compararLista(lista, []);
assert.deepEqual([nada.crear.length, nada.actualizar.length, nada.borrar.length], [11, 0, 0]);
assert.equal(nada.crear[1].campos.tipo, 'suv', 'una GLA es SUV aunque el aviso diga hatchback');
nada.crear.forEach(x => assert.ok(!('dominio' in x.campos), 'sin dominio'));
// Volver a cargar la misma lista no agrega ni borra nada
const cargados = nada.crear.map((x, i) => ({ id: `v${i}`, ...x.campos }));
const otra = compararLista(lista, cargados);
assert.deepEqual([otra.crear.length, otra.actualizar.length, otra.borrar.length], [0, 11, 0]);
// Uno bajó de precio (con una nota nuestra), otro se vendió, otro ya no está publicado
cargados[4].precio = 18000;
cargados[4].notas = `Pide seña\n${cargados[4].notas}`;
cargados.push({ id: 'viejo', marca: 'Fiat', modelo: 'Cronos', version: '', anio: 2020, km: 50000, precio: 12000, notas: '' });
cargados.push({ id: 'viejo-vendido', marca: 'Fiat', modelo: 'Argo', version: '', anio: 2020, km: 50000, precio: 12000, notas: '' });
const p = compararLista(lista, cargados, v => ['v0', 'viejo-vendido'].includes(v.id));
assert.deepEqual([p.crear.length, p.actualizar.length, p.vendidos.length, p.borrar.map(v => v.id)], [0, 10, 1, ['viejo']]);
const compass = p.actualizar.find(x => x.actual.id === 'v4');
assert.deepEqual([compass.campos.precio, compass.campos.notas], [16800, 'Pide seña\nAviso del proveedor: https://auto.mercadolibre.com.ar/MLA-108']);

console.log('AVISOS DE MERCADOLIBRE OK');
