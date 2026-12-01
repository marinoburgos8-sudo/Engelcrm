// Pruebas del cruce comprador <-> auto (marca y modelo). Uso: node tests/coincidencias.mjs
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { addEventListener() {} };
const { coincide } = await import('../web/js/negocio.js');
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
  ['Año fuera de rango no coincide', { b_marca: 'Toyota', b_modelo: 'Hilux', b_anio_desde: 2020 }, { marca: 'Toyota', modelo: 'Hilux SRV', anio: 2016 }, false],
  ['Sin dato de km no descarta', { b_marca: 'Toyota', b_km_max: 50000 }, { marca: 'Toyota', modelo: 'Etios', km: null }, true],
];
for (const [nombre, b, v, esperado] of casos) assert.equal(coincide(busca(b), auto(v)), esperado, nombre);

assert.deepEqual(separarModelo('Toyota', 'Corolla XEI 2.0 CVT'), { modelo: 'Corolla', version: 'XEI 2.0 CVT', conocido: true });
assert.deepEqual(separarModelo('Toyota', 'Corolla Cross XEI'), { modelo: 'Corolla Cross', version: 'XEI', conocido: true });
assert.equal(separarModelo('Chevrolet', 'S10 High Country 4x4').modelo, 'S10');
assert.equal(separarModelo('Mercedes', 'Sprinter 415 Furgón').modelo, 'Sprinter');
assert.equal(marcaCanonica('vw'), 'Volkswagen');
assert.equal(marcaCanonica('CITROEN'), 'Citroën');
assert.deepEqual(marcaEnTexto('Mercedes Benz Sprinter 415'), { marca: 'Mercedes-Benz', resto: 'Sprinter 415' });
console.log(`COINCIDENCIAS OK (${casos.length} casos)`);
