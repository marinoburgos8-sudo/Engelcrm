// Recorrido completo en un navegador real (modo prueba, sin Supabase).
// Uso: node tests/recorrido.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// require() respeta NODE_PATH (sirve si Playwright esta instalado globalmente)
const { chromium } = createRequire(import.meta.url)('playwright');

const RAIZ = new URL('../web/', import.meta.url).pathname;
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
// "CRM viejo" de mentira para probar el codigo de exportacion: una pagina con
// sesion guardada y una base (REST) con autos y ventas relacionadas.
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const VIEJO_ANON = `${b64u({ alg: 'HS256' })}.${b64u({ role: 'anon', iss: 'supabase' })}.firma`;
const VIEJO_TABLAS = {
  autos: [{ id: 7, patente: 'AA111BB', marca: 'Renault', modelo: 'Sandero', anio: 2018, km: 70000, tenencia: 'propio' },
    { id: 8, patente: 'AC222DD', marca: 'Chevrolet', modelo: 'Onix', anio: 2020, km: 30000, tenencia: 'consigna', titular: 'Ruiz' }],
  ventas: [{ id: 1, auto_id: 7, cliente: 'Pedro Gil', fecha_venta: '2025-10-01', estado: 'entregado' }],
};
function viejo(req, res, ruta) {
  if (ruta === 'viejo/index.html') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<!doctype html><title>CRM viejo</title><script src="/viejo/config.js"></script><p>CRM viejo</p>');
    return true;
  }
  if (ruta === 'viejo/config.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' });
    res.end(`window.CONFIG = { url: 'x', anon: '${VIEJO_ANON}' };`);
    return true;
  }
  if (ruta.startsWith('rest/v1')) {
    if (req.headers.apikey !== VIEJO_ANON || !/^Bearer /.test(req.headers.authorization || '')) { res.writeHead(401); res.end('{}'); return true; }
    const t = ruta.split('/')[2];
    res.writeHead(t && !VIEJO_TABLAS[t] ? 404 : 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(!t ? { definitions: { autos: {}, ventas: {} } } : VIEJO_TABLAS[t] || {}));
    return true;
  }
  return false;
}

const servidor = createServer(async (req, res) => {
  const ruta = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
  if (viejo(req, res, ruta)) return;
  try {
    const datos = await readFile(join(RAIZ, ruta));
    res.writeHead(200, { 'content-type': TIPOS[extname(ruta)] || 'application/octet-stream' });
    res.end(datos);
  } catch {
    res.writeHead(404);
    res.end('no');
  }
});
await new Promise(ok => servidor.listen(0, ok));
const BASE = `http://localhost:${servidor.address().port}`;

// Imagen PNG chica y un PDF minimo para probar subidas
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
const PDF = Buffer.from('%PDF-1.1\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

const navegador = await chromium.launch();
const errores = [];
let paso = '';
const cuidar = p => {
  p.on('pageerror', e => errores.push(`[${paso}] ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|jszip|cdnjs/i.test(m.text())) errores.push(`[${paso}] consola: ${m.text()}`); });
};

async function correr(viewport) {
  const ctx = await navegador.newContext({ viewport, deviceScaleFactor: 1 });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ctx.route(/wa\.me/, r => r.fulfill({ body: 'whatsapp' }));
  const page = await ctx.newPage();
  cuidar(page);
  page.on('dialog', d => d.accept());
  const guardado = () => page.waitForFunction(() => document.querySelector('#estado-guardado')?.textContent.includes('Guardado'));
  const sinScroll = async donde => {
    const r = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    assert.ok(r[0] <= r[1] + 1, `scroll horizontal en ${donde} (${r[0]} > ${r[1]})`);
  };
  const enMenu = async nombre => {
    if (viewport.width < 861) await page.click('#btn-menu');
    await page.click(`#menu a:has-text("${nombre}")`);
  };

  paso = 'login';
  await page.goto(`${BASE}/index.html?demo`);
  await page.waitForSelector('#login-demo:not([hidden])');
  await page.click('#ir-olvide');
  await page.fill('#email-olvide', 'demo@engel.local');
  await page.click('#form-olvide button[type=submit]');
  await page.waitForSelector('#olvide-msg:has-text("te llega un mail")');
  await page.click('#volver-login');
  await page.waitForSelector('#form-login:not([hidden])');
  await page.fill('#email', 'demo@engel.local');
  await page.fill('#clave', 'x');
  await page.click('#form-login button[type=submit]');
  await page.waitForSelector('#app:not([hidden])');
  await page.waitForSelector('text=Link del catálogo');
  await sinScroll('panel');

  paso = 'cargar vehiculo';
  await enMenu('Vehículos');
  await page.click('#nuevo');
  await page.fill('dialog input[name=dominio]', 'ab 123 cd');
  await page.fill('dialog input[name=marca]', 'Toyota');
  await page.fill('dialog input[name=modelo]', 'Corolla');
  await page.fill('dialog input[name=anio]', '2019');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('#titulo:has-text("Toyota Corolla 2019")');
  assert.match(await page.textContent('#subtitulo'), /AB 123 CD/);
  await page.fill('[data-c=km]', '62000');
  await page.fill('[data-c=color]', 'Blanco');
  await page.selectOption('[data-c=combustible]', 'Nafta');
  await page.selectOption('[data-c=tenencia]', 'consigna');
  await page.waitForSelector('[data-c=consignante_contacto]');
  await page.fill('[data-c=titular]', 'Pérez SECRETO');
  await page.fill('[data-c=consignante_contacto]', '11 2222 9999');
  await page.click('main h1');
  await guardado();
  await sinScroll('ficha vehiculo');

  paso = 'papeles';
  await page.click('.pestanas a:has-text("Papeles")');
  await page.selectOption('.doc[data-item=titulo] [data-doc=estado]', 'listo');
  await page.setInputFiles('.doc[data-item=f08] [data-subir]', { name: 'formulario 08.pdf', mimeType: 'application/pdf', buffer: PDF });
  await page.waitForSelector('.doc[data-item=f08] .adjunto:has-text("formulario 08.pdf")');
  await guardado();

  paso = 'publicar';
  await page.click('.pestanas a:has-text("Catálogo")');
  await page.check('#f-cat [data-c=publicado]');
  await page.fill('#f-cat [data-c=precio]', '18000');
  await page.selectOption('#f-cat [data-c=moneda]', 'USD');
  await page.fill('#f-cat [data-c=descripcion]', 'Único dueño, impecable.');
  await page.setInputFiles('[data-fotos]', [{ name: 'a.png', mimeType: 'image/png', buffer: PNG }, { name: 'b.png', mimeType: 'image/png', buffer: PNG }]);
  await page.waitForFunction(() => document.querySelectorAll('.fotos .foto img').length === 2);
  await page.click('main h1');
  await guardado();
  await page.click('[data-copiar=mp]');
  const textoMp = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(textoMp, /Toyota Corolla/);
  assert.match(textoMp, /US\$ 18\.000/);
  assert.doesNotMatch(textoMp, /SECRETO/);
  await page.click('[data-copiar=ml]');
  assert.doesNotMatch(await page.evaluate(() => navigator.clipboard.readText()), /https?:/, 'ML no admite links');

  paso = 'interesado';
  await enMenu('Interesados');
  await page.click('#nuevo');
  await page.fill('dialog input[name=nombre]', 'Carlos Pérez');
  await page.fill('dialog input[name=telefono]', '011 15 6789-0123');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('#f-busca');
  await page.fill('#f-busca [data-c=b_marca]', 'toyota');
  await page.fill('#f-busca [data-c=b_km_max]', '90000');
  await page.click('main h1');
  await page.waitForSelector('#coinciden a:has-text("Toyota Corolla 2019")');
  const wa = await page.getAttribute('#coinciden a:has-text("WhatsApp al comprador")', 'href');
  assert.match(wa, /^https:\/\/wa\.me\/5491167890123\?text=/, `link de WhatsApp: ${wa}`);
  await page.fill('#f-busca [data-c=b_km_max]', '50000');
  await page.click('main h1');
  await page.waitForSelector('#coinciden:has-text("no hay nada que coincida")');
  await page.fill('#f-busca [data-c=b_km_max]', '');
  await page.click('main h1');
  await guardado();

  paso = 'alguien quiere vender';
  await enMenu('Interesados');
  await page.click('#nuevo');
  await page.selectOption('dialog select[name=tipo]', 'vende');
  await page.fill('dialog input[name=nombre]', 'Roberto Sánchez');
  await page.fill('dialog input[name=telefono]', '11 3333 4444');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('#f-auto');
  await page.fill('#f-auto [data-c=v_marca]', 'Toyota');
  await page.fill('#f-auto [data-c=v_modelo]', 'Etios');
  await page.fill('#f-auto [data-c=v_anio]', '2019');
  await page.click('main h1');
  await page.waitForSelector('#coinciden .oportunidad:has-text("Carlos Pérez")');
  assert.equal(await page.locator('#coinciden .oportunidad [data-wa]').count(), 2, 'desde quien vende: WhatsApp a las dos partes');
  await guardado();
  await page.waitForFunction(() => document.querySelector('#cont-oportunidades').textContent === '2');

  paso = 'oportunidades';
  await enMenu('Oportunidades');
  await page.waitForFunction(() => document.querySelectorAll('.oportunidad').length === 2).catch(() => {});
  assert.equal(await page.locator('.oportunidad').count(), 2, 'Carlos coincide con el Corolla en consigna y con el Etios de Roberto');
  const corolla = page.locator('.oportunidad:has-text("Corolla")');
  assert.equal(await corolla.locator('[data-wa]').count(), 2, 'consigna: WhatsApp al comprador y al consignante');
  assert.match(await corolla.locator('a:has-text("WhatsApp al consignante")').getAttribute('href'), /wa\.me\/5491122229999/);
  const etios = page.locator('.oportunidad:has-text("Roberto")');
  assert.match(await etios.locator('a:has-text("WhatsApp a quien vende")').getAttribute('href'), /wa\.me\/5491133334444/);
  assert.doesNotMatch(await etios.locator('a:has-text("WhatsApp al comprador")').getAttribute('href'), /Roberto|3333/, 'al comprador no se le pasan los datos de quien vende');
  for (const b of await etios.locator('[data-wa]').all()) await b.click();
  await page.waitForFunction(() => document.querySelector('.oportunidad.op-contactado'));
  await guardado();
  await page.waitForFunction(() => document.querySelector('#cont-oportunidades').textContent === '1');
  await enMenu('Panel');
  await page.waitForSelector('text=Oportunidades nuevas para contactar');

  paso = 'ingresar al stock';
  await page.goto(`${BASE}/index.html?demo#/interesados`);
  await page.click('.pestanas a[data-tipo=vende]');
  await page.click('a:has-text("Roberto Sánchez")');
  await page.click('#ingresar');
  await page.fill('dialog input[name=dominio]', 'AC111BB');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('#titulo:has-text("Toyota Etios 2019")');
  assert.equal(await page.inputValue('[data-c=tenencia]'), 'consigna');
  await page.click('.pestanas a:has-text("Interesados")');
  await page.waitForSelector('.oportunidad:has-text("Carlos Pérez")');
  assert.equal(await page.inputValue('.oportunidad [data-op=estado]'), 'contactado', 'se mantiene lo hecho en la oportunidad');
  await guardado();

  paso = 'catalogo publico';
  const cat = await ctx.newPage();
  cuidar(cat);
  await cat.goto(`${BASE}/catalogo.html?demo`);
  await cat.waitForSelector('.auto:has-text("Toyota Corolla")');
  assert.match(await cat.textContent('.auto'), /US\$ 18\.000/);
  await cat.click('.auto');
  await cat.waitForSelector('.ficha h1:has-text("Toyota Corolla")');
  const textoFicha = await cat.textContent('body');
  assert.doesNotMatch(textoFicha, /SECRETO|AB123CD|AB 123 CD|formulario 08/, 'el catalogo no muestra datos internos');
  assert.equal(await cat.locator('.miniaturas button').count(), 2);
  await cat.click('#volver');
  await cat.waitForSelector('.grilla');

  paso = 'venta';
  await page.goto(`${BASE}/index.html?demo#/venta/nueva`);
  await page.waitForSelector('#dominio');
  await page.fill('#dominio', 'AB12');
  await page.waitForSelector('.sugerencias li:has-text("Toyota Corolla")');
  await page.click('.sugerencias li');
  await page.waitForSelector('#info-auto:has-text("ya está cargado")');
  await page.fill('[data-c=cliente_nombre]', 'Laura Gómez');
  await page.fill('[data-c=fecha_entrega]', '2020-01-01');
  await page.click('#form button[type=submit]');
  await page.waitForSelector('#titulo:has-text("Venta: AB 123 CD")');
  assert.equal(await page.inputValue('.doc[data-item=titulo] [data-doc=estado]'), 'listo', 'los papeles pasan a la venta');
  await page.fill('#dom-perm', 'abc123');
  await page.click('#agregar-perm');
  await page.fill('dialog input[name=marca]', 'Ford');
  await page.fill('dialog input[name=modelo]', 'Ka');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('.permuta:has-text("Ford Ka")');
  await guardado();
  await sinScroll('venta');
  await page.goto(`${BASE}/index.html?demo#/panel`);
  await page.waitForSelector('text=Entregas vencidas');

  paso = 'vendido sale del catalogo';
  await cat.reload();
  await cat.waitForSelector('.vacio');
  assert.doesNotMatch(await cat.textContent('body'), /Corolla/);

  paso = 'borrar venta';
  await page.goto(`${BASE}/index.html?demo#/ventas`);
  await page.click('tbody a');
  await page.click('#borrar');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('h1:has-text("Ventas")');
  await guardado();
  await page.goto(`${BASE}/index.html?demo#/vehiculos`);
  await page.waitForSelector('.tarjeta.auto:has-text("Toyota Corolla")');
  await page.waitForSelector('.tarjeta.auto:has-text("Ford Ka")');
  await cat.reload();
  await cat.waitForSelector('.auto:has-text("Toyota Corolla")');

  paso = 'infracciones';
  await enMenu('Infracciones');
  await page.fill('#n-dom', 'ABC123');
  await page.fill('#n-mun', 'La Plata');
  await page.fill('#n-cant', '2');
  await page.click('#form-nueva button');
  await page.waitForSelector('.grupo-multas:has-text("ABC 123")');
  await page.waitForFunction(() => document.querySelector('#cont-multas').textContent === '1');
  await page.click('[data-detalles]');
  await page.fill('.detalles textarea', 'Acta 123');
  await page.click('main h1');
  await guardado();
  await sinScroll('infracciones');

  paso = 'historial y recarga';
  await page.goto(`${BASE}/index.html?demo#/historial`);
  await page.waitForSelector('.historial li');
  await page.reload();
  await page.goto(`${BASE}/index.html?demo#/vehiculos`);
  await page.waitForSelector('.tarjeta.auto:has-text("Toyota Corolla")');

  paso = 'importar';
  await page.goto(`${BASE}/index.html?demo#/importar`);
  await page.fill('#pegar', 'Patente;Marca;Modelo;Año;Kilometros;Tenencia;Consignante;Cliente;Fecha venta;Estado\nAB 123 CD;Toyota;Corolla;2019;1;consigna;X;;;\nAD999ZZ;Ford;Ranger;2021;45.000;Consignación;Gómez;;;\nAE555AA;Fiat;Cronos;2022;10000;propio;;Ana Paz;15/03/2026;Entregado\n;;;;;;;;;');
  await page.waitForSelector('#resumen:has-text("2 vehículos nuevos")');
  await page.waitForSelector('#resumen:has-text("1 ya existen")');
  assert.equal(await page.inputValue('[data-campo=anio]'), 'Año');
  assert.equal(await page.inputValue('[data-campo=titular]'), 'Consignante');
  await page.click('#importar');
  await page.waitForSelector('#resultado:has-text("2 vehículos nuevos")');
  await page.waitForSelector('#resultado:has-text("1 venta")');
  await guardado();
  await page.goto(`${BASE}/index.html?demo#/vehiculos`);
  await page.selectOption('#estado', 'todos');
  await page.waitForSelector('.tarjeta.auto:has-text("Ford Ranger 2021")');
  await page.click('.tarjeta.auto:has-text("Ford Ranger 2021")');
  assert.equal(await page.inputValue('[data-c=tenencia]'), 'consigna');
  assert.equal(await page.inputValue('[data-c=km]'), '45.000');
  await page.goto(`${BASE}/index.html?demo#/ventas`);
  await page.selectOption('#estado', 'todas');
  await page.waitForSelector('tbody tr:has-text("Ana Paz"):has-text("15/03/2026")');

  paso = 'exportar del CRM viejo';
  const vieja = await ctx.newPage();
  await vieja.goto(`${BASE}/viejo/index.html`);
  const tokenViejo = `${b64u({ alg: 'HS256' })}.${b64u({ iss: `${BASE}/auth/v1`, sub: 'u1' })}.firma`;
  await vieja.evaluate(t => localStorage.setItem('engel-sesion-vieja', JSON.stringify({ access_token: t })), tokenViejo);
  await vieja.reload();
  const { CODIGO_EXPORTAR } = await import('../web/js/exportar-viejo.js');
  const mensajes = [];
  vieja.on('dialog', d => { mensajes.push(d.message()); d.accept(); });
  const [descarga] = await Promise.all([vieja.waitForEvent('download'), vieja.evaluate(c => eval(c), CODIGO_EXPORTAR)]);
  assert.equal(descarga.suggestedFilename(), 'crm-viejo.json');
  const archivoViejo = await descarga.path();
  await vieja.waitForTimeout(200);
  assert.match(mensajes.join(' '), /Listo/, mensajes.join(' '));
  await vieja.close();

  paso = 'importar archivo del CRM viejo';
  await page.goto(`${BASE}/index.html?demo#/importar`);
  await page.setInputFiles('#archivo', archivoViejo);
  await page.waitForSelector('#elegir-lista:not([hidden])');
  await page.selectOption('#lista', 'ventas');
  await page.waitForSelector('#resumen:has-text("1 vehículo nuevo")');
  assert.equal(await page.inputValue('[data-campo=dominio]'), 'autos patente', 'une la venta con su auto');
  await page.click('#importar');
  await page.waitForSelector('#resultado:has-text("1 venta")');
  await page.selectOption('#lista', 'autos');
  await page.waitForSelector('#resumen:has-text("1 vehículo nuevo")');
  await page.waitForSelector('#resumen:has-text("1 ya existen")');
  await page.click('#importar');
  await guardado();
  await page.goto(`${BASE}/index.html?demo#/ventas`);
  await page.selectOption('#estado', 'todas');
  await page.waitForSelector('tbody tr:has-text("Pedro Gil"):has-text("AA 111 BB")');
  await page.goto(`${BASE}/index.html?demo#/vehiculos`);
  await page.waitForSelector('.tarjeta.auto:has-text("Chevrolet Onix 2020")');

  paso = 'admin cambia contraseña';
  await page.goto(`${BASE}/index.html?demo#/usuarios`);
  await page.click('[data-clave]');
  await page.fill('dialog input[name=clave]', 'nueva123');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('.aviso:has-text("Contraseña cambiada")');

  for (const r of ['catalogo', 'ajustes', 'usuarios', 'cuenta', 'interesados']) {
    paso = `pantalla ${r}`;
    await page.goto(`${BASE}/index.html?demo#/${r}`);
    await page.waitForSelector('main h1');
    await sinScroll(r);
  }
  await page.screenshot({ path: `tests/captura-${viewport.width}.png`, fullPage: false });
  await ctx.close();
}

try {
  await correr({ width: 1280, height: 860 });
  await correr({ width: 375, height: 740 });
  assert.deepEqual(errores, [], `Errores en la página:\n${errores.join('\n')}`);
  console.log('RECORRIDO OK');
} catch (e) {
  console.error(`FALLÓ en el paso "${paso}":`, e.message);
  if (errores.length) console.error(errores.join('\n'));
  process.exitCode = 1;
} finally {
  await navegador.close();
  servidor.close();
}
