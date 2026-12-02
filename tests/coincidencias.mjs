// Pruebas del cruce comprador <-> auto (marca y modelo). Uso: node tests/coincidencias.mjs
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { addEventListener() {} };
const { coincide, evaluar } = await import('../web/js/negocio.js');
const { separarModelo, marcaCanonica, marcaEnTexto } = await import('../web/js/marcas.js');

const auto = v => ({ archivado: false, id: String(Math.random()), ...v });
const busca = b => ({ tipo: 'compra', estado: 'nuevo', b_moneda: 'USD', ...b });
const casos = [
  ['Hilux SRV encuentra Hilux SR 4x4', { b_marca: 'Toyota', b_modelo: 'Hilux SRV' }, { marca: 'TOYOTA', modelo: 'Hilux SR 4x4' }, true],
  ['Corolla encuentra Corolla XEI', { b_marca: 'toyota', b_modelo: 'Corolla' }, { marca: 'Toyota', modelo: 'Corolla XEI 2.0 CVT' }, true],
  ['Corolla NO es Corolla Cross', { b_marca: 'Toyota', b_modelo: 'Corolla' }, { marca: 'Toyota', modelo: 'Corolla Cross XEI' }, false],
  ['Corolla Cross NO es Corolla', { b_marca: 'Toyota', b_modelo: 'Corolla Cross' }, { marca: 'Toyota', modelo: 'Corolla XEI' }, false],
  ['VW = Volkswagen', { b_marca: 'VW', b_modelo: 'amarok' }, { marca: 'Volkswagen', modelo: 'Amarok V6 Extreme' }, true],
  ['Gol encuentra Gol Trend', { b_marca: 'Volkswagen', b_modelo: 'Gol' }, { marca: 'Volkswagen', modelo: 'Gol Trend Pack' }, true],
  ['Onix encuentra Onix Plus', { b_marca: 'Chevrolet', b_modelo: 'Onix' }, { marca: 'Chevrolet', modelo: 'Onix Plus LTZ' }, true],
  ['Siena encuentra Grand Siena', { b_marca: 'Fiat', b_modelo: 'Siena' }, { marca: 'Fiat', modelo: 'Grand Siena Attractive' }, true],
  ['C3 NO es C3 Aircross', { b_marca: 'Citroen', b_modelo: 'C3' }, { marca: 'Citroën', modelo: 'C3 Aircross Feel' }, false],
  ['Tiguan encuentra Tiguan Allspace', { b_marca: 'VW', b_modelo: 'Tiguan' }, { marca: 'Volkswagen', modelo: 'Tiguan Allspace' }, true],
  ['208 con la marca dentro del modelo', { b_marca: 'Peugeot', b_modelo: '208' }, { marca: '', modelo: 'Peugeot 208 Allure 1.6' }, true],
  ['Otra marca no coincide', { b_marca: 'Ford', b_modelo: 'Ranger' }, { marca: 'Toyota', modelo: 'Hilux' }, false],
  ['Camioneta: no descarta un auto mal tipificado', { b_tipo: 'camioneta', b_combustible: 'Diésel' }, { tipo: 'auto', marca: 'Toyota', modelo: 'Hilux', combustible: 'Diésel' }, true],
  ['Moto no coincide con auto', { b_tipo: 'moto' }, { tipo: 'auto', marca: 'Fiat', modelo: 'Palio' }, false],
  ['Modelo que no está en la lista', { b_marca: 'KYC', b_modelo: 'Mamut' }, { marca: 'KYC', modelo: 'MAMUT BOX REFRIGERADO' }, true],
  ['Con marca y modelo, el año fuera de rango no descarta (baja la prioridad)', { b_marca: 'Toyota', b_modelo: 'Hilux', b_anio_desde: 2020 }, { marca: 'Toyota', modelo: 'Hilux SRV', anio: 2016 }, true],
  ['Sin marca ni modelo, los demás datos sí descartan', { b_tipo: 'camioneta', b_combustible: 'Nafta' }, { tipo: 'camioneta', marca: 'Toyota', modelo: 'Hilux', combustible: 'Diésel' }, false],
  ['Mayúsculas y acentos no importan', { b_marca: 'TOYOTA', b_modelo: 'HILUX', b_combustible: 'diesel', b_transmision: 'AUTOMATICA' }, { marca: 'toyota', modelo: 'hilux srv', combustible: 'Diésel', transmision: 'Automática' }, true],
  ['Golf NO es Gol (palabra distinta)', { b_marca: 'Volkswagen', b_modelo: 'Golf' }, { marca: 'Volkswagen', modelo: 'Gol' }, false],
  ['Gol NO es Golf', { b_marca: 'VW', b_modelo: 'Gol' }, { marca: 'Volkswagen', modelo: 'Golf Highline 1.4 TSI' }, false],
  ['Golf NO es Gol Trend', { b_marca: 'VW', b_modelo: 'golf' }, { marca: 'Volkswagen', modelo: 'Gol Trend Pack' }, false],
  ['208 NO es 2008', { b_marca: 'Peugeot', b_modelo: '208' }, { marca: 'Peugeot', modelo: '2008 Allure' }, false],
  ['Ka encuentra Ka+', { b_marca: 'Ford', b_modelo: 'Ka' }, { marca: 'Ford', modelo: 'Ka+ SEL' }, true],
  ['Golf encuentra Golf GTI', { b_marca: 'VW', b_modelo: 'Golf' }, { marca: 'Volkswagen', modelo: 'Golf GTI' }, true],
  ['Sin dato de km no descarta', { b_marca: 'Toyota', b_km_max: 50000 }, { marca: 'Toyota', modelo: 'Etios', km: null }, true],
];
for (const [nombre, b, v, esperado] of casos) assert.equal(coincide(busca(b), auto(v)), esperado, nombre);

// Prioridad: el que coincide en más datos va primero
const comprador = busca({ b_marca: 'Toyota', b_modelo: 'Hilux', b_anio_desde: 2020, b_km_max: 80000, b_combustible: 'Diésel' });
const mejor = evaluar(comprador, auto({ marca: 'Toyota', modelo: 'Hilux SRV', anio: 2021, km: 50000, combustible: 'Diésel' }));
const peor = evaluar(comprador, auto({ marca: 'Toyota', modelo: 'Hilux DX', anio: 2015, km: 200000, combustible: 'Diésel' }));
assert.ok(mejor.base && peor.base, 'los dos son oportunidad (misma marca y modelo)');
assert.ok(mejor.puntaje > peor.puntaje, 'el que coincide en más datos tiene más prioridad');
assert.equal(mejor.si, 5);
assert.equal(peor.no, 2);
const sinDato = evaluar(comprador, auto({ marca: 'Toyota', modelo: 'Hilux' }));
assert.ok(sinDato.puntaje < mejor.puntaje && sinDato.puntaje > peor.puntaje, 'sin datos queda en el medio');

assert.deepEqual(separarModelo('Toyota', 'Corolla XEI 2.0 CVT'), { modelo: 'Corolla', version: 'XEI 2.0 CVT', conocido: true });
assert.deepEqual(separarModelo('Toyota', 'Corolla Cross XEI'), { modelo: 'Corolla Cross', version: 'XEI', conocido: true });
assert.equal(separarModelo('Chevrolet', 'S10 High Country 4x4').modelo, 'S10');
assert.equal(separarModelo('Mercedes', 'Sprinter 415 Furgón').modelo, 'Sprinter');
assert.equal(marcaCanonica('vw'), 'Volkswagen');
assert.equal(marcaCanonica('CITROEN'), 'Citroën');
assert.deepEqual(marcaEnTexto('Mercedes Benz Sprinter 415'), { marca: 'Mercedes-Benz', resto: 'Sprinter 415' });
console.log(`COINCIDENCIAS OK (${casos.length} casos)`);
