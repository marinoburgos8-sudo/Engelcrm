// Prueba los avisos de "dato que parece un error" (web/js/revisar.js): los que tienen que saltar, con su arreglo, y que
// no molesten con lo que esta bien. Uso: node tests/revisar.mjs
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { addEventListener() {} };
const { revisarAuto, revisarBusqueda, revisarTelefono, revisarInteresado, monedaProbable } = await import('../web/js/revisar.js');
const { AUTOS, MOTOS, tipoPorModelo } = await import('../web/js/marcas.js');

let casos = 0;
const cronos = d => ({ marca: 'Fiat', modelo: 'Cronos', tipo: 'sedan', ...d });
// Lo cargado y lo que se propone: { campo que se marca: cambios del boton (null si es solo para mirar) }
const revisa = (fn, dato, esperado) => {
  casos++;
  const r = Object.fromEntries(fn(dato).map(a => [a.c, a.cambios || null]));
  assert.deepEqual(r, esperado, JSON.stringify(dato));
  for (const a of fn(dato)) assert.ok(a.texto && Boolean(a.boton) === Boolean(a.cambios), `aviso incompleto en ${JSON.stringify(dato)}`);
};
const auto = (d, esperado = {}) => revisa(revisarAuto, d, esperado);
const busca = (d, esperado = {}) => revisa(revisarBusqueda, d, esperado);

// ---- Precio en la otra moneda o sin los ceros
auto(cronos({ precio: 35600, moneda: 'ARS' }), { precio: { moneda: 'USD' } });
auto(cronos({ precio: 25000000, moneda: 'USD' }), { precio: { moneda: 'ARS' } });
auto(cronos({ precio: 15, moneda: 'USD' }), { precio: { precio: 15000 } });
auto(cronos({ precio: 15, moneda: 'USD', tenencia: 'proveedor' }), { precio: { precio: 15000, precio_proveedor: 15000 } });
auto(cronos({ precio: 15, moneda: 'ARS' }), { precio: null });
auto(cronos({ precio: 0 }), { precio: { precio: null } });
for (const [precio, moneda] of [[18500, 'USD'], [120000, 'USD'], [900, 'USD'], [16000000, 'ARS'], [900000, 'ARS'], [null, 'ARS']]) auto(cronos({ precio, moneda }));
assert.deepEqual([18500, 35600, 900000, 16000000, 200].map(monedaProbable), ['USD', 'USD', 'ARS', 'ARS', 'ARS']);
// ---- Kilometros y año
auto(cronos({ anio: 2018, km: 62 }), { km: { km: 62000 } });
auto(cronos({ anio: 2018, km: 0 }), { km: { km: null } });
auto(cronos({ km: 6200000 }), { km: null });
auto(cronos({ anio: 18, km: 80000 }), { anio: { anio: 2018 } });
auto(cronos({ anio: 3018 }), { anio: { anio: null } });
for (const d of [{ anio: 2018, km: 62000 }, { anio: new Date().getFullYear(), km: 0 }, { anio: new Date().getFullYear(), km: 15 }, { anio: 2012, km: 340000 }, {}]) auto(cronos(d));
// ---- Marca, modelo y tipo
auto({ marca: 'Peugot', modelo: '208' }, { marca: { marca: 'Peugeot' } });
auto({ marca: 'Toyota', modelo: 'Corola XEI' }, { modelo: { modelo: 'Corolla XEI' } });
auto({ marca: 'Toyota', modelo: 'Amarok', tipo: 'pickup' }, { marca: { marca: 'Volkswagen' } });
auto({ marca: 'Toyota Hilux', modelo: 'SRX', tipo: 'pickup' }, { marca: { marca: 'Toyota', modelo: 'Hilux SRX' } });
auto({ marca: 'Toyota', modelo: 'Hilux', tipo: 'auto' }, { tipo: { tipo: 'pickup' } });
auto({ marca: 'Honda', modelo: 'Wave', tipo: 'auto' }, { tipo: { tipo: 'moto' } });
for (const d of [{ marca: 'Dodge', modelo: 'Ram 1500', tipo: 'pickup' }, { marca: 'Renault', modelo: 'Kangoo', tipo: 'auto' }, { marca: 'Citroën', modelo: 'Shine' }, { marca: 'Zxauto', modelo: 'Terralord' }, { modelo: 'Hilux' }, {}]) auto(d);
// ---- Patente
auto({ dominio: 'XX' }, { dominio: null });
auto({ marca: 'BMW', modelo: '320 Sport', dominio: 'BMW320' }, { dominio: { dominio: '' } });
for (const dominio of ['AF123GH', 'ABC123', '123ABC', 'A123BCD', '']) auto(cronos({ dominio }));
// Ningun modelo de la lista, bien cargado, tiene que dar aviso
for (const [lista, tipoComun] of [[AUTOS, 'auto'], [MOTOS, 'moto']]) {
  for (const [marca, modelos] of Object.entries(lista)) for (const modelo of modelos.split('|')) auto({ marca, modelo, tipo: tipoPorModelo(marca, modelo) || tipoComun, version: '1.6 Full' });
}

// ---- Lo que busca un cliente
busca({ b_marca: 'Toyota', b_modelo: 'Amarok' }, { b_marca: { b_marca: 'Volkswagen' } });
busca({ b_modelo: 'Hilux', b_tipo: 'sedan' }, { b_tipo: { b_tipo: 'pickup' } });
busca({ b_marca: 'Corola' }, { b_marca: { b_marca: 'Toyota', b_modelo: 'Corolla' } });
busca({ b_anio_desde: 2020, b_anio_hasta: 2015 }, { b_anio_desde: { b_anio_desde: 2015, b_anio_hasta: 2020 } });
busca({ b_anio_desde: 18 }, { b_anio_desde: { b_anio_desde: 2018 } });
busca({ b_km_max: 80 }, { b_km_max: { b_km_max: 80000 } });
busca({ b_precio_max: 20000, b_moneda: 'ARS' }, { b_precio_max: { b_moneda: 'USD' } });
for (const d of [{ b_marca: 'Toyota', b_modelo: 'Hilux o Amarok' }, { b_tipo: 'auto', b_marca: 'Renault', b_modelo: 'Kangoo' }, { b_marca: 'Toyota', b_modelo: 'SUV' }, { b_marca: 'cualquiera' }, { b_modelo: 'Toyota Hilux' }, { b_km_max: 0 },
  { b_km_max: 80000 }, { b_precio_max: 20000000, b_moneda: 'ARS' }, { b_precio_max: 20000, b_moneda: 'USD' }]) busca(d);

// ---- Telefono y ficha vacia
revisa(t => revisarTelefono(t.telefono), { telefono: '4444' }, { telefono: null });
revisa(t => revisarTelefono(t.telefono), { telefono: 'no tiene' }, { telefono: null });
revisa(t => revisarTelefono(t.telefono), { telefono: '11 2345 6789' }, {});
assert.match(revisarInteresado({ tipo: 'compra' })[0].texto, /No dice qué busca/);
assert.match(revisarInteresado({ tipo: 'vende' })[0].texto, /No dice qué auto ofrece/);
assert.deepEqual(revisarInteresado({ tipo: 'compra', b_marca: 'Fiat', telefono: '11 2345 6789' }), []);

console.log(`REVISAR OK (${casos} casos)`);
