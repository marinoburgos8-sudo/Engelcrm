// Pruebas de la lectura de autos de proveedores sacados de MercadoLibre. Uso: node tests/aviso-ml.mjs
// Regla del dueño: NUNCA se completa el dominio (se confundia con los caballos de fuerza).
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { addEventListener() {} };
const { leerListaML, leerAvisoML, superaTope, PEDIDO_CLAUDE } = await import('../web/js/aviso-ml.js');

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

// Solo autos de menos de US$ 35.000 (los de pesos ya vienen filtrados por Claude)
assert.equal(superaTope({ precio: 34999, moneda: 'USD' }), false);
assert.equal(superaTope({ precio: 35000, moneda: 'USD' }), true);
assert.equal(superaTope({ precio: 52000 }), true, 'sin moneda se toma como dólares');
assert.equal(superaTope({ precio: 55000000, moneda: 'ARS' }), false);
assert.match(PEDIDO_CLAUDE, /SOLO los autos de menos de US\$ 35\.000/);
assert.match(PEDIDO_CLAUDE, /en pesos, pasalo a dólares/);

console.log('AVISOS DE MERCADOLIBRE OK');
