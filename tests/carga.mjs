// Prueba la carga de datos en la pantalla (modo prueba): avisos de datos raros, repetidos, importador, y lo que pasa con el
// auto, la permuta y el cliente cuando una venta se cancela, se borra o el auto vuelve a entrar.
// Uso: node tests/carga.mjs [ancho]
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const RAIZ = new URL('../web/', import.meta.url).pathname;
const CSP = (await readFile(join(RAIZ, '_headers'), 'utf8')).match(/^\s+Content-Security-Policy: (.*)$/m)[1];
const TIPOS = { '.woff2': 'font/woff2', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const SITIO = 'https://engel.prueba';
const AHORA = new Date('2026-12-15T15:00:00Z'); // martes: el proximo dia habil es el miercoles 16
const ancho = Number(process.argv[2]) || 1280;

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const YO = id(1);
const creado = '2026-11-02T13:00:00.000Z';
const auto = (n, d) => ({ id: id(n), dominio: '', tipo: 'auto', marca: '', modelo: '', version: '', anio: 2019, km: 70000, color: '', combustible: '', transmision: '', tenencia: 'propio', titular: '',
  consignante_contacto: '', notas: '', archivado: false, publicado: false, precio: 15000, moneda: 'USD', precio_consultar: false, descripcion: '', ml_estado: 'no', ml_link: '', mp_estado: 'no', mp_link: '',
  responsable_id: YO, creado_por: YO, creado, ...d });
const persona = (n, nombre, d) => ({ id: id(n), tipo: 'compra', nombre, telefono: '', email: '', origen: 'salon', estado: 'nuevo', proximo_contacto: null, descartado: null, notas: '', vendedor_id: YO, creado_por: YO, creado,
  b_tipo: '', b_marca: '', b_modelo: '', b_anio_desde: null, b_anio_hasta: null, b_km_max: null, b_precio_max: null, b_moneda: 'USD', b_color: '', b_combustible: '', b_transmision: '', b_otros: '', ...d });
const COROLLA = id(11); const KA = id(12); const UNO = id(13); const RARO = id(14);
const CARLA = id(21); const DIEGO = id(22); const ELENA = id(23);
const inicial = () => ({
  miembros: [{ user_id: YO, nombre: 'Usuario de prueba', email: 'demo@engel.local', rol: 'admin', activo: true, creado }],
  vehiculos: [auto(11, { dominio: 'AB123CD', marca: 'Toyota', modelo: 'Corolla' }), auto(12, { dominio: 'ABC123', marca: 'Ford', modelo: 'Ka', publicado: true }),
    auto(13, { dominio: 'AAA111', marca: 'Fiat', modelo: 'Uno', anio: 2012, archivado: true }), auto(14, { dominio: 'AE321FG', marca: 'Toyota', modelo: 'Etios', tipo: 'hatchback', km: 62, precio: 14500, moneda: 'ARS' })],
  interesados: [persona(21, 'Carla Prueba', { telefono: '11 5555-0101', b_marca: 'Toyota', b_modelo: 'Corolla' }), persona(22, 'Diego Prueba', { telefono: '11 5555-0202', b_marca: 'Toyota', b_modelo: 'Corolla' }),
    persona(23, 'Elena Prueba', { telefono: '4555', b_marca: 'Toyta', b_modelo: 'Hilux' })],
  // El Ka ya se vendio y se entrego en octubre
  ventas: [{ id: id(31), vehiculo_id: KA, vendedor_id: YO, interesado_id: null, cliente_nombre: 'Fabio Viejo', cliente_contacto: '', fecha_venta: '2026-10-05', fecha_entrega: '2026-10-08', estado: 'entregado', notas: '', creado: '2026-10-05T13:00:00.000Z', creado_por: YO }],
  permutas: [], documentos: [], archivos: [], fotos: [], infracciones: [], oportunidades: [], proveedores: [], contactos: [], municipios: [], config: [], auditoria: [],
});

const navegador = await chromium.launch();
const errores = [];
let hechas = 0;
const cola = []; // cada paso usa su propio navegador y sus datos: se corren de a cuatro
const paso = (nombre, fn, op) => cola.push([nombre, fn, op]);
async function correr(nombre, fn, { hash = '', datos = inicial() } = {}) {
  const ctx = await navegador.newContext({ viewport: { width: ancho, height: 800 }, isMobile: ancho < 700, hasTouch: ancho < 700, serviceWorkers: 'block' });
  await ctx.clock.setFixedTime(AHORA);
  await ctx.route('**/*', async r => {
    const ruta = new URL(r.request().url()).pathname.slice(1);
    try { await r.fulfill({ body: await readFile(join(RAIZ, ruta)), headers: { 'content-type': TIPOS[extname(ruta)] || 'application/octet-stream', 'content-security-policy': CSP } }); } catch { await r.fulfill({ status: 404, body: 'no' }); }
  });
  await ctx.addInitScript(d => { if (!localStorage.getItem('engel-demo-db')) { localStorage.setItem('engel-demo-db', d); localStorage.setItem('engel-demo-sesion', '1'); } }, JSON.stringify(datos));
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', e => errores.push(`${nombre}: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/version\.json|404/.test(m.text())) errores.push(`${nombre}: ${m.text()}`); });
  try {
    await p.goto(`${SITIO}/crm.html?demo#/${hash}`);
    await p.waitForSelector('#vista h1');
    await fn(p);
    const [ancho1, ancho2] = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    assert.ok(ancho1 <= ancho2 + 1, `la pantalla se corre de costado (${ancho1} > ${ancho2})`);
    hechas++;
  } catch (e) {
    console.error(`✗ ${nombre}\n  ${e.message.split('\n').slice(0, 14).join('\n  ')}`);
    await p.screenshot({ path: new URL(`captura-carga-${cola.length}.png`, import.meta.url).pathname }).catch(() => {});
    process.exitCode = 1;
  } finally { await ctx.close(); }
}
const base = p => p.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')));
const guardado = async p => { await p.waitForTimeout(50); await p.waitForFunction(() => document.querySelector('#estado-guardado')?.textContent.trim() === 'Guardado'); };
const ir = async (p, hash) => { await p.evaluate(h => { location.hash = `#/${h}`; }, hash); };
const ok = p => p.click('dialog[open] button[value=ok]');
const no = p => p.click('dialog[open] button[value=cancelar]');
const uno = (d, t, x) => d[t].find(f => f.id === x);
const listo = async (p, fn, arg) => { await guardado(p); await p.waitForFunction(fn, arg, { timeout: 5000 }); return base(p); };

// ------------------------------ Un auto que vuelve ------------------------------
paso('un auto que ya se vendio entra en permuta y, si se saca la permuta, vuelve a figurar vendido', async p => {
  await p.click('[data-c=cliente_nombre]');
  await p.fill('[data-c=cliente_nombre]', 'Gina Nueva');
  await p.fill('#buscar-auto', 'corolla');
  await p.click('.sugerencias button, .sugerencias li');
  await p.click('#mas-perm');
  await p.fill('.permuta-nueva [data-c=dominio]', 'abc 123');
  await p.waitForSelector('.nota-perm:has-text("ya se había vendido a Fabio Viejo (05/10/2026)")');
  await p.click('#form button[type=submit]');
  await p.waitForSelector('#titulo:has-text("Venta: AB123CD")');
  let d = await listo(p, () => JSON.parse(localStorage.getItem('engel-demo-db')).permutas.length === 1);
  assert.equal(uno(d, 'ventas', id(31)).auto_volvio, true);
  const ka = uno(d, 'vehiculos', KA);
  assert.deepEqual([ka.archivado, ka.tenencia, ka.titular, ka.precio, ka.publicado], [false, 'propio', 'Gina Nueva', null, false], 'entra como recien llegado: sin publicar y sin el precio viejo');
  await ir(p, 'vehiculos');
  await p.waitForSelector('.tabla-autos tr:has-text("Ford Ka"):has-text("En stock")');
  await ir(p, 'ventas');
  await p.click('tbody a:has-text("Corolla")');
  await p.click('.permuta summary');
  await p.click('[data-quitar]');
  assert.match(await p.textContent('dialog[open]'), /Vuelve a figurar como vendido a Fabio Viejo/);
  await ok(p);
  d = await listo(p, () => !JSON.parse(localStorage.getItem('engel-demo-db')).permutas.length);
  assert.equal(uno(d, 'ventas', id(31)).auto_volvio, false);
}, { hash: 'venta/nueva' });

paso('cargar un auto que ya esta: el vendido o archivado se ofrece ingresar de nuevo; el que esta en stock no se repite', async p => {
  const cargar = async dominio => { await p.click('#nuevo'); await p.fill('dialog input[name=dominio]', dominio); await ok(p); };
  await cargar('ABC123');
  await p.waitForSelector('dialog[open]:has-text("se vendió a Fabio Viejo el 05/10/2026. ¿Volvió a entrar?")');
  await no(p);
  await p.waitForSelector('#titulo:has-text("Ford Ka")');
  assert.equal(uno(await base(p), 'ventas', id(31)).auto_volvio, undefined, 'si dice que no, no cambia nada');
  await ir(p, 'vehiculos');
  await cargar('AAA111');
  await p.waitForSelector('dialog[open]:has-text("está archivado. ¿Volvió a entrar?")');
  await ok(p);
  await p.waitForSelector('#titulo:has-text("Fiat Uno")');
  await listo(p, x => JSON.parse(localStorage.getItem('engel-demo-db')).vehiculos.find(v => v.id === x).archivado === false, UNO);
  await ir(p, 'vehiculos');
  await cargar('AB123CD');
  await p.waitForSelector('.aviso:has-text("AB123CD"):has-text("ya está cargado")');
  assert.equal((await base(p)).vehiculos.length, 4);
}, { hash: 'vehiculos' });

// ------------------------------ La venta que se cae ------------------------------
const conVenta = () => {
  const d = inicial();
  d.ventas.push({ id: id(32), vehiculo_id: COROLLA, vendedor_id: YO, interesado_id: CARLA, cliente_nombre: 'Carla Prueba', cliente_contacto: '11 5555-0101', fecha_venta: '2026-12-10', fecha_entrega: null, estado: 'en_proceso', notas: '', creado: '2026-12-10T13:00:00.000Z', creado_por: YO });
  uno(d, 'interesados', CARLA).estado = 'compro';
  d.oportunidades.push({ clave: `${CARLA}:v:${COROLLA}`, comprador_id: CARLA, vehiculo_id: COROLLA, oferente_id: null, estado: 'concretada', notas: '', proximo_contacto: null, creado, actualizado: creado });
  uno(d, 'vehiculos', UNO).archivado = false; // lo entrego Carla en parte de pago
  d.permutas.push({ id: id(41), venta_id: id(32), vehiculo_id: UNO, creado: '2026-12-10T13:00:00.000Z' });
  return d;
};
paso('una venta que se cancela: el cliente vuelve a Interesados con fecha, y la permuta sale del stock si se devolvio', async p => {
  await p.selectOption('#f-venta [data-c=estado]', 'cancelado');
  await p.waitForSelector('dialog[open]:has-text("¿Se cayó la venta?")');
  assert.match(await p.textContent('dialog[open]'), /Carla Prueba sigue buscando auto: vuelve a Interesados, para contactar el miércoles 16\/12/);
  await no(p);
  await p.waitForFunction(() => document.querySelector('#f-venta [data-c=estado]').value === 'en_proceso'); // se arrepintio: queda como estaba
  assert.equal(uno(await base(p), 'ventas', id(32)).estado, 'en_proceso');
  await p.selectOption('#f-venta [data-c=estado]', 'cancelado');
  await p.check('dialog[open] [name=devuelto]');
  await ok(p);
  let d = await listo(p, x => JSON.parse(localStorage.getItem('engel-demo-db')).ventas.find(v => v.id === x).estado === 'cancelado', id(32));
  const carla = uno(d, 'interesados', CARLA);
  assert.deepEqual([carla.estado, carla.proximo_contacto], ['seguimiento', '2026-12-16']);
  assert.equal(d.oportunidades.find(o => o.clave === `${CARLA}:v:${COROLLA}`).estado, 'negociando');
  assert.equal(uno(d, 'vehiculos', UNO).archivado, true);
  assert.match(await p.textContent('#sub'), /Cancelado/);
  await ir(p, 'interesados');
  await p.waitForSelector('.fila-persona:has-text("Carla Prueba"):has-text("Mañana")');
  // La venta sigue: todo vuelve a como estaba
  await ir(p, `venta/${id(32)}`);
  await p.selectOption('#f-venta [data-c=estado]', 'en_proceso');
  d = await listo(p, x => JSON.parse(localStorage.getItem('engel-demo-db')).vehiculos.find(v => v.id === x).archivado === false, UNO);
  assert.equal(uno(d, 'interesados', CARLA).estado, 'compro');
  assert.equal(d.oportunidades.find(o => o.clave === `${CARLA}:v:${COROLLA}`).estado, 'concretada');
}, { hash: `venta/${id(32)}`, datos: conVenta() });

paso('una venta cancelada no puede seguir si el auto ya se vendio en otra', async p => {
  await p.selectOption('#f-venta [data-c=estado]', 'en_proceso');
  await p.waitForSelector('.aviso:has-text("Ese auto ya se vendió a Hugo Otro")');
  assert.equal(await p.inputValue('#f-venta [data-c=estado]'), 'cancelado');
  assert.equal(uno(await base(p), 'ventas', id(32)).estado, 'cancelado');
}, { hash: `venta/${id(32)}`, datos: (() => {
  const d = conVenta();
  uno(d, 'ventas', id(32)).estado = 'cancelado';
  d.ventas.push({ ...uno(d, 'ventas', id(32)), id: id(33), interesado_id: null, cliente_nombre: 'Hugo Otro', estado: 'en_proceso', fecha_venta: '2026-12-12' });
  return d;
})() });

paso('cambiar el cliente de la venta: el anterior vuelve a Interesados y el nuevo figura que compro', async p => {
  await p.selectOption('#f-venta [data-c=interesado_id]', DIEGO);
  await p.waitForSelector('.aviso:has-text("Carla Prueba vuelve a figurar en Interesados")');
  const d = await listo(p, x => JSON.parse(localStorage.getItem('engel-demo-db')).interesados.find(i => i.id === x).estado === 'compro', DIEGO);
  assert.equal(uno(d, 'interesados', CARLA).estado, 'seguimiento');
}, { hash: `venta/${id(32)}`, datos: conVenta() });

paso('borrar una venta: avisa que pasa y el cliente sigue en Interesados', async p => {
  await p.click('#borrar');
  assert.match(await p.textContent('dialog[open]'), /El vehículo y sus papeles vuelven al stock/);
  assert.equal(await p.isChecked('dialog[open] [name=sigue]'), true);
  await ok(p);
  await p.waitForSelector('h1:has-text("Ventas")');
  const d = await listo(p, () => JSON.parse(localStorage.getItem('engel-demo-db')).ventas.length === 1);
  assert.equal(uno(d, 'interesados', CARLA).estado, 'seguimiento');
  assert.equal(uno(d, 'vehiculos', UNO).archivado, false, 'la permuta queda en stock salvo que se diga que se devolvio');
  assert.equal(d.permutas.length, 0);
}, { hash: `venta/${id(32)}`, datos: conVenta() });

paso('venta nueva con el telefono de un interesado: se pregunta si es el mismo', async p => {
  await p.fill('[data-c=cliente_nombre]', 'Carla P.');
  await p.fill('[data-c=cliente_contacto]', '+54 9 11 5555 0101');
  await p.click('#form button[type=submit]');
  await p.waitForSelector('dialog[open]:has-text("Carla Prueba está en Interesados con ese teléfono")');
  await ok(p);
  await p.waitForSelector('#titulo:has-text("Venta: AB123CD")');
  const d = await listo(p, x => JSON.parse(localStorage.getItem('engel-demo-db')).interesados.find(i => i.id === x).estado === 'compro', CARLA);
  assert.equal(d.ventas.at(-1).interesado_id, CARLA);
}, { hash: `venta/nueva/${COROLLA}` });

// ------------------------------ Datos raros y repetidos ------------------------------
paso('un dato que parece un error se avisa al lado, se corrige con un boton y se puede deshacer', async p => {
  await p.waitForSelector('.campo:has([data-c=km]) .revisar:has-text("¿le faltan los ceros?")');
  await p.click('.campo:has([data-c=km]) [data-corregir]');
  await p.waitForFunction(() => document.querySelector('[data-c=km]').value === '62.000');
  await p.click('.aviso button:has-text("Deshacer")');
  await p.waitForFunction(() => document.querySelector('[data-c=km]').value === '62');
  // Mientras se escribe no molesta; al salir del campo, si
  await p.fill('[data-c=km]', '71');
  await p.waitForTimeout(1000);
  assert.equal(await p.locator('.campo:has([data-c=km]) .revisar').count(), 0);
  await p.click('#titulo');
  await p.waitForSelector('.campo:has([data-c=km]) .revisar:has-text("Dice 71 km")');
  await p.fill('[data-c=km]', '71.500');
  await p.click('#titulo');
  await p.waitForFunction(() => !document.querySelector('.campo:has([data-c=km]) .revisar'));
  assert.equal(uno(await listo(p, () => true), 'vehiculos', RARO).km, 71500);
  // El precio en la otra moneda
  await p.click('.pestanas a:has-text("Catálogo")');
  await p.click('.revisar button:has-text("Pasar a dólares")');
  await listo(p, x => JSON.parse(localStorage.getItem('engel-demo-db')).vehiculos.find(v => v.id === x).moneda === 'USD', RARO);
}, { hash: `vehiculo/${RARO}` });

paso('listado "Datos para revisar" en Interesados', async p => {
  await p.waitForFunction(() => document.querySelector('#estado option[value=revisar]').textContent === 'Datos para revisar (1)');
  await p.selectOption('#estado', 'revisar');
  assert.equal(await p.locator('.fila-persona').count(), 1);
  assert.match(await p.textContent('.fila-persona'), /Elena Prueba.*"Toyta": ¿es Toyota\?.*El teléfono parece incompleto/s);
  await p.click('.fila-persona button:has-text("Poner Toyota")');
  await p.waitForFunction(() => !/Toyta/.test(document.querySelector('.fila-persona').textContent));
  assert.equal(uno(await listo(p, () => true), 'interesados', ELENA).b_marca, 'Toyota');
}, { hash: 'interesados' });

paso('nuevo interesado con el telefono de otro: se avisa sin trabar', async p => {
  await p.click('#nuevo');
  await p.fill('dialog [name=nombre]', 'Dieguito');
  await p.fill('dialog [name=telefono]', '1155550');
  assert.equal(await p.locator('dialog .nota:visible').count(), 0);
  await p.fill('dialog [name=telefono]', '0115555-0202');
  await p.waitForSelector('dialog .nota:has-text("Diego Prueba ya está cargado (quiere comprar, nuevo)")');
  await p.click('dialog [data-ver]');
  await p.waitForSelector('h1:has-text("Diego Prueba")');
  assert.equal(await p.locator('dialog').count(), 0);
  assert.equal((await base(p)).interesados.length, 3);
}, { hash: 'interesados' });

paso('las mismas infracciones cargadas dos veces no se duplican', async p => {
  const cargar = async n => { await p.fill('#n-dom', 'ab 123 cd'); await p.fill('#n-mun', 'La Plata'); await p.fill('#n-cant', String(n)); await p.click('#form-nueva button'); };
  await cargar(2);
  await p.waitForSelector('.grupo-multas:has-text("2 sin resolver")');
  await cargar(1);
  await p.waitForSelector('dialog[open]:has-text("AB123CD ya tiene 2 sin resolver en La Plata. ¿Le sumo 1 más?")');
  await no(p);
  assert.equal((await base(p)).infracciones.length, 1);
  await p.click('#form-nueva button');
  await ok(p);
  await p.waitForSelector('.grupo-multas:has-text("3 sin resolver")');
  assert.deepEqual((await listo(p, () => true)).infracciones.map(i => i.cantidad), [3]);
}, { hash: 'infracciones' });

paso('importador: se ve cada dato con formato, cuales hay que revisar y no se repite lo que ya esta', async p => {
  await p.fill('#pegar', 'Patente;Marca;Modelo;Año;Km;Precio\nAE456HJ;Toyota;Corolla XEI;2019;62 mil;18.500\nAF001AA;Fiat;Cronos;2021;45;16000000\nAB123CD;Toyota;Corolla;2019;70000;15000');
  await p.waitForSelector('#previa tr:has-text("Corolla")');
  const texto = async s => (await p.innerText(s)).replace(/\s+/g, ' ');
  assert.match(await texto('#resumen'), /2 vehículos nuevos para cargar 1 ya existe en el CRM/);
  assert.match(await texto('#previa'), /AE456HJ.*Toyota.*Corolla.*62\.000.*US\$ 18\.500/);
  assert.match(await texto('#raros'), /Un vehículo tiene datos para revisar.*Fiat Cronos 2021: Dice 45 km y es 2021/);
  await p.click('#importar');
  await p.waitForSelector('#resultado:has-text("2")');
  const d = await listo(p, () => JSON.parse(localStorage.getItem('engel-demo-db')).vehiculos.length === 6);
  assert.deepEqual(d.vehiculos.slice(-2).map(v => [v.dominio, v.marca, v.modelo, v.version, v.km, v.precio, v.moneda]),
    [['AE456HJ', 'Toyota', 'Corolla', 'XEI', 62000, 18500, 'USD'], ['AF001AA', 'Fiat', 'Cronos', '', 45, 16000000, 'ARS']]);
  await ir(p, 'vehiculos');
  await p.waitForFunction(() => document.querySelector('#estado option[value=revisar]').textContent === 'Datos para revisar (2)');
}, { hash: 'importar' });

paso('lo que la base no acepta vacio vuelve a su valor: la fecha de una venta y la cantidad de infracciones', async p => {
  await p.click('.fecha-campo:has([data-c=fecha_venta]) .fecha-btn');
  await p.click('.fecha-calendario [data-dia=""]');
  await p.waitForSelector('.aviso:has-text("no puede quedar vacía")');
  assert.deepEqual([await p.inputValue('[data-c=fecha_venta]'), await p.inputValue('.fecha-campo:has([data-c=fecha_venta]) .fecha-texto')], ['2026-10-05', '05/10/2026']);
  // La de entrega si se puede borrar
  await p.click('.fecha-campo:has([data-c=fecha_entrega]) .fecha-btn');
  await p.click('.fecha-calendario [data-dia=""]');
  let d = await listo(p, () => JSON.parse(localStorage.getItem('engel-demo-db')).ventas[0].fecha_entrega === null);
  assert.equal(d.ventas[0].fecha_venta, '2026-10-05');
  await ir(p, 'infracciones');
  await p.fill('.fila-multa [data-c=cantidad]', '');
  await p.waitForTimeout(900);
  await p.press('.fila-multa [data-c=cantidad]', 'Tab');
  assert.equal(await p.inputValue('.fila-multa [data-c=cantidad]'), '3');
  await p.fill('.fila-multa [data-c=cantidad]', '5');
  await p.press('.fila-multa [data-c=cantidad]', 'Tab');
  d = await listo(p, () => JSON.parse(localStorage.getItem('engel-demo-db')).infracciones[0].cantidad === 5);
}, { hash: `venta/${id(31)}`, datos: { ...inicial(), infracciones: [{ id: id(61), dominio: 'AB123CD', municipio: 'La Plata', cantidad: 3, estado: 'impaga', responsable: '', detalles: '', creado }] } });

paso('los buscadores encuentran con varias palabras y con el telefono escrito de otra forma', async p => {
  const buscar = async (texto, cuantos) => { await p.fill('#buscar', texto); await p.waitForFunction(n => document.querySelectorAll('#lista [data-id], #lista tr[data-href]').length === n, cuantos); };
  await buscar('corolla 2019', 1);
  await buscar('ab123cd toyota', 1);
  await buscar('corolla 2018', 0);
  await ir(p, 'interesados');
  await p.waitForSelector('.fila-persona');
  await buscar('+54 9 11 5555-0202', 1);
  assert.match(await p.textContent('.fila-persona'), /Diego Prueba/);
  await buscar('carla corolla', 1);
  await ir(p, 'ventas');
  await p.waitForSelector('#lista tr[data-href]');
  await buscar('fabio ka', 1);
  await buscar('fabio gol', 0);
}, { hash: 'vehiculos' });

paso('un papel adjunto se abre igual si el navegador frena la ventana nueva (iPhone)', async p => {
  await p.evaluate(() => { window.abiertas = []; window.open = (...a) => { window.abiertas.push(a[0]); return null; }; });
  await p.click('[data-abrir]');
  await p.click('.aviso:has-text("Título AB123CD.pdf: listo para abrir") .aviso-boton');
  const abiertas = await p.evaluate(() => window.abiertas);
  assert.equal(abiertas.length, 2);
  assert.equal(abiertas[0], abiertas[1]);
}, { hash: `vehiculo/${COROLLA}/papeles`, datos: { ...inicial(), archivos: [{ id: id(71), vehiculo_id: COROLLA, item: 'titulo', nombre: 'Título AB123CD.pdf', path: `${COROLLA}/titulo/x.pdf`, tamano: 10, tipo_mime: 'application/pdf', creado }] } });

paso('Ajustes: se guarda al salir del campo y avisa si el WhatsApp del catalogo esta incompleto', async p => {
  await p.fill('[data-c=whatsapp]', '2345');
  await p.press('[data-c=whatsapp]', 'Tab');
  await p.waitForSelector('#f-config .revisar:has-text("El teléfono parece incompleto")');
  await p.fill('[data-c=whatsapp]', '11 2345 6789');
  await p.press('[data-c=whatsapp]', 'Tab');
  await listo(p, () => JSON.parse(localStorage.getItem('engel-demo-db')).config.find(c => c.clave === 'whatsapp')?.valor === '11 2345 6789');
  assert.equal(await p.locator('#f-config .revisar').count(), 0);
}, { hash: 'ajustes' });

// ------------------------------ Fotos e historial ------------------------------
paso('las fotos se suben sin los datos que les pone el celular (lugar, fecha, equipo), aunque sean chicas', async p => {
  const jpg = Buffer.from(await p.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 60, height: 40 });
    c.getContext('2d').fillRect(0, 0, 30, 20);
    return c.toDataURL('image/jpeg', 0.5).split(',')[1];
  }), 'base64');
  const datos = Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\0\0\0\0\0GPS-SECRETO -34.6037 -58.3816', 'latin1');
  const largo = Buffer.alloc(2);
  largo.writeUInt16BE(datos.length + 2);
  const conLugar = Buffer.concat([jpg.subarray(0, 2), Buffer.from([0xff, 0xe1]), largo, datos, jpg.subarray(2)]);
  await p.setInputFiles('[data-fotos]', { name: 'IMG_AB123CD.jpg', mimeType: 'image/jpeg', buffer: conLugar });
  const d = await listo(p, () => JSON.parse(localStorage.getItem('engel-demo-db')).fotos.length === 1);
  const subida = Buffer.from(await p.evaluate(x => JSON.parse(localStorage.getItem('engel-demo-archivos'))[`fotos/${x}`].split(',')[1], d.fotos[0].path), 'base64');
  assert.ok(subida.length > 200 && subida[0] === 0xff && subida[1] === 0xd8, 'es una foto JPG');
  assert.equal(subida.includes('GPS-SECRETO') || subida.includes('Exif'), false);
  assert.doesNotMatch(d.fotos[0].path, /AB123CD/i, 'la patente tampoco va en el nombre del archivo');
}, { hash: `vehiculo/${COROLLA}/publicar` });

paso('el historial se entiende: nombres en vez de codigos, y al filtrar trae todo lo de esa clase', async p => {
  await p.waitForSelector('.historial li');
  const texto = (await p.innerText('#lista')).replace(/\s+/g, ' ');
  assert.match(texto, /modificó interesado: Carla Prueba/);
  assert.match(texto, /volver a contactar: \(vacío\) → 16\/12\/2026/);
  assert.match(texto, /estado: Nuevo → En seguimiento/);
  assert.match(texto, /a quién sigue: \(vacío\) → Usuario de prueba/);
  assert.match(texto, /creó contacto: Carla Prueba/);
  assert.match(texto, /borró vehículo: AZ999ZZ/);
  assert.doesNotMatch(texto, /00000000-|undefined|null|\[object/);
  // Un cambio viejo de Ventas no aparece entre los ultimos de todo, pero si al elegir Venta
  assert.doesNotMatch(texto, /cliente: Fabio → Fabio Viejo/);
  await p.selectOption('#tabla', 'ventas');
  await p.waitForSelector('#lista:has-text("cliente: Fabio → Fabio Viejo")');
  await p.selectOption('#tabla', '');
  await p.click('#mas');
  await p.waitForSelector('#lista:has-text("cliente: Fabio → Fabio Viejo")');
}, { hash: 'historial', datos: (() => {
  const d = inicial();
  const de = (tabla, registro, accion, cambios) => d.auditoria.push({ id: d.auditoria.length + 1, fecha: '2026-12-01T12:00:00.000Z', usuario: YO, tabla, registro, accion, cambios });
  de('ventas', id(31), 'modificar', { cliente_nombre: { antes: 'Fabio', despues: 'Fabio Viejo' } });
  for (let k = 0; k < 320; k++) de('vehiculos', COROLLA, 'modificar', { km: { antes: k, despues: k + 1 } });
  de('interesados', CARLA, 'modificar', { proximo_contacto: { antes: null, despues: '2026-12-16' }, estado: { antes: 'nuevo', despues: 'seguimiento' } });
  de('miembros', YO, 'modificar', { sigue: { antes: [], despues: [YO] } });
  de('contactos', id(51), 'crear', { id: id(51), interesado_id: CARLA, fecha: '2026-12-01', medio: 'llamada' });
  de('vehiculos', id(99), 'borrar', { id: id(99), dominio: 'AZ999ZZ', marca: 'Fiat', modelo: 'Uno', version: '', anio: 2012 });
  return d;
})() });

// ------------------------------ Muchos datos juntos ------------------------------
paso('con cientos de coincidencias nuevas abre enseguida, anota todos los avisos y las muestra de a tandas', async p => {
  const d = await listo(p, () => document.querySelectorAll('#lista .oportunidad').length === 50);
  const nuevas = d.oportunidades.filter(o => o.estado === 'nueva');
  assert.equal(nuevas.length, 40 * 12, 'queda anotado que las vio todas');
  assert.ok(nuevas.every(o => o.avisado && o.avisado_a && o.clave === `${o.comprador_id}:v:${o.vehiculo_id}`));
  assert.match((await p.textContent('#lista > .acciones')).replace(/\s+/g, ' '), /Se ven 50 de 480\. Ver 50 más/);
  await p.click('#lista [data-mas-ops]');
  assert.equal(await p.locator('#lista .oportunidad').count(), 100);
  await p.selectOption('#estado', 'concretada');
  assert.equal(await p.locator('#lista .oportunidad').count(), 0);
  await p.selectOption('#estado', 'pendientes');
  assert.equal(await p.locator('#lista .oportunidad').count(), 50, 'al cambiar el filtro se empieza de nuevo');
}, { hash: 'oportunidades', datos: (() => {
  const d = inicial();
  d.vehiculos = Array.from({ length: 12 }, (_, n) => auto(300 + n, { marca: 'Toyota', modelo: 'Corolla' }));
  d.interesados = Array.from({ length: 40 }, (_, n) => persona(400 + n, `Cliente ${n}`, { b_marca: 'Toyota', b_modelo: 'Corolla' }));
  d.ventas = [];
  return d;
})() });

await Promise.all([1, 2, 3, 4].map(async () => { for (let x; (x = cola.shift());) await correr(...x); }));
await navegador.close();
assert.deepEqual(errores, []);
if (!process.exitCode) console.log(`CARGA OK (${ancho}: ${hechas} pasos)`);
