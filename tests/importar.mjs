// Pruebas del importador: patentes, modelos y autos repetidos. Uso: node tests/importar.mjs
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { addEventListener() {} };
const { leerCSV, adivinar, convertir } = await import('../web/js/vistas/importar.js');
const { paraComparar, seParecen } = await import('../web/js/lista-proveedor.js');

const leer = csv => {
  const { columnas, datos } = leerCSV(csv);
  const mapa = adivinar(columnas);
  return datos.map(d => convertir(d, mapa).v);
};

// Con columna de patente: sale solo de ahi
const con = leer(`Dominio;Marca;Modelo;Version;Año;Kilometros;Notas
;BMW;Serie 3;BMW 320 Sport;2018;82000;https://auto.mercadolibre.com.ar/MLA-1-bmw-320-_JM
;Mercedes-Benz;GLA 200;Urban;2019;62000;
;Mercedes-Benz;GLA;200 Urban;2019;62000;
;Volkswagen;Polo;1.0 MSI 110;2021;45000;
AB 123 CD;Toyota;Corolla AB123CD;XEI;2019;1000;
;Peugeot;2008;Allure 1.6;2019;50000;
BMW320;Fiat;Palio;;1998;150000;`);
assert.deepEqual(con.map(v => v.dominio), ['', '', '', '', 'AB123CD', '', 'BMW320']);
assert.deepEqual(con.map(v => v.modelo), ['Serie 3', 'GLA', 'GLA', 'Polo', 'Corolla', '2008', 'Palio']);
assert.match(con[1].version, /200/);
assert.deepEqual(con.map(v => v.anio), [2018, 2019, 2019, 2021, 2019, 2019, 1998]);

// Sin columna de patente: se busca en el texto, sin confundir modelos
const sin = [
  ['Peugeot 208 Allure AF123GH', 'AF123GH'], ['Volkswagen Gol Trend ABC987', 'ABC987'], ['BMW 320 Sport ABC 987', 'ABC987'],
  ['BMW 320 Sport', ''], ['Mercedes-Benz GLA 200 Urban', ''], ['Mercedes-Benz C200 AMG', ''], ['Mercedes-Benz A 200 AMG Line', ''],
  ['Yamaha YB125ED', ''], ['Yamaha XTZ 125', ''], ['RAM 250', ''], ['Honda Wave A123BCD', 'A123BCD'], ['Honda CG 456DEF', '456DEF'],
];
for (const [texto, dominio] of sin) assert.equal(leer(`Vehículo;Año\n${texto};2020`)[0].dominio, dominio, texto);
const p2008 = leer('Vehículo;Kilómetros\nPeugeot 2008 Allure 2019;50000\nPeugeot 207 Compact 2008;150000');
assert.deepEqual(p2008.map(v => v.anio), [2019, 2008]);
assert.equal(p2008[0].modelo, '2008');
assert.match(p2008[1].modelo, /^207/);

// El prompt que se copia en la pagina pide justo lo que lee el importador
const { promptAvisos, COLUMNAS_AVISOS, EJEMPLO_AVISOS } = await import('../web/js/pedido-avisos.js');
assert.equal(Object.keys(adivinar(COLUMNAS_AVISOS.split(';'))).length, 14, 'se reconocen las 14 columnas');
assert.deepEqual(leer(`${COLUMNAS_AVISOS}\n${EJEMPLO_AVISOS}`).map(v => [v.dominio, v.tipo, v.modelo, v.km, v.precio, v.moneda, v.tenencia]),
  [['', 'suv', 'GLA', 62000, 33900, 'USD', 'propio'], ['', 'pickup', 'Rampage', 7793, 35600, 'USD', 'consigna']]);
assert.ok(promptAvisos('https://a.example', '').includes('MercadoLibre: https://a.example\nMarketplace: [PEGAR LINK]'));

// Solo publicaciones de hasta 150 dias, con la fecha limite ya calculada
assert.match(promptAvisos('', '', '2026-12-30'), /Hoy es 30\/12\/2026\. Solo sirven los avisos publicados desde el 02\/08\/2026 inclusive \(150 días/);
assert.match(promptAvisos('', '', '2027-03-01'), /desde el 02\/10\/2026 inclusive/);

// Autos que parecen el mismo
const base = { dominio: '', marca: 'Volkswagen', modelo: 'Polo', version: 'Highline', anio: 2021, km: 45000, color: 'Gris', precio: 19500, moneda: 'USD' };
const igual = (a, b) => seParecen(paraComparar({ ...base, ...a }), paraComparar({ ...base, ...b }));
const parejas = [
  ['igual', {}, {}, true],
  ['otro precio y marca abreviada', {}, { marca: 'VW', precio: 18900 }, true],
  ['km redondeados', {}, { km: 44600 }, true],
  ['uno tiene patente', {}, { dominio: 'AE123BC' }, true],
  ['mismos km, color escrito distinto', {}, { color: 'Indium' }, true],
  ['versión dentro del modelo', { modelo: 'Polo Highline', version: '' }, {}, true],
  ['sin km pero mismo precio', { km: null }, {}, true],
  ['sin km y otro precio', { km: null }, { precio: 15000 }, false],
  ['las dos patentes', { dominio: 'AE123BC' }, { dominio: 'AE123BD' }, false],
  ['otro año', {}, { anio: 2020 }, false],
  ['otros km', {}, { km: 80000 }, false],
  ['otro color y km cercanos', {}, { color: 'Rojo', km: 45300 }, false],
  ['dos 0 km de distinto color', { km: 0 }, { km: 0, color: 'Rojo' }, false],
  ['otro modelo', {}, { modelo: 'Virtus' }, false],
  ['sin año', { anio: null }, { anio: null }, false],
];
for (const [n, a, b, r] of parejas) { assert.equal(igual(a, b), r, n); assert.equal(igual(b, a), r, `${n} (al revés)`); }
console.log(`IMPORTAR OK (${con.length + sin.length + p2008.length} filas y ${parejas.length} parejas)`);
