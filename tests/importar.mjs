// Pruebas del importador: patentes, modelos y autos repetidos. Uso: node tests/importar.mjs
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { addEventListener() {} };
const { leerCSV, adivinar, convertir, cambiosDe } = await import('../web/js/vistas/importar.js');
const { paraComparar, seParecen } = await import('../web/js/lista-proveedor.js');

const leerTodo = csv => {
  const { columnas, datos } = leerCSV(csv);
  const mapa = adivinar(columnas);
  return datos.map(d => convertir(d, mapa));
};
const leer = csv => leerTodo(csv).map(r => r.v);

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

// Kilometros, precio, moneda y año escritos de distintas formas
const cada = (columna, valores, campo) => leer(`Marca;Modelo;${columna}\n${valores.map(x => `Volkswagen;Polo;${x}`).join('\n')}`).map(v => v[campo]);
assert.deepEqual(cada('Km', ['62000', '62.000 km', '62 mil', '62k', '62000.0', '0 km', '', 'consultar'], 'km'), [62000, 62000, 62000, 62000, 62000, 0, null, null]);
assert.deepEqual(cada('Año', ['2019', '2019.0', '19', '2019/2020', '2045', 'x'], 'anio'), [2019, 2019, 2019, 2019, null, null]);
const precios = ['35600', '$ 35.600', 'US$ 35.600', '35,600.00', '35 mil dólares', '15.000.000', '25 millones', '$ 25.000.000', 'Consultar', '35600 pesos'];
assert.deepEqual(cada('Precio', precios, 'precio'), [35600, 35600, 35600, 35600, 35000, 15000000, 25000000, 25000000, null, 35600]);
assert.deepEqual(cada('Precio', precios, 'moneda'), ['USD', 'USD', 'USD', 'USD', 'USD', 'ARS', 'ARS', 'ARS', 'ARS', 'ARS'], 'sin moneda escrita, sale del monto');
const conMoneda = leerTodo('Marca;Modelo;Precio;Moneda\nVolkswagen;Polo;35600;$\nVolkswagen;Polo;35600;ARS\nVolkswagen;Polo;35600;U$S');
assert.deepEqual(conMoneda.map(r => r.v.moneda), ['USD', 'ARS', 'USD']);
assert.deepEqual(conMoneda.map(r => r.avisos.length), [0, 1, 0], 'si el archivo dice pesos se respeta, y se avisa');

// Lo que dicen las notas no es del auto; una fecha no es el año
const [notas] = leer('Marca;Modelo;Año;Km;Precio;Notas\nToyota;Corolla;2019;;;Service a los 10.000 km, anticipo USD 5.000, patente vieja ABC987');
assert.deepEqual([notas.km, notas.precio, notas.dominio], [null, null, '']);
assert.equal(leer('Vehículo;Fecha de venta;Creado el\nToyota Corolla;05/03/2024;16 nov 2026')[0].anio, null);

// Todo en una sola columna
const [junto, electrico, solo] = leer('Vehículo\nToyota Corolla XEI 2.0 2019 | 62 mil km | US$ 18.500\nBYD Dolphin Mini 380 km 2025 35.600 USD\nHilux SRX 2020');
assert.deepEqual([junto.marca, junto.modelo, junto.version, junto.anio, junto.km, junto.precio, junto.moneda, junto.tipo], ['Toyota', 'Corolla', 'XEI 2.0', 2019, 62000, 18500, 'USD', 'sedan']);
assert.deepEqual([electrico.km, electrico.precio], [null, 35600], '380 km es la autonomía');
assert.deepEqual([solo.marca, solo.modelo, solo.version, solo.tipo], ['Toyota', 'Hilux', 'SRX', 'pickup']);

// Fechas que no existen: no se inventan, se avisa
const ventas = leerTodo('Marca;Modelo;Cliente;Vendedor;Fecha de venta\nFiat;Cronos;Ana;Pepe;5/3/24\nFiat;Cronos;Ana;;31/02/2024\nFiat;Cronos;Ana;;13/25/2024\nFiat;Cronos;Ana;;16 nov 2024');
assert.deepEqual(ventas.map(r => /^20(24|26|27)/.test(r.venta.fecha_venta) && r.avisos.length), [0, 1, 1, 0]);
assert.deepEqual([ventas[0].venta.fecha_venta, ventas[3].venta.fecha_venta], ['2024-03-05', '2024-11-16']);
assert.match(ventas[0].venta.notas, /Vendedor: Pepe/, 'el vendedor que no está en el equipo no se pierde');

// Sobre un auto ya cargado: lo que el archivo no trae no se toca, la moneda va con su precio y las notas no se pierden
const cargado = { dominio: 'AB123CD', tipo: 'pickup', tenencia: 'consigna', moneda: 'USD', precio: 20000, km: 40000, notas: 'Dos llaves' };
const [soloKm] = leerTodo('Dominio;Km\nAB123CD;50000');
assert.deepEqual(cambiosDe(soloKm, cargado, 'actualizar'), { km: 50000 });
assert.deepEqual(cambiosDe(soloKm, cargado, 'completar'), {});
assert.deepEqual(cambiosDe(soloKm, cargado, 'nada'), {});
const [conPrecio] = leerTodo('Dominio;Precio;Notas\nAB123CD;35600;Cubiertas nuevas');
assert.deepEqual(cambiosDe(conPrecio, { ...cargado, precio: null, moneda: 'ARS' }, 'completar'), { precio: 35600, moneda: 'USD' });
assert.deepEqual(cambiosDe(conPrecio, cargado, 'actualizar'), { precio: 35600, notas: 'Dos llaves\nCubiertas nuevas' });

// El CSV que descarga el CRM se puede volver a importar (el ' que protege a Excel no queda en los datos)
const { aCSV } = await import('../web/js/util.js');
const csv = await aCSV([{ m: 'Fiat', c: '+54 9 11 2345-6789', n: '-Sin detalles', f: '=1+1' }], [['m', 'Marca'], ['c', 'Contacto consignante'], ['n', 'Notas'], ['f', 'Color']]).text();
assert.match(csv, /'\+54/); assert.match(csv, /'=1\+1/);
const [vuelta] = leer(csv.replace(/^\ufeff/, ''));
assert.deepEqual([vuelta.consignante_contacto, vuelta.notas, vuelta.color, vuelta.tenencia], ['+54 9 11 2345-6789', '-Sin detalles', '=1+1', 'consigna']);

// El prompt que se copia en la pagina pide justo lo que lee el importador
const { promptAvisos, COLUMNAS_AVISOS, EJEMPLO_AVISOS } = await import('../web/js/pedido-avisos.js');
assert.equal(Object.keys(adivinar(COLUMNAS_AVISOS.split(';'))).length, 14, 'se reconocen las 14 columnas');
assert.deepEqual(leer(`${COLUMNAS_AVISOS}\n${EJEMPLO_AVISOS}`).map(v => [v.dominio, v.tipo, v.modelo, v.km, v.precio, v.moneda, v.tenencia]),
  [['', 'suv', 'GLA', 71000, 31500, 'USD', 'propio'], ['', 'pickup', 'Hilux', 98000, 38000, 'USD', 'consigna']]);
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
