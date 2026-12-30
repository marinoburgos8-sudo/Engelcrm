// Recorrido completo en un navegador real (modo prueba, sin Supabase).
// Uso: node tests/recorrido.mjs
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// require() respeta NODE_PATH (sirve si Playwright esta instalado globalmente)
const { chromium } = createRequire(import.meta.url)('playwright');

const RAIZ = new URL('../web/', import.meta.url).pathname;
// Las mismas reglas de seguridad (CSP) que pone Cloudflare: si algo de la app las rompe, la prueba falla
const CSP = (await readFile(new URL('../web/_headers', import.meta.url), 'utf8'))
  .match(/^\s+Content-Security-Policy: (.*)$/m)[1].replace(/;\s*upgrade-insecure-requests/, '');
const TIPOS = { '.woff2': 'font/woff2', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
// "CRM viejo" de mentira, estilo Gala: lista con links, ficha con etiquetas en
// mayusculas (como la captura del usuario) y pestaña Documentacion con un PDF.
const GALA = {
  1: { 'Tipo de vehículo': 'AUTOMOVIL', 'Precio de venta': 'Sin definir', Marca: 'KYC', Modelo: 'MAMUT BOX REFRIGERADO', 'Tipo de vehiculo': 'PICK UP',
    'Año': '2023', Kilometraje: '82000', Combustible: 'NAFTA', Color: 'BLANCO', Transmision: 'MANUAL', 'Código de stock': '—', Patente: 'AE901ZZ',
    VIN: 'TESTVIN0EJEMPLO01', 'Tipo de ingreso': 'Propio', Ingreso: '16 nov 2026, 3:00 a. m.' },
  2: { 'Tipo de vehículo': 'AUTOMOVIL', 'Precio de venta': 'USD 14.500', Marca: 'TOYOTA', Modelo: 'ETIOS XLS', 'Año': '2019', Kilometraje: '61500',
    Combustible: 'NAFTA', Color: 'GRIS PLATA', Transmision: 'AUTOMATICA', Patente: 'AE 902 ZZ', 'Tipo de ingreso': 'Consignación' },
};
function viejo(req, res, ruta) {
  const html = cuerpo => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(`<!doctype html><meta charset="utf-8">
    <style>.l{font-size:12px;text-transform:uppercase;color:#777}.v{font-size:14px;margin:0 0 8px}</style>${cuerpo}`); return true; };
  if (ruta === 'viejo/lista.html') {
    return html(`<table><thead><tr><th>Vehículo</th><th>Estado</th><th></th></tr></thead><tbody>
      ${Object.entries(GALA).map(([id, a]) => `<tr><td>${a.Marca} ${a.Modelo}<br>${a.Patente}</td><td>Disponible</td><td><a href="/viejo/auto/${id}.html">Ver</a></td></tr>`).join('')}
    </tbody></table>`);
  }
  const m = ruta.match(/^viejo\/auto\/(\d)\.html$/);
  if (m) {
    const a = GALA[m[1]];
    return html(`<h1>${a.Marca} ${a.Modelo}</h1><button onclick="document.getElementById('docs').hidden=false">Documentación</button>
      <div id="datos">${Object.entries(a).map(([k, v]) => `<div><span class="l">${k}</span><p class="v">${v}</p></div>`).join('')}</div>
      <div id="docs" hidden><h3>Documentación</h3>
        <div class="fila-doc"><div>titu.pdf</div><div>Titulo o CAT</div><div>-</div><div>vendedor de ejemplo, 8 nov 2026</div><div>Recibido</div>
          <a href="/viejo/archivos/${m[1]}-titulo?ver=1">Ver</a> <a href="/viejo/archivos/${m[1]}-titulo" download>download</a></div>
        <div class="fila-doc"><div>Scanned Document.pdf</div><div>Informe de infracciones</div><div>vendedor de ejemplo, 12 nov 2026</div><div>Recibido</div>
          <a href="/viejo/archivos/${m[1]}-multas?ver=1">Ver</a> <a href="/viejo/archivos/${m[1]}-multas" download>download</a></div></div>`);
  }
  if (/^viejo\/archivos\//.test(ruta)) { res.writeHead(200, { 'content-type': 'application/octet-stream' }); res.end(`%PDF-1.1 ${ruta}`); return true; }
  return false;
}

const servidor = createServer(async (req, res) => {
  const ruta = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
  if (!ruta || ruta === 'index.html' || ruta === '.') { res.writeHead(302, { location: `/catalogo.html${new URL(req.url, 'http://x').search}` }); res.end(); return; } // como _redirects
  if (viejo(req, res, ruta)) return;
  try {
    const datos = await readFile(join(RAIZ, ruta));
    res.writeHead(200, { 'content-type': TIPOS[extname(ruta)] || 'application/octet-stream', 'content-security-policy': CSP });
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
// PDF de verdad con texto (para el lector de multas): renglones [x, y, texto]
function pdfConTexto(renglones) {
  const escTxt = t => t.replace(/[\\()]/g, c => `\\${c}`);
  const flujo = renglones.map(([x, y, t]) => `BT /F1 10 Tf ${x} ${y} Td (${escTxt(t)}) Tj ET`).join('\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(flujo, 'latin1')} >>\nstream\n${flujo}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  let out = '%PDF-1.4\n';
  const pos = [];
  objs.forEach((o, i) => { pos.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}
const filaPdf = (y, ...celdas) => celdas.map(([x, t]) => [x, y, t]);

const navegador = await chromium.launch();
const errores = [];
let paso = '';
const cuidar = p => {
  p.on('pageerror', e => errores.push(`[${paso}] ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) errores.push(`[${paso}] consola: ${m.text()}`); });
};

async function correr(viewport) {
  const ctx = await navegador.newContext({ viewport, deviceScaleFactor: 1, locale: 'en-US' }); // navegador en ingles: las fechas igual en español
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
  await page.goto(`${BASE}/crm.html?demo`);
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
  await page.waitForSelector('text=Catálogo para clientes');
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
  assert.match(await page.textContent('#subtitulo'), /AB123CD/);
  // Un auto propio no lleva responsable; al pasarlo a consigna arranca siendo quien lo cargó
  assert.doesNotMatch(await page.textContent('#subtitulo'), /Responsable/);
  assert.equal(await page.locator('[data-c=responsable_id]').count(), 0);
  await page.selectOption('[data-c=tenencia]', 'consigna');
  await page.waitForSelector('#subtitulo:has-text("Responsable: Usuario de prueba")');
  await page.selectOption('[data-c=tenencia]', 'propio');
  await page.waitForSelector('[data-c=responsable_id]', { state: 'detached' });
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
  // Peritaje: papel propio, con su archivo nombrado "Peritaje DOMINIO"
  await page.setInputFiles('.doc[data-item=peritaje] [data-subir]', { name: 'informe del perito.pdf', mimeType: 'application/pdf', buffer: PDF });
  await page.waitForSelector('.doc[data-item=peritaje] .adjunto:has-text("Peritaje AB123CD.pdf")', { timeout: 5000 });
  await page.setInputFiles('.doc[data-item=f08] [data-subir]', { name: 'formulario 08.pdf', mimeType: 'application/pdf', buffer: PDF });
  await page.waitForSelector('.doc[data-item=f08] .adjunto:has-text("Formulario 08 AB123CD.pdf")', { timeout: 5000 });
  // Escanear con la camara: detecta la hoja, se corrige una esquina y queda un PDF en el papel
  const fotoHoja = Buffer.from(await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 800; c.height = 600;
    const g = c.getContext('2d');
    g.fillStyle = '#3a2e25'; g.fillRect(0, 0, 800, 600);
    g.fillStyle = '#f4f1ea'; g.beginPath(); g.moveTo(170, 90); g.lineTo(640, 130); g.lineTo(610, 540); g.lineTo(120, 480); g.closePath(); g.fill();
    g.fillStyle = '#222'; g.font = '28px sans-serif'; g.fillText('TITULO DEL AUTOMOTOR', 220, 220);
    return c.toDataURL('image/png').split(',')[1];
  }), 'base64');
  await page.click('.doc[data-item=titulo] [data-escanear]');
  await page.waitForSelector('dialog[open].dialogo-escaner');
  await page.setInputFiles('#esc-camara', { name: 'foto1.png', mimeType: 'image/png', buffer: fotoHoja });
  await page.waitForSelector('#esc-ajuste:not([hidden]) #esc-lienzo');
  // Arrastrar la esquina de arriba a la izquierda un poco
  const lz = await page.locator('#esc-lienzo').boundingBox();
  await page.mouse.move(lz.x + lz.width * 170 / 800, lz.y + lz.height * 90 / 600);
  await page.mouse.down();
  await page.mouse.move(lz.x + lz.width * 180 / 800, lz.y + lz.height * 100 / 600, { steps: 3 });
  await page.mouse.up();
  await page.click('#esc-ok');
  await page.waitForSelector('#esc-lista:not([hidden]) .escaner-pag');
  await page.setInputFiles('#esc-galeria', [{ name: 'foto2.png', mimeType: 'image/png', buffer: fotoHoja }]);
  await page.waitForSelector('#esc-ajuste:not([hidden])');
  await page.click('#esc-entera');
  await page.waitForSelector('.escaner-pag[data-i="1"]');
  await page.click('.escaner-pag[data-i="1"] [data-girar]');
  assert.equal(await page.textContent('#esc-guardar'), 'Guardar PDF (2 páginas)');
  assert.equal(await page.locator('.escaner-pag img.giro-90').count(), 1);
  await page.click('#esc-guardar');
  await page.waitForSelector('.doc[data-item=titulo] .adjunto:has-text("Título AB123CD.pdf")', { timeout: 5000 });
  // PDF de multas en el papel "Multas": se lee y ofrece cargarlas en Infracciones
  await page.evaluate(() => { delete Promise.withResolvers; }); // como un iPhone con iOS viejo
  await page.setInputFiles('.doc[data-item=multas] [data-subir]', { name: 'informe multas.pdf', mimeType: 'application/pdf', buffer: pdfConTexto([
    [50, 750, 'Gobierno de la Ciudad Autonoma de Buenos Aires'],
    ...filaPdf(700, [50, 'Acta Q1234567'], [160, '12/03/2026'], [240, 'Av. General Paz y Libertador'], [450, '$ 45.000,00']),
    ...filaPdf(680, [50, 'Acta Q1234568'], [160, '13/03/2026'], [240, 'Av. Rivadavia 5000'], [450, '$ 90.000,00']),
  ]) });
  await page.waitForSelector('dialog[open]:has-text("Multas encontradas en el PDF")');
  assert.match(await page.textContent('dialog[open] .lista-multas-pdf'), /AB123CD · Ciudad de Buenos Aires:\s+2 actas/);
  await page.click('dialog[open] button[value=ok]');
  await page.waitForSelector('.aviso:has-text("Multas cargadas en Infracciones")');
  await guardado();
  // Aviso de deuda de ARBA en el papel "Patentes": sin deuda -> papel Listo con la nota
  await page.setInputFiles('.doc[data-item=patentes] [data-subir]', { name: 'arba.pdf', mimeType: 'application/pdf', buffer: pdfConTexto([
    [33, 760, 'Aviso de Deudas'], [34, 730, 'Deuda actualizada al: 13/11/2026'], [33, 710, 'N\xba de Identificaci\xf3n: AB-123-CD'],
    ...filaPdf(680, [34, 'Total Adeudado:'], [274, '(A+B+C+D+E+F+G+H)'], [436, '*********0,00*']),
    ...filaPdf(660, [34, 'Multas adeudadas'], [332, '(C)'], [370, '$']),
    [34, 600, 'Inf\xf3rmese en www.arba.gov.ar'],
  ]) });
  await page.waitForSelector('dialog[open]:has-text("Aviso de deuda de ARBA")');
  assert.match(await page.textContent('dialog[open]'), /AB123CD · Aviso de deuda de ARBA \(patentes\) al 13\/11\/2026: total adeudado \$ 0,00 \(sin deuda\)/);
  await page.click('dialog[open] button[value=ok]');
  await page.waitForSelector('.doc-listo[data-item=patentes]');
  assert.equal(await page.inputValue('.doc[data-item=patentes] [data-doc=observaciones]'), 'Sin deuda en ARBA al 13/11/2026');
  await guardado();
  const multaPapel = await page.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')).infracciones.find(i => i.dominio === 'AB123CD'));
  assert.deepEqual([multaPapel.municipio, multaPapel.cantidad, multaPapel.estado], ['Ciudad de Buenos Aires', 2, 'impaga']);
  assert.match(multaPapel.detalles, /^Leído del PDF "Multas - SUAT AB123CD.pdf" el .*: 2 actas, total \$ 135\.000,00\.\n- Acta Q1234567 · 12\/03\/2026 · \$ 45\.000,00/);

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
  // Lo primero de la ficha son los autos que coinciden; al cargar la búsqueda la pantalla no salta
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#vista .tarjeta[id]')].filter(x => !x.closest('#coinciden .oportunidad')).map(x => x.id)),
    ['coinciden', 'historial', 'contacto', 'pedido'], 'orden de la ficha');
  await page.locator('#pedido').evaluate(e => e.scrollIntoView({ block: 'start', behavior: 'instant' }));
  const alto = () => page.locator('#f-busca').evaluate(e => Math.round(e.getBoundingClientRect().top));
  const alturaAntes = await alto();
  await page.selectOption('#f-busca [data-c=b_combustible]', 'Nafta'); // cambia el alto de la coincidencia
  await page.waitForSelector('#coinciden .op-coincide:has-text("combustible")');
  assert.ok(Math.abs(await alto() - alturaAntes) <= 2, 'la pantalla no salta al cambiar las coincidencias');
  await page.selectOption('#f-busca [data-c=b_combustible]', '');
  await page.click('#hay-coincidencias [data-ir=coinciden]');
  await page.waitForFunction(() => { const t = document.querySelector('#coinciden').getBoundingClientRect().top; return t > 0 && t < 400; });
  const wa = await page.getAttribute('#coinciden a:has-text("WhatsApp al comprador")', 'href');
  assert.match(wa, /^https:\/\/wa\.me\/5491167890123\?text=/, `link de WhatsApp: ${wa}`);
  await page.fill('#f-busca [data-c=b_km_max]', '50000');
  await page.click('main h1');
  // Con marca cargada, los km fuera de rango no descartan: se avisa con menor prioridad
  await page.waitForSelector('#coinciden .op-coincide:has-text("No coincide: kilómetros")');
  await page.waitForSelector('#coinciden .op-cab:has-text("1 de 2 coinciden")');
  await page.fill('#f-busca [data-c=b_km_max]', '');
  await page.click('main h1');
  await guardado();

  paso = 'volver a contactar';
  const proximo = () => page.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')).interesados.find(i => i.nombre === 'Carlos Pérez').proximo_contacto);
  const enDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ddmm = d => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  // Con autos que coinciden, la fecha va en cada coincidencia: el recordatorio general no se ofrece
  const recordatorio = () => page.locator('#f-contacto .fecha-campo').isVisible();
  assert.equal(await recordatorio(), false, 'con coincidencias no hay recordatorio general');
  assert.equal(await page.locator('button[data-dias]:visible').count(), 0);
  await page.fill('#f-busca [data-c=b_marca]', 'Ferrari');
  await page.locator('#f-busca [data-c=b_modelo]').focus();
  await page.waitForSelector('button[data-dias]:has-text("En 1 mes")');
  assert.equal(await page.locator('#coinciden .oportunidad').count(), 0);
  assert.equal(await recordatorio(), true, 'sin coincidencias aparece');
  assert.equal(await page.locator('#quitar-fecha').isVisible(), false);
  await sinScroll('recordatorio general');
  for (const [boton, n] of [['En 1 semana', 7], ['En 1 mes', 30], ['En 2 días', 2]]) {
    await page.click(`button[data-dias]:has-text("${boton}")`);
    await page.waitForFunction(v => document.querySelector('#f-contacto .fecha-texto').value === v, ddmm(enDias(n)));
    await guardado();
    assert.equal(await proximo(), iso(enDias(n)), `${boton} guarda la fecha`);
    assert.match(await page.textContent('#f-contacto .fecha-larga'), new RegExp(`en ${n} días`));
  }
  assert.match(await page.textContent('#avisos .aviso:has-text("Volver a contactar") >> nth=-1'), /Volver a contactar: (lunes|martes|miércoles|jueves|viernes|sábado|domingo) \d+ de \p{L}+ de \d{4}/u);
  // Escribir la fecha a mano (dd/mm/aaaa) y elegirla en el calendario en español
  await page.fill('#f-contacto .fecha-texto', '3/1/2027');
  await page.keyboard.press('Tab');
  await guardado();
  assert.equal(await proximo(), '2027-01-03');
  assert.match(await page.textContent('#f-contacto .fecha-larga'), /^domingo 3 de enero de 2027/);
  await page.click('#f-contacto .fecha-btn');
  await page.waitForSelector('.fecha-calendario b:has-text("enero 2027")');
  await page.click('.fecha-calendario [data-mover="1"]');
  await page.waitForSelector('.fecha-calendario b:has-text("febrero 2027")');
  await page.click('.fecha-calendario [data-dia="2027-02-15"]');
  await guardado();
  assert.equal(await proximo(), '2027-02-15');
  assert.equal(await page.inputValue('#f-contacto .fecha-texto'), '15/02/2027');
  await page.fill('#f-contacto .fecha-texto', '45/13/2027');
  await page.keyboard.press('Tab');
  await page.waitForSelector('.aviso:has-text("No entendí la fecha")');
  assert.equal(await proximo(), '2027-02-15', 'una fecha mal escrita no se guarda');
  assert.equal(await page.inputValue('#f-contacto .fecha-texto'), '15/02/2027');
  // Si aparece una coincidencia y ya tenía fecha, se sigue viendo hasta quitarla
  await page.fill('#f-busca [data-c=b_marca]', 'toyota');
  await page.locator('#f-busca [data-c=b_modelo]').focus();
  await page.waitForSelector('#coinciden a:has-text("Toyota Corolla 2019")');
  assert.equal(await recordatorio(), true, 'una fecha ya cargada no se esconde');
  await page.click('#quitar-fecha');
  await page.waitForSelector('#f-contacto .fecha-campo', { state: 'hidden' });
  await guardado();
  assert.equal(await proximo(), null, 'quitar la borra');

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
  // Control de los administradores: las dos se vieron hoy; una ya está contactada
  await page.click('.pestanas a[href="#/oportunidades/control"]');
  await page.waitForSelector('#ctl-resumen tbody tr');
  const fila = (await page.locator('#ctl-resumen tbody tr').first().locator('td').allTextContents()).map(t => t.trim());
  assert.deepEqual(fila.slice(1), ['2', '2', '0', '0', '1', '0', '1'], `resumen del control: ${fila.join(' | ')}`);
  assert.equal(await page.locator('#ctl-detalle tr:has-text("Roberto") td:nth-child(6) .insignia').textContent(), 'El mismo día');
  assert.equal(await page.locator('#ctl-detalle tr:has-text("Corolla") td:nth-child(6) .insignia').textContent(), 'Sin contactar (hoy)');
  const db = await page.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')).oportunidades);
  assert.ok(db.length === 2 && db.every(o => o.avisado && o.avisado_a), 'queda guardado cuándo se le mostró al vendedor');
  await enMenu('Panel');
  // A quien contactar: un cuadradito por cliente; al tocarlo, sus autos con el WhatsApp listo
  const enPanel = nombre => page.locator(`#agenda .cliente:has-text("${nombre}")`);
  // Al entrar solo está abierto "hoy": se toca el grupo donde está el cliente
  const abrirEnPanel = async nombre => {
    await enPanel(nombre).waitFor({ state: 'attached' });
    if (!await enPanel(nombre).isVisible()) await page.locator('#agenda details', { hasText: nombre }).locator('summary').click();
    await enPanel(nombre).waitFor();
  };
  await page.waitForSelector('#agenda');
  assert.equal(await enPanel('Carlos Pérez').count(), 0, 'ya se le escribió por el Etios: no hay que contactarlo de nuevo por el Corolla');
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('engel-demo-db'));
    d.contactos = [];
    localStorage.setItem('engel-demo-db', JSON.stringify(d));
  });
  await page.reload();
  await abrirEnPanel('Carlos Pérez');
  assert.equal(await enPanel('Carlos Pérez').getAttribute('data-cuando'), 'coinciden', 'coincidencia recién cargada: en su propio grupo, para el próximo día hábil');
  assert.match(await enPanel('Carlos Pérez').textContent(), /(Mañana|\d\d\/\d\d(\/\d\d)?)\s*$/, 'dice qué día quedó programado');
  assert.match(await enPanel('Carlos Pérez').textContent(), /Busca: Toyota[\s\S]*2 autos · 1 nuevo/, 'dice qué busca y cuántos autos hay');
  await abrirEnPanel('Carlos Pérez');
  await enPanel('Carlos Pérez').click();
  assert.equal(await page.locator('dialog .flot-item').count(), 2, 'la ventana muestra cada auto que coincide');
  const itemCorolla = page.locator('dialog .flot-item:has-text("Corolla")');
  assert.equal(await page.locator('dialog a:has-text("Contactar por WhatsApp")').count(), 1, 'un solo botón para contactarlo');
  assert.match(await page.getAttribute('dialog a:has-text("Contactar por WhatsApp")', 'href'), /wa\.me\/5491167890123/);
  assert.equal(await page.locator('dialog .flot-contactar [data-que]').count(), 4, 'y los 4 botones de qué surgió');
  assert.match(await itemCorolla.locator('a:has-text("WhatsApp al consignante")').getAttribute('href'), /wa\.me\/5491122229999/);
  await sinScroll('ventana del cliente');
  await page.click('dialog .flot-x');
  await page.waitForSelector('dialog', { state: 'detached' });
  // Orden por cercanía: un contacto vencido va arriba de los de hoy y los de mañana al final
  await page.evaluate(([ayer, manana]) => {
    const d = JSON.parse(localStorage.getItem('engel-demo-db'));
    const base = { tipo: 'compra', estado: 'nuevo', creado: new Date().toISOString(), vendedor_id: null, telefono: '1144445555' };
    d.interesados.push({ ...base, id: 'ag-1', nombre: 'Zulema Vencida', proximo_contacto: ayer },
      { ...base, id: 'ag-2', nombre: 'Abel Mañana', proximo_contacto: manana },
      { ...base, id: 'ag-3', nombre: 'Hugo Hoy', proximo_contacto: new Date().toLocaleDateString('sv-SE') });
    localStorage.setItem('engel-demo-db', JSON.stringify(d));
  }, [iso(enDias(-1)), iso(enDias(7))]);
  await page.reload();
  await abrirEnPanel('Abel Mañana');
  const orden = (await page.locator('#agenda .cliente-nombre').allTextContents()).map(t => t.trim());
  assert.deepEqual(orden.filter(n => ['Zulema Vencida', 'Carlos Pérez', 'Abel Mañana'].includes(n)), ['Zulema Vencida', 'Carlos Pérez', 'Abel Mañana'], `orden: ${orden.join(', ')}`);
  assert.equal(await enPanel('Zulema').getAttribute('data-cuando'), 'vencido');
  assert.match(await enPanel('Zulema').textContent(), /Ver si sigue buscando\s*Era el/);
  assert.deepEqual((await page.locator('#agenda .agenda-grupo').allTextContents()).map(t => t.replace(/\d+$/, '').trim()), ['Clientes atrasados', 'Clientes para hoy', 'Con coincidencias, sin contactar', 'Clientes, próximos días'], 'agrupado por día');
  // Al entrar solo está abierto el de hoy; los otros se abren al tocarlos
  await page.reload();
  await enPanel('Hugo Hoy').waitFor();
  assert.equal(await page.locator('#agenda details.coinciden').count(), 1);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#agenda details[open]')].map(d => d.dataset.grupo)), ['hoy'], 'al entrar solo está abierto hoy');
  assert.equal(await enPanel('Zulema').isVisible(), false, 'cerrado no se ve');
  await page.click('#agenda summary.agenda-grupo.vencido');
  await enPanel('Zulema').waitFor();
  assert.equal(await enPanel('Hugo Hoy').isVisible(), true, 'abrir otro grupo no cierra el de hoy');
  assert.equal(await enPanel('Abel').getAttribute('data-cuando'), 'futuro');
  await page.goto(`${BASE}/crm.html?demo#/interesados`);
  await page.waitForSelector('#lista a:has-text("Zulema Vencida")');
  const ordenI = (await page.locator('#lista a:has-text("Zulema Vencida"), #lista a:has-text("Abel Mañana")').allTextContents()).map(t => t.trim());
  assert.deepEqual(ordenI, ['Zulema Vencida', 'Abel Mañana'], 'Interesados: la fecha más cercana primero');
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('engel-demo-db'));
    d.interesados = d.interesados.filter(i => !i.id.startsWith('ag-'));
    localStorage.setItem('engel-demo-db', JSON.stringify(d));
  });
  await page.reload();
  await enMenu('Panel');
  await abrirEnPanel('Carlos Pérez');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#vista h2')].map(h => h.textContent)), ['Para hacer', 'Accesos rápidos', 'Catálogo para clientes'], 'un solo Para hacer');
  assert.ok(await page.evaluate(() => document.querySelector('.stats').compareDocumentPosition(document.querySelector('#agenda')) & 4), 'los recuadros van arriba');
  for (const href of ['#/ventas/activas', '#/oportunidades/nueva/mias', '#/vehiculos/stock', '#/interesados/activos']) {
    assert.equal(await page.locator(`.stats a[href="${href}"]`).count(), 1, `el resumen tiene ${href}`);
  }
  await abrirEnPanel('Carlos Pérez');
  await enPanel('Carlos Pérez').click();
  await page.click('dialog a:has-text("Ver ficha completa")');
  await page.waitForURL(/#\/interesado\//);
  await page.waitForSelector('#app a.volver[href="#/interesados"]');
  // Una vez que se le escribio, deja de aparecer para contactar hoy
  await enMenu('Panel');
  await abrirEnPanel('Carlos Pérez');
  await enPanel('Carlos Pérez').click();
  await page.click('dialog a:has-text("Contactar por WhatsApp")');
  await page.waitForSelector('dialog .flot-anotado:has-text("elegí acá abajo qué surgió")');
  await guardado();
  await page.reload();
  await page.waitForSelector('#agenda');
  assert.equal(await enPanel('Carlos Pérez').count(), 0, 'ya contactado: sale del panel');
  await page.click('.stats a[href="#/ventas/activas"]');
  await page.waitForSelector('#lista');
  assert.equal(await page.inputValue('#estado'), 'activas', 'el resumen abre las ventas en curso');
  await page.selectOption('#estado', 'todas');

  paso = 'ingresar al stock';
  await page.goto(`${BASE}/crm.html?demo#/interesados`);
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
  assert.doesNotMatch(textoFicha, /SECRETO|AB123CD|AB123CD|formulario 08/, 'el catalogo no muestra datos internos');
  assert.equal(await cat.locator('.miniaturas button').count(), 2);
  assert.match(await cat.textContent('#num-foto'), /1 \/ 2/);
  await cat.click('#sig');
  assert.match(await cat.textContent('#num-foto'), /2 \/ 2/);
  assert.equal(await cat.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'la ficha entra en la pantalla');
  await cat.click('#volver');
  await cat.waitForSelector('.portada');
  await cat.waitForSelector('.grilla');
  // Filtros: en el celular se abren con el botón
  if (await cat.isVisible('#ver-filtros')) await cat.click('#ver-filtros');
  await cat.selectOption('#marca', 'Toyota');
  assert.match(await cat.textContent('#ver-filtros'), /Filtros \(1\)/);
  await cat.fill('#q', 'no existe');
  await cat.waitForSelector('#grilla .vacio');
  await cat.click('#limpiar');
  await cat.waitForSelector('.auto:has-text("Toyota Corolla")');
  assert.equal(await cat.inputValue('#q') + await cat.inputValue('#marca'), '');
  assert.equal(await cat.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'la lista entra en la pantalla');
  // La patente no se ve aunque alguien la escriba en un texto
  const antesPat = await cat.evaluate(() => {
    const crudo = localStorage.getItem('engel-demo-db'); const db = JSON.parse(crudo);
    const v = db.vehiculos.find(x => x.dominio === 'AB123CD');
    v.version = 'XEI ab 123 cd'; v.descripcion = 'Patente: AB-123-CD. Impecable';
    db.config = [...db.config.filter(c => c.clave !== 'whatsapp'), { clave: 'whatsapp', valor: '11 5555 0101' }];
    localStorage.setItem('engel-demo-db', JSON.stringify(db));
    return crudo;
  });
  await cat.reload();
  await cat.click('.auto:has-text("Toyota Corolla")');
  await cat.waitForSelector('.desc:has-text("Impecable")');
  assert.equal(await cat.locator('.info .btn-wa:visible, .barra .btn-wa:visible').count(), 1, 'un solo botón para consultar');
  assert.doesNotMatch(await cat.content(), /ab.?123.?cd/i, 'la patente no se ve en el catálogo');
  await cat.evaluate(d => localStorage.setItem('engel-demo-db', d), antesPat);

  paso = 'la dirección pelada es el catálogo, no el CRM';
  for (const dir of ['/?demo', '/index.html?demo']) {
    await cat.goto('about:blank');
    await cat.goto(BASE + dir);
    await cat.waitForSelector('.portada h1');
    assert.match(cat.url(), /\/catalogo\.html/);
    assert.equal(await cat.locator('#form-login, #menu, a[href*="crm"]').count(), 0, 'el catálogo no lleva al CRM');
  }
  // Los accesos guardados del equipo ("/#/panel") y los links del mail siguen entrando al CRM
  for (const hash of ['#/interesados', '#access_token=x&type=recovery']) {
    await cat.goto('about:blank');
    await cat.goto(`${BASE}/?demo${hash}`);
    await cat.waitForURL(/\/crm\.html\?demo#/);
  }
  await cat.goto('about:blank');
  await cat.goto(`${BASE}/catalogo.html?demo`);
  await cat.waitForSelector('.grilla');

  paso = 'venta';
  await page.goto(`${BASE}/crm.html?demo#/vehiculos`);
  await page.click('.tabla-autos tbody tr:has-text("Toyota Corolla") .auto-nombre');
  await page.click('#acc-cab a:has-text("Vender")');
  await page.waitForSelector('.auto-elegido:has-text("Toyota Corolla")');
  assert.equal(await page.locator('#buscar-auto').count(), 0, 'desde la ficha no se vuelve a elegir el auto');
  await page.fill('[data-c=cliente_nombre]', 'Laura Gómez');
  await page.fill('.fecha-campo:has([data-c=fecha_entrega]) .fecha-texto', '01/01/2020');
  await page.keyboard.press('Tab');
  assert.equal(await page.inputValue('[data-c=fecha_entrega]'), '2020-01-01');
  await page.click('#mas-perm');
  await page.fill('.permuta-nueva [data-c=dominio]', 'abc123');
  await page.fill('.permuta-nueva [data-c=marca]', 'ford');
  await page.fill('.permuta-nueva [data-c=modelo]', 'Ka SE 1.5');
  await page.fill('.permuta-nueva [data-c=anio]', '2016');
  await page.click('.permuta-nueva [data-c=km]');
  await page.click('#form button[type=submit]');
  await page.waitForSelector('#titulo:has-text("Venta: AB123CD")');
  assert.equal(await page.inputValue('.doc[data-item=titulo] [data-doc=estado]'), 'listo', 'los papeles pasan a la venta');
  await page.waitForSelector('.permuta:has-text("Ford Ka")');
  const ka = await page.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')).vehiculos.find(v => v.dominio === 'ABC123'));
  assert.deepEqual([ka.marca, ka.modelo, ka.version, ka.anio], ['Ford', 'Ka', 'SE 1.5', 2016], 'la permuta usa la base de marcas y modelos');
  await page.fill('#dom-perm', 'AAA111');
  await page.click('#agregar-perm');
  await page.fill('dialog input[name=marca]', 'Fiat');
  await page.fill('dialog input[name=modelo]', 'Uno');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('.permuta:has-text("Fiat Uno")');
  await guardado();
  await sinScroll('venta');
  // La fecha de entrega ya pasó: la venta queda "Entregado" sola
  await page.waitForFunction(() => document.querySelector('#f-venta [data-c=estado]')?.value === 'entregado');
  await page.goto(`${BASE}/crm.html?demo#/panel`);
  await page.waitForSelector('#vista h1');
  assert.equal(await page.locator('.tarea:has-text("Entrega vencida")').count(), 0, 'no quedan entregas vencidas');

  paso = 'vendido sale del catalogo';
  await cat.reload();
  await cat.waitForSelector('.vacio');
  assert.doesNotMatch(await cat.textContent('body'), /Corolla/);

  paso = 'borrar venta';
  await page.goto(`${BASE}/crm.html?demo#/ventas`);
  await page.click('tbody a');
  await page.click('#borrar');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('h1:has-text("Ventas")');
  await guardado();
  await page.goto(`${BASE}/crm.html?demo#/vehiculos`);
  await page.waitForSelector('.tabla-autos tbody tr:has-text("Toyota Corolla")');
  await page.waitForSelector('.tabla-autos tbody tr:has-text("Ford Ka")');
  await cat.reload();
  await cat.waitForSelector('.auto:has-text("Toyota Corolla")');

  paso = 'infracciones';
  await enMenu('Infracciones');
  await page.fill('#n-dom', 'ABC123');
  await page.fill('#n-mun', 'La Plata');
  await page.fill('#n-cant', '2');
  await page.click('#form-nueva button');
  await page.waitForSelector('.grupo-multas:has-text("ABC123")');
  await page.waitForFunction(() => document.querySelector('#cont-multas').textContent === '2', null, { timeout: 5000 }); // ABC123 y AB123CD (la del PDF del papel)
  await page.click('[data-detalles]');
  await page.fill('.detalles textarea', 'Acta 123');
  await page.click('main h1');
  await guardado();
  // Lector de PDF: dos jurisdicciones; la de Ciudad ya estaba (se actualiza), una sin jurisdiccion se completa a mano
  await page.setInputFiles('#pdf-multas', { name: 'AB123CD - multas.pdf', mimeType: 'application/pdf', buffer: pdfConTexto([
    [50, 750, 'Consulta de infracciones'],
    ...filaPdf(720, [50, 'Nro de Acta'], [160, 'Fecha'], [240, 'Jurisdiccion'], [400, 'Importe']),
    ...filaPdf(700, [50, '0012345678'], [160, '03/05/2025'], [240, 'Pilar'], [400, '$ 85.400,00']),
    ...filaPdf(680, [50, '0012345679'], [160, '04/06/2025'], [240, 'Pilar'], [400, '$ 85.400,00']),
    ...filaPdf(660, [50, '0012345680'], [160, '05/06/2025'], [240, 'Ciudad de Buenos Aires'], [400, '$ 10.000,00']),
  ]) });
  await page.waitForSelector('.tabla-multas-pdf');
  assert.equal(await page.locator('.tabla-multas-pdf tbody tr').count(), 2);
  assert.equal(await page.inputValue('.tabla-multas-pdf tr:has(input[value="Pilar"]) [data-k=cantidad]'), '2');
  assert.equal(await page.locator('.tabla-multas-pdf .insignia:has-text("Actualiza (tenía 2)")').count(), 1, 'la de Ciudad ya estaba');
  await page.click('#cargar-pdf');
  await page.waitForSelector('.aviso:has-text("2 filas cargadas")');
  await guardado();
  const multasAB = await page.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')).infracciones.filter(i => i.dominio === 'AB123CD'));
  assert.deepEqual(multasAB.map(i => `${i.municipio}:${i.cantidad}`).sort(), ['Ciudad de Buenos Aires:1', 'Pilar:2']);
  // Informe de Infracciones de SUAT: secciones por jurisdiccion, fecha 2026-07-25 y acta partida en dos renglones
  const cabSuat = y => filaPdf(y, [83, 'Fecha de Infracci\xf3n'], [160, 'Lugar'], [343, 'Hora'], [394, 'N\xb0 de Acta'], [455, 'C\xf3digo'], [531, 'Importe']);
  await page.fill('#pdf-dom', '');
  await page.setInputFiles('#pdf-multas', { name: 'AF777AA - Ver.pdf', mimeType: 'application/pdf', buffer: pdfConTexto([
    [208, 770, 'Sistema Unificado de Administraciones Tributarias Subnacionales'], [208, 755, 'Informe de Infracciones'],
    [208, 740, 'Fecha de Emisi\xf3n: 10/11/2026'], [44, 720, 'DOMINIO: AF777AA'],
    [59, 690, 'Lomas de Zamora'], [59, 675, 'Pendientes'], ...cabSuat(660), [394, 645, '111111-11-'],
    ...filaPdf(635, [83, '2026-07-25'], [160, 'Calle Falsa 123'], [343, '14:38:00'], [455, '120'], [521, '$22.950,00']), [394, 625, '2026'],
    ...cabSuat(610), [394, 595, '111111-11-'],
    ...filaPdf(585, [83, '2026-07-25'], [160, 'Calle Falsa 123'], [343, '14:38:00'], [455, '1381'], [517, '$114.060,00']), [394, 575, '2026'],
    [59, 550, 'Lanus'], [59, 535, 'Pendientes'], ...cabSuat(520),
    ...filaPdf(505, [83, '2025-08-29'], [160, '25 de Mayo y Calle Inventada'], [343, '19:23:33'], [394, '00X0000001'], [455, '43'], [517, '$697.200,00']),
    [58, 480, 'JURISDICCIONES CONSULTADAS'], [62, 465, 'Buenos Aires: Adolfo Alsina, Avellaneda, Pilar, Tigre'],
  ]) });
  await page.waitForSelector('.tabla-multas-pdf');
  assert.equal(await page.locator('.tabla-multas-pdf tbody tr').count(), 2);
  assert.equal(await page.inputValue('.tabla-multas-pdf tr:has(input[value="Lomas de Zamora"]) [data-k=cantidad]'), '1', 'una acta con dos códigos');
  assert.match(await page.textContent('.tabla-multas-pdf tr:has(input[value="Lomas de Zamora"])'), /Acta 111111-11-2026 · 25\/07\/2026 · \$ 137\.010,00/);
  assert.equal(await page.locator('.tabla-multas-pdf input[value="Lanús"]').count(), 1);
  await page.click('#descartar-pdf');
  // Un PDF escaneado (sin texto) avisa que hay que cargarlo a mano
  await page.setInputFiles('#pdf-multas', { name: 'escaneo.pdf', mimeType: 'application/pdf', buffer: pdfConTexto([]) });
  await page.waitForSelector('#vista-pdf .nota:has-text("es una imagen")');
  await sinScroll('infracciones');

  paso = 'historial y recarga';
  await page.goto(`${BASE}/crm.html?demo#/historial`);
  await page.waitForSelector('.historial li');
  await page.reload();
  await page.goto(`${BASE}/crm.html?demo#/vehiculos`);
  await page.waitForSelector('.tabla-autos tbody tr:has-text("Toyota Corolla")');

  paso = 'importar';
  await page.goto(`${BASE}/crm.html?demo#/importar`);
  await page.fill('#pegar', 'Patente;Marca;Modelo;Año;Kilometros;Tenencia;Consignante;Cliente;Fecha venta;Estado\nAB 123 CD;Toyota;Corolla;2019;1;consigna;X;;;\nAD999ZZ;Ford;Ranger;2021;45.000;Consignación;Gómez;;;\nAE555AA;Fiat;Cronos;2022;10000;propio;;Ana Paz;15/03/2026;Entregado\n;;;;;;;;;');
  await page.waitForSelector('#resumen:has-text("2 vehículos nuevos")');
  await page.waitForSelector('#resumen:has-text("1 ya existen")');
  assert.equal(await page.inputValue('[data-campo=anio]'), 'Año');
  assert.equal(await page.inputValue('[data-campo=titular]'), 'Consignante');
  await page.click('#importar');
  await page.waitForSelector('#resultado:has-text("2 vehículos nuevos")');
  await page.waitForSelector('#resultado:has-text("1 venta")');
  await guardado();
  await page.goto(`${BASE}/crm.html?demo#/vehiculos`);
  await page.selectOption('#estado', 'todos');
  await page.waitForSelector('.tabla-autos tbody tr:has-text("Ford Ranger 2021")');
  await page.click('.tabla-autos tbody tr:has-text("Ford Ranger 2021")');
  assert.equal(await page.inputValue('[data-c=tenencia]'), 'consigna');
  assert.equal(await page.inputValue('[data-c=km]'), '45.000');
  await page.goto(`${BASE}/crm.html?demo#/ventas`);
  await page.selectOption('#estado', 'todas');
  await page.waitForSelector('tbody tr:has-text("Ana Paz"):has-text("15/03/2026")');

  paso = 'auto importado mal antes (patente en el modelo, sin dominio)';
  await page.goto(`${BASE}/crm.html?demo#/vehiculos`);
  await page.click('#nuevo');
  await page.fill('dialog input[name=marca]', 'KYC');
  await page.fill('dialog input[name=modelo]', 'MAMUT BOX REFRIGERADO AE901ZZ');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('#titulo:has-text("KYC MAMUT")');
  await guardado();

  paso = 'exportar del CRM viejo';
  const { CODIGO_EXPORTAR } = await import('../web/js/exportar-viejo.js');
  const vieja = await ctx.newPage();
  const mensajes = [];
  const bajadas = [];
  vieja.on('dialog', d => { mensajes.push(d.message()); d.accept(); });
  vieja.on('download', d => bajadas.push(d));
  await vieja.goto(`${BASE}/viejo/lista.html`);
  await vieja.evaluate(c => eval(c), CODIGO_EXPORTAR);
  await vieja.waitForFunction(() => true);
  for (let i = 0; i < 100 && !mensajes.some(x => /^Listo/.test(x)); i++) await vieja.waitForTimeout(200);
  assert.match(mensajes.at(-1), /leí 2 de 2 vehículos/, mensajes.join(' | '));
  assert.match(mensajes.at(-1), /Archivos descargados: 4/, mensajes.at(-1));
  const tsv = bajadas.filter(d => d.suggestedFilename() === 'autos-crm-viejo.tsv').at(-1);
  const pdfs = bajadas.filter(d => d.suggestedFilename().endsWith('.pdf'));
  assert.deepEqual(pdfs.map(d => d.suggestedFilename()).sort(), ['AE901ZZ - Informe de infracciones - Scanned Document.pdf', 'AE901ZZ - Titulo o CAT - titu.pdf',
    'AE902ZZ - Informe de infracciones - Scanned Document.pdf', 'AE902ZZ - Titulo o CAT - titu.pdf']);
  const archivoViejo = await tsv.path();
  const archivosPdf = await Promise.all(pdfs.map(async d => ({ name: d.suggestedFilename(), mimeType: 'application/pdf', buffer: await readFile(await d.path()) })));
  await vieja.close();

  paso = 'importar archivo del CRM viejo';
  await page.goto(`${BASE}/crm.html?demo#/importar`);
  await page.setInputFiles('#archivo', archivoViejo);
  await page.waitForSelector('#resumen:has-text("1 vehículo nuevo")');
  await page.waitForSelector('#resumen:has-text("se van a corregir")');
  assert.equal(await page.inputValue('[data-campo=dominio]'), 'Patente');
  assert.equal(await page.inputValue('[data-campo=km]'), 'Kilometraje');
  assert.equal(await page.inputValue('[data-campo=tenencia]'), 'Tipo de ingreso');
  await page.click('#importar');
  await guardado();
  // Primero como los bajó el usuario la primera vez (sin tipo, repetidos): van a "Otros"
  const genericos = archivosPdf.flatMap(f => [{ ...f, name: `${f.name.slice(0, 7)} - download (2).pdf` }, { ...f, name: `${f.name.slice(0, 7)} - Ver.pdf` }]);
  await page.setInputFiles('#docs', genericos);
  await page.waitForSelector('#docs-res:has-text("Se subieron 4 archivos (se saltearon 4 repetidos)")');
  await guardado();
  // Sin saber el papel quedan en "Otros", que se ve en la ficha
  const idAG = await page.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')).vehiculos.find(v => v.dominio === 'AE901ZZ').id);
  await page.goto(`${BASE}/crm.html?demo#/vehiculo/${idAG}/papeles`);
  await page.waitForSelector('.doc-otros .adjunto:has-text("Documento AE901ZZ.pdf")', { timeout: 5000 });
  assert.deepEqual((await page.locator('.doc-otros .adjunto a').allTextContents()).map(t => t.trim()).sort(), ['Documento AE901ZZ (2).pdf', 'Documento AE901ZZ.pdf']);
  await page.goto(`${BASE}/crm.html?demo#/importar`);
  await page.waitForSelector('#docs', { state: 'attached' });
  // Como los bajó el usuario con el código anterior: sin ".pdf" y con quién/fecha/estado en el nombre
  const comoUsuario = archivosPdf.map(f => ({ name: f.name.includes('Titulo')
    ? `${f.name.slice(0, 7)} - titu.pdf - Titulo o CAT - - vendedor de ejemplo, 8 nov 2026 - Recibido`
    : `${f.name.slice(0, 7)} - Scanned Document.pdf - Informe de infracciones - - vendedor de ejemplo, 12 nov 202`, mimeType: 'application/octet-stream', buffer: f.buffer }));
  await page.setInputFiles('#docs', comoUsuario);
  await page.waitForSelector('#docs-res:has-text("se pasaron 4 al papel que corresponde")');
  await guardado();
  await guardado();
  // Después con el tipo de documento: se pasan al papel que corresponde, sin duplicar
  await page.setInputFiles('#docs', archivosPdf);
  await page.waitForSelector('#docs-res:has-text("se saltearon 4 repetidos")');
  await guardado();
  // Subirlos de nuevo no los duplica; un archivo de un auto que no existe avisa cuál falta
  await page.setInputFiles('#docs', [...archivosPdf, { name: 'ZZ999ZZ - download (3).pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF otro') }]);
  await page.waitForSelector('#docs-res:has-text("se saltearon 4 repetidos")');
  await page.waitForSelector('#docs-res:has-text("ZZ999ZZ")');
  await page.goto(`${BASE}/crm.html?demo#/vehiculos`);
  await page.click('.tabla-autos tbody tr:has-text("AE901ZZ")');
  assert.equal(await page.inputValue('[data-c=marca]'), 'KYC');
  assert.equal(await page.inputValue('[data-c=modelo]'), 'Mamut');
  assert.equal((await page.inputValue('[data-c=version]')).toLowerCase(), 'box refrigerado');
  assert.equal(await page.inputValue('[data-c=anio]'), '2023');
  assert.equal(await page.inputValue('[data-c=km]'), '82.000');
  assert.equal(await page.inputValue('[data-c=tipo]'), 'pickup', 'PICK UP del archivo queda como Pick-up');
  assert.equal((await page.textContent('[data-c=tipo] option[value=furgon]')).trim(), 'Camioneta · Furgón', 'se puede elegir furgón');
  assert.equal(await page.inputValue('[data-c=combustible]'), 'Nafta');
  assert.equal(await page.inputValue('[data-c=transmision]'), 'Manual');
  assert.equal(await page.inputValue('[data-c=color]'), 'Blanco');
  assert.equal(await page.inputValue('[data-c=tenencia]'), 'propio');
  assert.match(await page.inputValue('[data-c=notas]'), /VIN: TESTVIN0EJEMPLO01/);
  await page.goto(`${BASE}/crm.html?demo#/vehiculos`);
  const dias = Math.floor((Date.now() - Date.parse('2026-11-16T12:00:00Z')) / 86400000);
  assert.match(await page.textContent('.tabla-autos tbody tr:has-text("AE901ZZ")'), new RegExp(`${dias} días`), 'días en stock desde la fecha de ingreso de Gala');
  await page.click('.tabla-autos tbody tr:has-text("AE901ZZ") .auto-nombre');
  await page.click('.pestanas a:has-text("Papeles")');
  await page.waitForSelector('.doc[data-item=titulo] .adjunto:has-text("Título AE901ZZ.pdf")', { timeout: 5000 });
  assert.equal(await page.inputValue('.doc[data-item=titulo] [data-doc=estado]'), 'listo');
  await page.waitForSelector('.doc[data-item=multas] .adjunto:has-text("Multas - SUAT AE901ZZ.pdf")', { timeout: 5000 });
  assert.equal(await page.locator('.doc-otros').count(), 0, 'ya no queda nada en Otros');
  assert.equal(await page.inputValue('.doc[data-item=multas] [data-doc=estado]'), 'listo');
  assert.equal(await page.inputValue('.doc[data-item=f08] [data-doc=estado]'), 'faltante', 'la fecha 8 nov no se confunde con el 08');
  assert.equal(await page.locator('.adjunto').count(), 2, 'sin archivos duplicados');
  await page.goto(`${BASE}/crm.html?demo#/vehiculos`);
  await page.click('.tabla-autos tbody tr:has-text("AE902ZZ")');
  assert.equal(await page.inputValue('[data-c=tenencia]'), 'consigna');
  assert.equal(await page.inputValue('[data-c=transmision]'), 'Automática');
  assert.equal(await page.inputValue('[data-c=color]'), 'Gris Plata');

  paso = 'importar formato viejo (patente pegada al modelo)';
  await page.goto(`${BASE}/crm.html?demo#/importar`);
  await page.fill('#pegar', 'Vehículo\tAño\tKilómetros\tPrecio\nPeugeot 208 Allure AF123GH\t2021\t25.000 km\tUS$ 17.000\nVolkswagen Gol Trend ABC987\t2014\t110000\t$ 6.500.000');
  await page.waitForSelector('#resumen:has-text("2 vehículos nuevos")');
  await page.click('#importar');
  await guardado();
  await page.goto(`${BASE}/crm.html?demo#/vehiculos`);
  const gol = await page.textContent('.tabla-autos tbody tr:has-text("ABC987")');
  assert.match(gol, /Volkswagen Gol Trend 2014/, gol);
  assert.match(gol, /110\.000 km/);
  const p208 = await page.textContent('.tabla-autos tbody tr:has-text("AF123GH")');
  assert.match(p208, /Peugeot 208 Allure 2021/, p208);
  assert.match(p208, /US\$ 17\.000/);

  paso = 'prompt para sacar los autos de los avisos';
  await page.goto(`${BASE}/crm.html?demo#/importar`);
  await page.fill('#link-ml', 'https://ml.example/tienda');
  await page.click('#copiar-prompt');
  await page.waitForSelector('text=Falta el link de Marketplace');
  await page.fill('#link-mp', 'https://mp.example/perfil');
  await page.click('#copiar-prompt');
  await page.waitForSelector('text=Prompt copiado con los dos links');
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /MercadoLibre: https:\/\/ml\.example\/tienda\r?\nMarketplace: https:\/\/mp\.example\/perfil/);
  await guardado();
  await page.reload();
  await page.waitForSelector('#link-mp');
  assert.equal(await page.inputValue('#link-mp'), 'https://mp.example/perfil', 'los links quedan guardados');

  paso = 'importar sin patente: no duplica lo ya cargado';
  await page.goto(`${BASE}/crm.html?demo#/importar`);
  await page.fill('#pegar', 'Dominio;Marca;Modelo;Version;Año;Kilometros;Color\n;Peugeot;208;Allure;2021;25.000;\n;BMW;Serie 3;BMW 320 Sport;2018;82000;Negro\n;BMW;Serie 3;320 Sport;2018;82300;Negro');
  await page.waitForSelector('#resumen:has-text("1 vehículo nuevo")');
  await page.waitForSelector('#resumen:has-text("2 sin patente para confirmar")');
  assert.match(await page.textContent('#parecidos li:has-text("Peugeot")'), /Ya cargado: *Peugeot 208 Allure 2021 AF123GH/);
  assert.match(await page.textContent('#parecidos li:has-text("BMW")'), /Está dos veces en este archivo/);
  const cuantos = () => page.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')).vehiculos.map(v => `${v.dominio} ${v.marca} ${v.modelo}`));
  const antesImp = (await cuantos()).length;
  await page.click('#parecidos li:has-text("Peugeot") label');
  await page.waitForSelector('#resumen:has-text("2 vehículos nuevos")');
  await page.click('#parecidos li:has-text("Peugeot") label');
  await page.waitForSelector('#resumen:has-text("1 vehículo nuevo")');
  await page.click('#importar');
  await page.waitForSelector('#resultado:has-text("No se cargaron 2 que parecen repetidos")');
  await guardado();
  assert.deepEqual((await cuantos()).slice(antesImp), [' BMW Serie 3'], 'sin patente inventada y una sola vez');
  await page.waitForSelector('#resumen:has-text("2 recién importados de este archivo")');
  assert.equal(await page.locator('#parecidos li').count(), 1, 'lo recién importado no figura como repetido');
  assert.ok(await page.isDisabled('#importar'), 'importar de nuevo el mismo archivo no carga nada');

  paso = 'fotos de varios autos juntos';
  await page.goto(`${BASE}/crm.html?demo#/catalogo`);
  await page.click('main a:has-text("Cargar fotos de varios autos")');
  await page.waitForSelector('#fl-copiar');
  await page.selectOption('#fl-cuantos', 'todos');
  await page.click('#fl-copiar');
  await page.waitForSelector('text=Prompt copiado. Pegalo en la IA.');
  const pedidoFotos = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(pedidoFotos, /MercadoLibre: https:\/\/ml\.example\/tienda/);
  const carpeta208 = pedidoFotos.match(/^(engel-[0-9a-f]{8} Peugeot 208 Allure 2021) → /m)[1];
  const distinta = await page.evaluate(() => { // otra foto de verdad, distinta a la anterior
    const c = document.createElement('canvas'); c.width = 40; c.height = 30; c.getContext('2d').fillRect(5, 5, 9, 9);
    return c.toDataURL('image/png').split(',')[1];
  });
  const modZip = { exports: {} }; // JSZip es para el navegador: se carga a mano
  new Function('module', 'exports', await readFile(new URL('../web/vendor/jszip-3.10.1.min.js', import.meta.url), 'utf8'))(modZip, modZip.exports);
  const zipFotos = new modZip.exports();
  zipFotos.file(`fotos-engel/${carpeta208}/01.png`, PNG);
  zipFotos.file(`fotos-engel/${carpeta208}/02.png`, distinta, { base64: true });
  zipFotos.file(`fotos-engel/${carpeta208}/03.png`, PNG); // repetida
  zipFotos.file('fotos-engel/Auto misterioso/1.png', PNG);
  zipFotos.file('fotos-engel/lista.txt', 'nada');
  await page.setInputFiles('#fl-archivos', { name: 'fotos-engel.zip', mimeType: 'application/zip', buffer: await zipFotos.generateAsync({ type: 'nodebuffer' }) });
  await page.waitForSelector('.fl-lista li:has-text("Auto misterioso")');
  assert.equal(await page.locator('.fl-lista li').count(), 2);
  assert.ok(await page.isDisabled('.fl-lista li:has-text("Auto misterioso") [data-subir]'), 'sin auto elegido no se puede subir');
  await page.waitForFunction(() => document.querySelectorAll('.fl-mini img').length === 2);
  assert.equal(await page.textContent('#fl-subir'), 'Subir 3 fotos de 1 auto');
  await page.check('#fl-publicar');
  await page.click('#fl-subir');
  await page.waitForSelector('#fl-previa:has-text("Se subieron 2 fotos de 1 auto")');
  await page.waitForSelector('#fl-previa:has-text("1 estaba repetida y no se subió")');
  await guardado();
  const con208 = await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('engel-demo-db'));
    const v = db.vehiculos.find(x => x.dominio === 'AF123GH');
    return [v.publicado, db.fotos.filter(f => f.vehiculo_id === v.id).length];
  });
  assert.deepEqual(con208, [true, 2]);
  assert.ok(!(await page.inputValue('#fl-prompt')).includes(carpeta208), 'el que ya tiene fotos sale del pedido');
  // Una carpeta de la compu, con la patente en el nombre
  const carpetaPc = await mkdtemp(join(tmpdir(), 'fotos-'));
  await mkdir(join(carpetaPc, 'Gol ABC987'));
  await writeFile(join(carpetaPc, 'Gol ABC987', 'IMG_1.png'), PNG);
  await page.setInputFiles('#fl-carpeta', carpetaPc);
  await page.waitForSelector('.fl-lista li:has-text("Gol ABC987 · 1 foto")');
  assert.equal(await page.textContent('#fl-subir'), 'Subir 1 foto de 1 auto');
  await rm(carpetaPc, { recursive: true });
  // Subir otra vez lo mismo: viene sin tildar
  await page.setInputFiles('#fl-archivos', { name: `${carpeta208} 01.png`, mimeType: 'image/png', buffer: PNG });
  await page.waitForSelector('.fl-lista li:has-text("ya tiene 2 fotos")');
  assert.ok(await page.isDisabled('#fl-subir'));

  paso = 'marca y modelo';
  await page.goto(`${BASE}/crm.html?demo#/vehiculos`);
  await page.click('#nuevo');
  await page.fill('dialog input[name=dominio]', 'AF777AA');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('[data-c=marca]');
  await page.fill('[data-c=marca]', 'toyota');
  await page.click('main h1');
  await page.fill('[data-c=modelo]', 'Corolla XEI 2.0 CVT');
  await page.click('main h1');
  await page.waitForFunction(() => document.querySelector('[data-c=version]').value === 'XEI 2.0 CVT');
  assert.equal(await page.inputValue('[data-c=marca]'), 'Toyota');
  assert.equal(await page.inputValue('[data-c=modelo]'), 'Corolla');
  await page.fill('[data-c=modelo]', '');
  await page.type('[data-c=modelo]', 'Hil');
  // Salir y volver enseguida al campo no cierra la lista
  await page.evaluate(() => { const c = document.querySelector('[data-c=modelo]'); c.blur(); c.focus(); });
  await page.waitForTimeout(250);
  await page.waitForSelector('.sugerencias li:has-text("Hilux")');
  await page.click('.sugerencias li:has-text("Hilux")');
  assert.equal(await page.inputValue('[data-c=modelo]'), 'Hilux', 'sugiere modelos de la marca');
  await page.fill('[data-c=marca]', '');
  await page.type('[data-c=marca]', 'ky');
  await page.click('.sugerencias li:has-text("KYC")');
  await page.fill('[data-c=modelo]', '');
  assert.deepEqual(await page.locator('.sugerencias:visible li').allTextContents(), ['Mamut', 'V7'], 'KYC con sus modelos');
  await page.fill('[data-c=marca]', 'Toyota');
  await page.fill('[data-c=modelo]', 'Corolla');
  await page.click('main h1');
  await guardado();
  // Botón de Ajustes: ordena un vehículo cargado con todo junto
  await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('engel-demo-db'));
    db.vehiculos.push({ id: 'ord-1', dominio: 'AF888BB', tipo: 'auto', marca: '', modelo: 'Chevrolet S10 High Country 4x4', version: '', creado: new Date().toISOString() });
    localStorage.setItem('engel-demo-db', JSON.stringify(db));
  });
  await page.reload();
  await page.goto(`${BASE}/crm.html?demo#/ajustes`);
  await page.click('#ordenar');
  await page.waitForSelector('#ordenar-res:has-text("Listo")');
  await guardado();
  await page.goto(`${BASE}/crm.html?demo#/vehiculo/ord-1`);
  await page.waitForSelector('[data-c=marca]');
  assert.equal(await page.inputValue('[data-c=marca]'), 'Chevrolet');
  assert.equal(await page.inputValue('[data-c=modelo]'), 'S10');
  assert.equal(await page.inputValue('[data-c=version]'), 'High Country 4x4');

  paso = 'admin cambia contraseña';
  await page.goto(`${BASE}/crm.html?demo#/usuarios`);
  await page.click('[data-clave]');
  assert.ok((await page.inputValue('dialog input[name=clave]')).length >= 14, 'propone una contraseña larga al azar');
  await page.fill('dialog input[name=clave]', 'corta123');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('.aviso:has-text("al menos 10 caracteres")');
  await page.click('[data-clave]');
  await page.fill('dialog input[name=clave]', 'nueva-12345');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('.aviso:has-text("Contraseña cambiada")');
  await page.waitForSelector('.tabla-sesiones');
  assert.ok(await page.locator('.tabla-ingresos td:has-text("127.0.0.1")').count() >= 1, 'muestra los ingresos con IP');

  paso = 'proveedores';
  await enMenu('Proveedores');
  await page.waitForSelector('.vacio:has-text("Todavía no hay proveedores")');
  await page.click('#nuevo');
  await page.fill('dialog input[name=nombre]', 'Autos del Sur');
  await page.fill('dialog input[name=telefono]', '11 4444 5555');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('#titulo:has-text("Autos del Sur")');
  await page.fill('#r-marca', 'peugeot');
  await page.fill('#r-modelo', '208 Allure 1.6');
  await page.fill('#r-anio', '2021');
  await page.fill('#r-km', '30000');
  await page.fill('#r-precio', '17000');
  await page.click('#rapido button');
  await page.waitForSelector('#autos .auto-nombre:has-text("Peugeot 208 Allure 1.6 2021")');
  assert.equal(await page.textContent('#autos td[data-e=Precio]'), 'US$ 17.000', 'un solo precio: el que publica el proveedor');
  assert.equal(await page.inputValue('#r-moneda'), 'USD', 'el formulario queda listo para el siguiente');
  await guardado();
  const prov208 = await page.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')).vehiculos.find(v => v.tenencia === 'proveedor'));
  assert.deepEqual([prov208.tenencia, prov208.marca, prov208.version, prov208.precio_proveedor, prov208.tipo], ['proveedor', 'Peugeot', 'Allure 1.6', 17000, 'hatchback']);
  // Carga desde MercadoLibre: tabla que arma Claude (sin dominio aunque traiga uno)
  await page.click('#copiar-pedido');
  await page.waitForSelector('.aviso:has-text("Pedido copiado")');
  await page.fill('#pegar-ml', `| Marca | Modelo | Versión | Año | Km | Precio | Moneda | Patente | Link |
|---|---|---|---|---|---|---|---|---|
| Volkswagen | Polo | 1.0 MSI 110 CV | 2021 | 45000 | 19500 | USD | MSI110 | https://auto.mercadolibre.com.ar/MLA-1 |
| Peugeot | 208 | Allure 1.6 | 2021 | 30000 | 17000 | USD | | |
| Toyota | Hilux | GR Sport 2.8 | 2024 | 10000 | 52000 | USD | | |`);
  await page.click('#ver-ml');
  await page.waitForSelector('.tabla-ml td:has-text("US$ 19.500")');
  assert.equal(await page.locator('.tabla-ml .insignia:has-text("Ya cargado")').count(), 1, 'el 208 ya estaba cargado');
  assert.equal(await page.locator('.tabla-ml .insignia:has-text("o más: no se carga")').count(), 1, 'la Hilux de US$ 52.000 no se carga');
  assert.equal(await page.textContent('#cargar-ml'), 'Solo agregar 1 auto nuevo');
  await page.click('#cargar-ml');
  await page.waitForSelector('#autos .auto-nombre:has-text("Volkswagen Polo 1.0 MSI 110 CV 2021")');
  await guardado();
  assert.equal(await page.locator('#autos .auto-nombre:has-text("Hilux")').count(), 0, 'no se cargó la de más de US$ 35.000');
  const polo = await page.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')).vehiculos.find(v => v.modelo === 'Polo' && v.tenencia === 'proveedor'));
  assert.deepEqual([polo.dominio, polo.precio_proveedor, polo.precio, polo.notas], ['', 19500, 19500, 'Aviso del proveedor: https://auto.mercadolibre.com.ar/MLA-1'], 'sin dominio, con el aviso');
  await page.click('#autos tr:has-text("Volkswagen Polo") [data-ya-no]');
  await guardado();

  // No se mezcla con nuestro stock
  await enMenu('Vehículos');
  await page.selectOption('#estado', 'todos');
  await page.waitForSelector('.tabla-autos');
  assert.equal(await page.locator('.tabla-autos .auto-nombre:has-text("Allure 1.6")').count(), 0, 'los autos de proveedores no aparecen en Vehículos');
  await page.selectOption('#estado', 'stock');
  // Un interesado que busca un 208: la oportunidad aparece en Proveedores (no en Oportunidades)
  await enMenu('Interesados');
  await page.click('#nuevo');
  await page.fill('dialog input[name=nombre]', 'Marta Ruiz');
  await page.fill('dialog input[name=telefono]', '11 7777 8888');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('#f-busca');
  await page.fill('#f-busca [data-c=b_marca]', 'Peugeot');
  await page.fill('#f-busca [data-c=b_modelo]', '208');
  await page.click('main h1');
  await page.waitForSelector('#coinciden .oportunidad:has-text("Peugeot 208")'); // el propio
  await guardado();
  // Los autos de proveedores se ven solo en su menú: no están en la ficha, el Panel, Oportunidades ni el Control
  assert.equal(await page.locator('#coinciden .oportunidad').count(), 1);
  assert.doesNotMatch(await page.textContent('#coinciden'), /proveedor|Allure 1\.6/i);
  await enMenu('Panel');
  await page.waitForSelector('#agenda');
  assert.match(await enPanel('Marta Ruiz').textContent(), /1 auto\s/, 'el Panel cuenta solo el propio');
  await page.goto(`${BASE}/crm.html?demo#/oportunidades/control`);
  await page.waitForSelector('#ctl-detalle tbody tr');
  assert.doesNotMatch(await page.textContent('#ctl-detalle'), /Allure 1\.6/);
  await enMenu('Oportunidades');
  await page.waitForSelector('main h1:has-text("Oportunidades")');
  assert.equal(await page.locator('article[data-clave]:has-text("Allure 1.6")').count(), 0, 'Oportunidades no muestra autos de proveedores');
  await page.waitForSelector('#cont-proveedores:has-text("1")');
  await enMenu('Proveedores');
  await page.click('a:has-text("Oportunidades con interesados")');
  await page.waitForSelector('#ops article:has-text("Marta Ruiz"):has-text("Allure 1.6")');
  const waProv = await page.getAttribute('#ops a:has-text("WhatsApp al proveedor")', 'href');
  assert.match(decodeURIComponent(waProv), /^https:\/\/wa\.me\/5491144445555\?text=.*Peugeot 208.*Sigue disponible/s);
  // Desde Proveedores la ventana trata solo ese auto; la fecha queda en el cliente y le aparece en el Panel, sin el auto
  await page.selectOption('#ops [data-op=estado]', 'negociando');
  await page.waitForSelector('dialog .cq-auto:has-text("Allure 1.6")');
  assert.equal(await page.locator('dialog .cq-auto').count(), 1);
  await page.click('dialog button:has-text("Guardar")');
  await page.waitForSelector('dialog', { state: 'detached' });
  await guardado();
  await enMenu('Panel');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')).interesados.find(i => i.nombre === 'Marta Ruiz').proximo_contacto), iso(enDias(2)));
  await abrirEnPanel('Marta Ruiz');
  await enPanel('Marta Ruiz').click();
  assert.doesNotMatch(await page.textContent('dialog.flot'), /Allure 1\.6|proveedor/i);
  await page.click('dialog .flot-x');
  await enMenu('Proveedores');
  await page.click('a:has-text("Oportunidades con interesados")');
  await page.selectOption('#ops [data-op=estado]', 'contactado');
  // Al marcar que se contactó se abre la ventana; "Ahora no" deja solo el estado
  await page.waitForSelector('dialog h2:has-text("¿Cómo quedó con Marta Ruiz?")');
  await page.click('dialog button:has-text("Ahora no")');
  await guardado();
  // Los autos con más interesados van arriba, aunque se hayan cargado antes
  const ordenAutos = () => page.locator('.tabla-prov .auto-nombre').allTextContents();
  await page.click('#provs .prov-tarjeta:has-text("Autos del Sur")');
  await page.click('#autos tr:has-text("Volkswagen Polo") [data-volvio]');
  await page.waitForSelector('#autos tr:has-text("Volkswagen Polo") [data-ya-no]');
  await guardado();
  assert.match((await ordenAutos())[0], /208 Allure/, 'en la ficha del proveedor, primero el que tiene interesados');
  await enMenu('Proveedores');
  await page.waitForSelector('#lista .tabla-prov');
  assert.deepEqual((await ordenAutos()).map(t => /208|Polo/.exec(t)[0]), ['208', 'Polo'], 'en la lista, primero el que tiene interesados');
  assert.ok(await page.isVisible('.tabla-prov tr:has-text("208 Allure") .insignia:has-text("1 interesado")'), 'se ve cuántos interesados tiene');
  // Una combinación descartada no cuenta: vuelve a quedar primero el más nuevo
  await page.click('a:has-text("Oportunidades con interesados")');
  await page.selectOption('#ops article:has-text("Marta Ruiz") [data-op=estado]', 'descartada');
  // Se va en el momento y no hay filtro para verla; si fue sin querer, se puede deshacer enseguida
  await page.waitForSelector('#ops article:has-text("Marta Ruiz")', { state: 'detached' });
  await page.click('.aviso:has-text("Coincidencia eliminada") button:has-text("Deshacer")');
  await page.selectOption('#ops article:has-text("Marta Ruiz") [data-op=estado]', 'descartada');
  await page.waitForSelector('#ops article:has-text("Marta Ruiz")', { state: 'detached' });
  await guardado();
  await page.selectOption('[data-filtro-ops]', 'todas');
  assert.equal(await page.locator('#ops article:has-text("Marta Ruiz")').count(), 0, 'lo descartado no se ve ni en "Todas"');
  await page.click('a:has-text("Autos de proveedores")');
  await page.waitForSelector('#lista .tabla-prov');
  assert.deepEqual((await ordenAutos()).map(t => /208|Polo/.exec(t)[0]), ['Polo', '208'], 'lo descartado no cuenta');
  await page.click('.tabla-prov tr:has-text("Polo") [data-ya-no]');
  await page.waitForSelector('.tabla-prov tr:has-text("Polo")', { state: 'detached' });
  await guardado();
  // El proveedor lo vendio: sale de los disponibles y de las oportunidades
  await page.click('[data-ya-no]');
  await page.waitForSelector('.vacio:has-text("No hay autos con ese filtro")');
  await page.selectOption('#f-estado', 'no_estan');
  await page.waitForSelector('.tabla-prov .auto-nombre:has-text("Allure 1.6")');
  await guardado();
  assert.equal(await page.locator('#provs .prov-tarjeta:has-text("0 autos disponibles")').count(), 1);
  // Reemplazar todos sus autos con un archivo: actualiza el que sigue, agrega el nuevo, saca repetidos y borra el resto
  await page.click('#provs .prov-tarjeta:has-text("Autos del Sur")');
  await page.waitForSelector('#titulo:has-text("Autos del Sur")');
  await page.setInputFiles('#archivo-ml', { name: 'autos.csv', mimeType: 'text/csv', buffer: Buffer.from(`Marca,Modelo,Versión,Año,Km,Precio,Moneda,Combustible,Transmisión,Color,Carrocería,Link
Volkswagen,Polo,1.0 MSI 110 CV,2021,45000,18900,USD,Nafta,Manual,Gris,Hatchback,https://auto.mercadolibre.com.ar/MLA-1
Mercedes-Benz,Clase GLA,200 PROGRESSIVE AT,2020,70000,33900,USD,Nafta,Automática,Gris,Hatchback,https://auto.mercadolibre.com.ar/MLA-2
Mercedes-Benz,Clase GLA,200 PROGRESSIVE AT,2020,70000,33900,USD,Nafta,Automática,Gris,Hatchback,https://auto.mercadolibre.com.ar/MLA-3
`) });
  await page.waitForSelector('#vista-ml .nota:has-text("3 avisos leídos"):has-text("1 aviso repetido que no se carga"):has-text("1 cargado que no está en la lista")');
  assert.equal(await page.locator('.tabla-ml .insignia:has-text("Repetido: no se carga")').count(), 1);
  await sinScroll('lista de autos del proveedor');
  await page.click('#reemplazar-ml');
  await page.waitForSelector('dialog[open]:has-text("Se agregan: 1. Ya estaban y se actualizan: 1. No están en la lista y se borran, con sus fotos y seguimiento: 1.")');
  await page.click('dialog[open] button[value=ok]');
  await page.waitForFunction(() => document.querySelectorAll('#autos tbody tr').length === 2);
  await guardado();
  const tras = await page.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')).vehiculos.filter(v => v.tenencia === 'proveedor'));
  assert.deepEqual(tras.map(v => [v.modelo, v.precio, v.dominio, v.tipo, v.archivado]).sort(), [['GLA', 33900, '', 'suv', false], ['Polo', 18900, '', 'hatchback', false]]);
  assert.equal(tras.find(v => v.modelo === 'Polo').id, polo.id, 'el que sigue publicado se actualiza, no se borra');
  // No es nuestro: aunque hubiera quedado publicado, no sale en Catálogo ni en el que ven los clientes
  const fichaProv = page.url();
  await page.evaluate(id => {
    const db = JSON.parse(localStorage.getItem('engel-demo-db'));
    db.vehiculos.find(v => v.id === id).publicado = true;
    localStorage.setItem('engel-demo-db', JSON.stringify(db));
  }, polo.id);
  await page.goto(`${BASE}/crm.html?demo#/catalogo`);
  await page.reload();
  await page.waitForSelector('main table.tabla tbody tr');
  assert.equal(await page.locator(`main a[href*="${polo.id}"]`).count(), 0, 'Catálogo no lista autos de proveedores');
  await page.goto(`${BASE}/crm.html?demo#/vehiculo/${polo.id}/publicar`);
  await page.waitForSelector('main:has-text("Es de un proveedor: no va a nuestro catálogo")');
  assert.equal(await page.locator('#f-cat [data-c=publicado], #copiar-link').count(), 0);
  await page.goto(`${BASE}/catalogo.html?demo`);
  await page.waitForSelector('text=Peugeot 208');
  assert.equal(await page.locator(`[href*="${polo.id}"]`).count() + await page.locator('text=Volkswagen Polo').count(), 0, 'los clientes no ven autos de proveedores');
  await page.goto(fichaProv);
  await page.waitForSelector('#autos tbody tr');
  // Borrar un auto desde la lista, y después el proveedor con todos sus autos
  const nAutos = await page.locator('#autos tbody tr').count();
  await page.click('#autos tr:has-text("Volkswagen Polo") [data-borrar]');
  await page.click('dialog button[value=ok]');
  await page.waitForFunction(n => document.querySelectorAll('#autos tbody tr').length === n - 1, nAutos);
  await page.click('#borrar-menu');
  await page.selectOption('dialog select[name=que]', 'todo');
  await page.click('dialog button:has-text("Seguir")');
  await page.click('dialog[open] button:has-text("Sí, borrar")');
  await page.waitForSelector('.vacio:has-text("Todavía no hay proveedores")');
  await guardado();
  const quedan = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('engel-demo-db')); return [d.proveedores.length, d.vehiculos.filter(v => v.tenencia === 'proveedor').length]; });
  assert.deepEqual(quedan, [0, 0], 'se borró el proveedor y todos sus autos');

  paso = 'historial de contactos';
  const leerDb = () => page.evaluate(() => JSON.parse(localStorage.getItem('engel-demo-db')));
  const nuevaPersona = async (tipo, nombre, tel) => {
    await page.goto(`${BASE}/crm.html?demo#/interesados/activos`);
    await page.click('#nuevo');
    await page.selectOption('dialog select[name=tipo]', tipo);
    await page.fill('dialog input[name=nombre]', nombre);
    await page.fill('dialog input[name=telefono]', tel);
    await page.click('dialog button[value=ok]');
    await page.waitForSelector(tipo === 'vende' ? '#f-auto' : '#f-busca');
  };
  await nuevaPersona('compra', 'Lucía Gómez', '11 5555 1111');
  await page.fill('#f-busca [data-c=b_marca]', 'renault');
  await page.click('main h1');
  await guardado();
  await nuevaPersona('vende', 'Pedro Ruiz', '11 5555 2222');
  await page.fill('#f-auto [data-c=v_marca]', 'Renault');
  await page.fill('#f-auto [data-c=v_modelo]', 'Kangoo');
  await page.fill('#f-auto [data-c=v_anio]', '2018');
  await page.click('main h1');
  await page.waitForSelector('#coinciden .oportunidad:has-text("Lucía Gómez")');
  const waLucia = () => page.getAttribute('#coinciden a:has-text("WhatsApp al comprador")', 'href').then(h => decodeURIComponent(h));
  assert.doesNotMatch(await waLucia(), /de nuevo/, 'el primer mensaje es el de presentación');
  await page.click('#coinciden a:has-text("WhatsApp al comprador")');
  await guardado();
  let d = await leerDb();
  const lucia = d.interesados.find(i => i.nombre === 'Lucía Gómez');
  assert.deepEqual(d.contactos.filter(c => c.interesado_id === lucia.id).map(c => [c.medio, c.sobre]), [['whatsapp', 'Renault Kangoo 2018']], 'el WhatsApp queda en el historial');
  await page.waitForFunction(() => decodeURIComponent(document.querySelector('#coinciden [data-contacto]').href).includes('de nuevo'));
  assert.match(await waLucia(), /Te escribo de nuevo .* por el Renault Kangoo 2018/, 'el segundo WhatsApp es de seguimiento');
  await page.waitForSelector('#coinciden .op-ultimo:has-text("Último contacto")');
  // Fecha para volver a contactar y notas sin entrar a la ficha del cliente
  assert.match(await page.getAttribute('#coinciden .op-cuerpo', 'title'), /Lucía Gómez\n\d\d\/\d\d\/\d{4} · WhatsApp/, 'el historial se ve al pasar el cursor');
  await page.fill('#coinciden .oportunidad .fecha-texto', ddmm(enDias(3)));
  await page.keyboard.press('Tab');
  await page.waitForSelector(`#coinciden .op-cab .insignia:has-text("Contactar el ${ddmm(enDias(3))}")`);
  await page.waitForFunction(f => JSON.parse(localStorage.getItem('engel-demo-db')).oportunidades.some(o => o.proximo_contacto === f), iso(enDias(3)));
  d = await leerDb();
  const opLucia = d.oportunidades.find(o => o.proximo_contacto === iso(enDias(3)));
  assert.equal(opLucia.comprador_id, lucia.id, 'la fecha queda en la combinación');
  assert.equal(d.interesados.find(i => i.id === lucia.id).proximo_contacto ?? null, null, 'no pisa la fecha de la ficha del cliente');
  // En Interesados se ve la fecha de la combinación, grande
  await page.goto(`${BASE}/crm.html?demo#/interesados`);
  await page.waitForSelector('.fila-persona:has-text("Lucía Gómez") .chip-contacto');
  assert.match(await page.textContent('.fila-persona:has-text("Lucía Gómez") .chip-contacto'), new RegExp(ddmm(enDias(3)).slice(0, 5)));
  await page.goBack();
  await page.waitForSelector('#coinciden .oportunidad:has-text("Lucía Gómez")');

  await page.click('#coinciden a:has-text("Lucía Gómez")');
  await page.waitForSelector('#contactos li');
  await page.fill('#contactos li [data-nota]', 'Le pareció cara');
  await page.waitForFunction(id => JSON.parse(localStorage.getItem('engel-demo-db')).contactos.find(c => c.interesado_id === id)?.nota === 'Le pareció cara', lucia.id);
  await page.click('#nuevo-contacto');
  await page.click('dialog .cq-medio summary');
  await page.selectOption('#cq-medio', 'visita');
  await page.fill('#cq-nota', 'Vino a verla, lo piensa');
  await page.click('dialog [data-dias="7"]');
  await page.click('dialog button:has-text("Guardar")');
  await page.waitForFunction(() => document.querySelectorAll('#contactos li').length === 2);
  assert.match(await page.textContent('#contactos li >> nth=0'), /Visita al salón/, 'lo más nuevo arriba');
  await guardado();
  d = await leerDb();
  assert.ok([d.interesados.find(i => i.id === lucia.id), ...d.oportunidades.filter(o => o.comprador_id === lucia.id)].some(x => x.proximo_contacto === iso(enDias(7))));
  assert.equal(d.interesados.find(i => i.id === lucia.id).estado, 'contactado', 'al contactarlo deja de ser nuevo');

  paso = 'descartar cliente';
  await page.click('#descartar');
  await page.fill('dialog textarea[name=motivo]', 'Compró en otro lado');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('#descarte .nota:has-text("no aparece en Interesados")');
  await page.waitForFunction(() => document.querySelectorAll('#contactos li').length === 3);
  assert.equal(await page.locator('#coinciden .oportunidad').count(), 0, 'la combinación descartada no se muestra');
  assert.equal(await page.locator('#coinciden button:has-text("descartada")').count(), 0, 'no hay forma de verlas');
  await guardado();
  d = await leerDb();
  assert.ok(d.interesados.find(i => i.id === lucia.id).descartado);
  assert.deepEqual(d.oportunidades.filter(o => o.comprador_id === lucia.id).map(o => o.estado), ['descartada']);
  await page.goto(`${BASE}/crm.html?demo#/interesados/activos`);
  await page.waitForSelector('#lista');
  assert.equal(await page.locator('#lista a:has-text("Lucía Gómez")').count(), 0, 'el descartado sale de la lista');
  await page.selectOption('#estado', 'descartados');
  await page.waitForSelector('#lista a:has-text("Lucía Gómez")');
  // Al reactivar al cliente vuelven las combinaciones que se fueron con él
  await page.click('#lista a:has-text("Lucía Gómez")');
  await page.click('#reactivar');
  await page.waitForSelector('#coinciden .oportunidad');
  await page.click('#descartar');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('#coinciden .oportunidad', { state: 'detached' });
  await guardado();
  await page.goto(`${BASE}/crm.html?demo#/oportunidades`);
  assert.equal(await page.locator('#estado option[value=descartada]').count(), 0, 'no hay filtro de descartadas');
  // Aparece otra persona que vende un Renault: combinación nueva, Lucía vuelve
  await nuevaPersona('vende', 'Marta Díaz', '11 5555 3333');
  await page.fill('#f-auto [data-c=v_marca]', 'Renault');
  await page.fill('#f-auto [data-c=v_modelo]', 'Clio');
  await page.click('main h1');
  await page.waitForSelector('#coinciden .oportunidad:has-text("Lucía Gómez")');
  await guardado();
  await page.goto(`${BASE}/crm.html?demo#/interesados/activos`);
  await page.waitForSelector('#lista li:has-text("Lucía Gómez") .insignia:has-text("Volvió: coincidencia nueva")');

  paso = 'equipo';
  // Otro vendedor (Juan) con un cliente que tenía que llamar ayer
  await page.evaluate(([ayer]) => {
    const d = JSON.parse(localStorage.getItem('engel-demo-db'));
    const juan = '00000000-0000-4000-8000-0000000000b2';
    d.miembros.push({ user_id: juan, nombre: 'Juan Vendedor', email: 'juan@engel.local', rol: 'vendedor', activo: true, sigue: [], creado: new Date().toISOString() });
    d.interesados.push({ id: '00000000-0000-4000-8000-0000000000c1', nombre: 'Cliente de Juan', telefono: '', tipo: 'compra', estado: 'contactado', origen: 'salon',
      vendedor_id: juan, proximo_contacto: ayer, b_marca: '', b_moneda: 'ARS', creado: new Date().toISOString() });
    localStorage.setItem('engel-demo-db', JSON.stringify(d));
  }, [iso(enDias(-1))]);
  await page.goto(`${BASE}/crm.html?demo#/usuarios`);
  await page.reload();
  await page.waitForSelector('tr:has-text("demo@engel.local") [data-equipo]');
  await page.waitForFunction(() => !document.querySelector('#menu-equipo').hidden);
  assert.match(await page.textContent('tr:has-text("demo@engel.local") .equipo-celda'), /Todos/, 'el administrador ve a todos aunque no elija a nadie');
  await page.click('tr:has-text("demo@engel.local") [data-equipo]');
  await page.check('dialog label:has-text("Juan Vendedor") input');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('tr:has-text("demo@engel.local") .pastilla:has-text("Juan Vendedor")');
  await guardado();
  assert.deepEqual((await leerDb()).miembros.find(m => m.email === 'demo@engel.local').sigue, ['00000000-0000-4000-8000-0000000000b2']);
  await page.waitForFunction(() => !document.querySelector('#menu-equipo').hidden);
  await page.goto(`${BASE}/crm.html?demo#/equipo`);
  await page.waitForSelector('.act-persona:has-text("Juan Vendedor")');
  const textoEquipo = await page.textContent('.act-persona');
  assert.match(textoEquipo, /1 para hacer · 0 hechos/);
  assert.match(textoEquipo, /Preguntarle a Cliente de Juan si sigue buscando/);
  assert.doesNotMatch(textoEquipo, /hizo su trabajo|supervis/i, 'sin lenguaje de control');
  assert.equal(await page.locator('.tabla-equipo').count(), 0, 'sin números por vendedor');
  // Vista previa: lo mismo que ve Juan, pero solo para mirar
  await page.click('.eq-item:has-text("Cliente de Juan")');
  await page.waitForSelector('dialog .flot-solo:has-text("Cliente de Juan Vendedor · Vista previa")');
  assert.deepEqual((await page.locator('dialog button:not(.flot-x)').allTextContents()), ['Cerrar']);
  assert.equal(await page.locator('dialog a, dialog input, dialog textarea, dialog select').count(), 0, 'no se puede hacer nada');
  await page.click('dialog button:has-text("Cerrar")');
  // Juan anota un contacto: llega el aviso y aparece en "Lo que hizo"
  await page.evaluate(async () => {
    const datos = await import('/js/datos.js');
    datos.guardar('contactos', { id: crypto.randomUUID(), interesado_id: '00000000-0000-4000-8000-0000000000c1', fecha: new Date().toLocaleDateString('sv-SE'),
      medio: 'llamada', sobre: '', nota: 'Pasa el lunes', creado_por: '00000000-0000-4000-8000-0000000000b2', creado: new Date().toISOString() });
    datos.guardar('interesados', { id: '00000000-0000-4000-8000-0000000000c1', proximo_contacto: null });
  });
  await page.waitForSelector('.aviso:has-text("Juan Vendedor contactó a Cliente de Juan (Llamada)")');
  await page.waitForSelector('.act-persona .eq-item.hecho:has-text("Contactó a Cliente de Juan"):has-text("Pasa el lunes")');
  assert.match(await page.textContent('.act-resumen'), /0 para hacer · 1 hecho$/, 'al contactarlo pasa de pendiente a hecho');
  // Día por día
  assert.match(await page.textContent('.eq-dia b'), /^Hoy, /);
  await page.click('.eq-dia button:has-text("Ayer")');
  await page.waitForFunction(() => document.querySelector('.eq-dia b').textContent.startsWith('Ayer, '));
  assert.equal(await page.locator('.eq-item.hecho:has-text("Pasa el lunes")').count(), 0, 'cada día muestra lo suyo');
  await page.click('.eq-dia button:has-text("Hoy")');
  await page.waitForSelector('.eq-item.hecho:has-text("Pasa el lunes")');
  // Mapa: persona, cliente y lo que hizo con él; las coincidencias no se dibujan
  await page.click('.eq-vista button:has-text("Mapa")');
  const rama = page.locator('.mapa-ramas li:has-text("Cliente de Juan")');
  await rama.waitFor();
  assert.equal(await rama.getAttribute('class'), 'hecho');
  assert.match(await rama.textContent(), /^\s*Cliente de Juan[\s\S]*Llamada[\s\S]*Pasa el lunes/, 'primero el nombre y después lo que hizo');
  assert.equal(await page.locator('.eq-item').count(), 0);
  await sinScroll('mapa de Equipo');
  await rama.locator('.mapa-cliente').click();
  await page.waitForSelector('dialog .flot-solo:has-text("Vista previa")');
  await page.click('dialog button:has-text("Cerrar")');
  await page.click('.eq-dia button:has-text("Mañana")');
  await page.waitForSelector('.mapa .eq-vacio:has-text("Sin clientes para ese día")');
  await page.click('.eq-dia button:has-text("Hoy")');
  await rama.waitFor();
  await page.click('.eq-vista button:has-text("Lista")');
  await page.waitForSelector('.eq-item.hecho:has-text("Pasa el lunes")');

  paso = 'responsable del auto';
  const nuevoId = n => `00000000-0000-4000-8000-0000000000${n}`;
  await page.evaluate(([auto, cliente, sinResp, propio]) => {
    const d = JSON.parse(localStorage.getItem('engel-demo-db'));
    const base = { version: '', km: 40000, color: 'Gris', combustible: '', transmision: '', notas: '', archivado: false, publicado: false, precio: 15000, moneda: 'USD',
      precio_consultar: false, descripcion: '', ml_estado: 'no', ml_link: '', mp_estado: 'no', mp_link: '', tipo: 'suv', creado: new Date().toISOString() };
    d.vehiculos.push({ ...base, id: auto, dominio: 'AE777ZZ', marca: 'Nissan', modelo: 'Kicks', anio: 2021, tenencia: 'consigna', titular: 'Dueño del Kicks',
      consignante_contacto: '11 2222 3333', responsable_id: d.miembros[0].user_id });
    d.vehiculos.push({ ...base, id: sinResp, dominio: 'AE778ZZ', marca: 'Nissan', modelo: 'Murano', anio: 2010, tenencia: 'consigna', titular: '', consignante_contacto: '', responsable_id: null });
    d.vehiculos.push({ ...base, id: propio, dominio: 'AE779ZZ', marca: 'Nissan', modelo: 'Versa', anio: 2015, tenencia: 'propio', titular: '', consignante_contacto: '', responsable_id: d.miembros[0].user_id });
    d.interesados.push({ ...d.interesados.find(i => i.tipo === 'compra' && i.b_marca), id: cliente, nombre: 'Cliente Nissan', estado: 'nuevo', descartado: null, proximo_contacto: null,
      b_tipo: '', b_marca: 'Nissan', b_modelo: '', b_anio_desde: null, b_anio_hasta: null, b_km_max: null, b_precio_max: null, b_color: '', b_combustible: '', b_transmision: '',
      vendedor_id: d.miembros[0].user_id, creado: new Date().toISOString() });
    localStorage.setItem('engel-demo-db', JSON.stringify(d));
  }, [nuevoId('d1'), nuevoId('d2'), nuevoId('d3'), nuevoId('d4')]);
  await page.goto(`${BASE}/crm.html?demo#/vehiculo/${nuevoId('d1')}`);
  await page.reload();
  await page.selectOption('[data-c=responsable_id]', { label: 'Juan Vendedor' });
  await page.waitForSelector('#subtitulo:has-text("Responsable: Juan Vendedor")');
  await guardado();
  // En la coincidencia se ve a quién preguntarle por el auto, aparte del vendedor del cliente
  await page.goto(`${BASE}/crm.html?demo#/interesado/${nuevoId('d2')}`);
  const tarjeta = page.locator('#coinciden .oportunidad:has-text("Kicks")');
  await tarjeta.locator('.op-responsable:has-text("Responsable del auto: Juan Vendedor")').waitFor();
  assert.doesNotMatch(await tarjeta.textContent(), /Consultale/);
  assert.equal(await page.locator('#coinciden .oportunidad:has-text("Versa")').count(), 1);
  assert.equal(await page.locator('#coinciden .oportunidad:has-text("Versa") .op-responsable').count(), 0, 'un auto propio no lleva responsable');
  assert.match(await tarjeta.locator('.op-cab').textContent(), /Vendedor del cliente: Usuario de prueba/);
  assert.equal(await page.locator('#coinciden .oportunidad:has-text("Murano") .op-responsable a:has-text("Asignar")').count(), 1, 'sin responsable: se puede asignar');
  await sinScroll('oportunidad con responsable');
  // Lista de vehículos: se ve y se filtra por responsable
  await enMenu('Vehículos');
  await page.selectOption('#responsable', { label: 'Responsable: Juan Vendedor' });
  await page.waitForFunction(() => document.querySelectorAll('.tabla-autos tbody tr').length === 1);
  await page.waitForSelector('.tabla-autos tr:has-text("Kicks") .auto-resp:has-text("Responsable: Juan Vendedor")');
  await page.selectOption('#responsable', 'sin');
  await page.waitForSelector('.tabla-autos tr:has-text("Murano") .auto-resp:has-text("Sin responsable")');
  assert.equal(await page.locator('.tabla-autos tbody tr').count(), 1, 'los propios no cuentan como "sin responsable"');
  await sinScroll('vehículos por responsable');
  await page.selectOption('#responsable', '');
  await page.waitForSelector('.tabla-autos tr:has-text("Versa")');
  assert.equal(await page.locator('.tabla-autos tr:has-text("Versa") .auto-resp').count(), 0);
  // Desde la coincidencia se asigna el que faltaba, y el Panel también lo muestra
  await page.goto(`${BASE}/crm.html?demo#/interesado/${nuevoId('d2')}`);
  await page.click('#coinciden .oportunidad:has-text("Murano") .op-responsable a:has-text("Asignar")');
  await page.selectOption('[data-c=responsable_id]', { label: 'Juan Vendedor' });
  await page.waitForSelector('#subtitulo:has-text("Responsable: Juan Vendedor")');
  await guardado();
  await enMenu('Panel');
  await abrirEnPanel('Cliente Nissan');
  await enPanel('Cliente Nissan').click();
  await page.waitForSelector('dialog .flot-item:has-text("Murano") .op-responsable:has-text("Juan Vendedor")');

  paso = '¿cómo quedó?';
  const idNissan = nuevoId('d2');
  const opsNissan = async () => Object.fromEntries((await leerDb()).oportunidades.filter(o => o.comprador_id === idNissan).map(o => [o.vehiculo_id.slice(-2), `${o.estado} ${o.proximo_contacto || ''}`.trim()]));
  const datoNissan = async () => (await leerDb()).interesados.find(i => i.id === idNissan);
  const charlas = async () => (await leerDb()).contactos.filter(c => c.interesado_id === idNissan);
  const guardarCharla = async () => { await page.click('dialog button:has-text("Guardar")'); await page.waitForSelector('dialog', { state: 'detached' }); await guardado(); };
  await page.click('dialog [data-que=sigue]');
  await page.waitForSelector('dialog h2:has-text("¿Cómo quedó con Cliente Nissan?")');
  assert.equal(await page.getAttribute('dialog.flot-quedo [data-que=sigue]', 'aria-pressed'), 'true', 'queda elegido lo que tocó');
  assert.equal(await page.locator('.cq-auto input:checked').count(), 3, 'arrancan todos tildados');
  await page.uncheck('.cq-auto:has-text("Murano") input');
  assert.match(await page.textContent('.cq-auto:has-text("Murano")'), /Se elimina/);
  await page.uncheck('.cq-auto:has-text("Versa") input');
  await sinScroll('ventana cómo quedó');
  await page.uncheck('.cq-auto:has-text("Kicks") input');
  await page.click('dialog button:has-text("Guardar")');
  await page.waitForSelector('.cq-error:has-text("Tildá con qué auto seguimos")');
  // Se puede seguir con varios
  await page.check('.cq-auto:has-text("Kicks") input');
  await page.check('.cq-auto:has-text("Murano") input');
  await page.fill('#cq-nota', 'Le gustaron los dos');
  await page.click('dialog.flot-quedo button:has-text("Sin fecha")');
  await page.waitForSelector('.cq-cuando:has-text("No te va a aparecer en el Panel")');
  await page.click('dialog [data-dias="2"]');
  await guardarCharla();
  assert.deepEqual(await opsNissan(), { d1: `contactado ${iso(enDias(2))}`, d3: `contactado ${iso(enDias(2))}`, d4: 'descartada' }, 'siguen los dos, con la fecha, y el otro se elimina');
  assert.deepEqual((await charlas()).map(c => c.nota), ['Le gustaron los dos'], 'una sola charla por los dos autos');
  await page.waitForSelector('#agenda .cliente[data-cuando=futuro]:has-text("Cliente Nissan")', { state: 'attached' }); // pasa a los próximos días
  await page.click('.aviso-boton:has-text("Deshacer")');
  await page.waitForSelector('#agenda .cliente:has-text("Cliente Nissan"):has-text("nuevos")', { state: 'attached' });
  await guardado();
  assert.equal((await charlas()).length, 0, 'deshacer saca también la charla');
  // Seguir con uno solo elimina el otro
  await abrirEnPanel('Cliente Nissan');
  await enPanel('Cliente Nissan').click();
  await page.click('dialog [data-que=sigue]');
  for (const a of ['Murano', 'Versa']) await page.uncheck(`.cq-auto:has-text("${a}") input`);
  await guardarCharla();
  assert.deepEqual(await opsNissan(), { d1: `contactado ${iso(enDias(2))}`, d3: 'descartada', d4: 'descartada' });
  // No contestó: no se elimina nada
  await page.goto(`${BASE}/crm.html?demo#/interesado/${idNissan}`);
  await page.click('#nuevo-contacto');
  await page.click('dialog [data-que=nada]');
  await page.fill('#cq-nota', 'Le dejé un mensaje');
  await page.click('dialog [data-dias="1"]');
  await guardarCharla();
  assert.equal((await opsNissan()).d1, `contactado ${iso(enDias(1))}`);
  assert.ok((await charlas()).some(c => c.nota === 'No contestó. Le dejé un mensaje'));
  // Le sigo buscando: se van los autos, el cliente queda en Interesados con fecha
  await page.click('#nuevo-contacto');
  await page.click('dialog [data-que=busco]');
  await page.waitForSelector('.cq-nota:has-text("Cliente Nissan sigue en Interesados")');
  await page.fill('#cq-nota', 'Quiere algo más grande');
  await guardarCharla();
  assert.deepEqual(await opsNissan(), { d1: 'descartada', d3: 'descartada', d4: 'descartada' });
  assert.equal((await datoNissan()).descartado ?? null, null, 'el cliente no se borra');
  assert.equal((await datoNissan()).proximo_contacto, iso(enDias(7)));
  await page.waitForSelector('#coinciden .oportunidad', { state: 'detached' });
  // Sin autos: igual se anota la charla, la fecha y (si quiere) lo que cambió
  await page.click('#nuevo-contacto');
  await page.waitForSelector('dialog .flot-bajada:has-text("sin autos por ahora")');
  assert.deepEqual((await page.locator('dialog [data-que]').allTextContents()).map(t => t.replace(/(Le avisamos|Probás|Compró).*/, '')), ['Sigue buscando', 'No contestó', 'Ya no busca']);
  await page.fill('#cq-nota', 'Ahora mira pickups');
  await page.click('dialog [data-dias=otra]');
  await page.fill('dialog [data-otra] .fecha-texto', ddmm(enDias(20)));
  await page.keyboard.press('Tab');
  await page.fill('.cq-busca [data-c=b_modelo]', 'Frontier');
  await guardarCharla();
  assert.equal((await datoNissan()).proximo_contacto, iso(enDias(20)));
  assert.equal((await datoNissan()).b_modelo, 'Frontier');
  assert.equal(await page.inputValue('#f-busca [data-c=b_modelo]'), 'Frontier', 'la ficha muestra el cambio');
  assert.ok((await charlas()).some(c => c.nota === 'Ahora mira pickups'));
  // Ya no busca: sale de Interesados y queda el historial
  await page.click('#nuevo-contacto');
  await page.click('dialog [data-que=fin]');
  assert.equal(await page.locator('dialog .cq-plazos').isVisible(), false, 'no pide fecha');
  await page.fill('#cq-nota', 'Compró en otro lado');
  await guardarCharla();
  assert.ok((await datoNissan()).descartado);
  assert.ok((await charlas()).some(c => c.nota === 'Compró en otro lado'));

  paso = 'aviso al cargar un auto';
  const habil = await page.evaluate(() => import('/js/util.js').then(m => m.proximoHabil(m.hoy())));
  const deOtro = '00000000-0000-4000-8000-0000000000c7';
  await page.evaluate(([id]) => {
    const d = JSON.parse(localStorage.getItem('engel-demo-db'));
    const base = { ...d.interesados.find(i => i.nombre === 'Cliente Nissan'), estado: 'nuevo', descartado: null, proximo_contacto: null, b_marca: 'Subaru', b_modelo: 'Forester', creado: '2026-01-05T12:00:00Z' };
    d.interesados.push({ ...base, id, nombre: 'Busca Subaru', vendedor_id: d.miembros[0].user_id },
      { ...base, id: id.replace('c7', 'c8'), nombre: 'Otro Subaru', vendedor_id: '00000000-0000-4000-8000-0000000000b2' });
    // Se anotó que se habló con él ayer, antes de que entre el auto
    d.contactos.push({ id: id.replace('c7', 'e7'), interesado_id: id, fecha: '2026-01-06', medio: 'llamada', sobre: '', nota: 'Espera', creado: '2026-01-06T12:00:00Z', creado_por: d.miembros[0].user_id });
    localStorage.setItem('engel-demo-db', JSON.stringify(d));
  }, [deOtro]);
  await page.goto(`${BASE}/crm.html?demo#/vehiculos`);
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#nuevo'));
  await page.evaluate(() => import('/js/vistas/vehiculos.js').then(m => { m.nuevoVehiculo(); }));
  await page.fill('dialog input[name=marca]', 'Subaru');
  await page.fill('dialog input[name=modelo]', 'Forester');
  await page.click('dialog h2');
  await page.click('dialog button[value=ok]');
  const avisoAuto = page.locator('.aviso:has-text("Subaru Forester coincide con 2 clientes")');
  await avisoAuto.waitFor();
  assert.match(await avisoAuto.textContent(), /Busca Subaru[\s\S]*Otro Subaru \(lo atiende Juan Vendedor\)|Otro Subaru \(lo atiende Juan Vendedor\)[\s\S]*Busca Subaru/);
  assert.match(await avisoAuto.textContent(), /Quedó programado contactarlos (mañana|el )/);
  await avisoAuto.locator('button').click();
  await page.waitForURL(/#\/vehiculo\/.*\/interesados/);
  await guardado();
  await enMenu('Panel');
  await abrirEnPanel('Busca Subaru');
  assert.equal(await enPanel('Busca Subaru').getAttribute('data-cuando'), 'coinciden', 'entró un auto después de la charla: vuelve, para el próximo día hábil');
  // Según cuándo entró el auto y si tiene una fecha puesta: cada cliente en un solo grupo
  const subaru = async (creado, fecha) => {
    await page.evaluate(([cuando, f, id]) => {
      const d = JSON.parse(localStorage.getItem('engel-demo-db'));
      const v = d.vehiculos.find(x => x.modelo === 'Forester');
      v.creado = `${cuando}T15:00:00Z`;
      for (const o of d.oportunidades) if (o.clave.endsWith(v.id)) o.avisado = v.creado;
      d.interesados.find(x => x.id === id).proximo_contacto = f;
      localStorage.setItem('engel-demo-db', JSON.stringify(d));
    }, [creado, fecha, deOtro]);
    await page.goto(`${BASE}/crm.html?demo#/`);
    await page.reload();
    await enPanel('Busca Subaru').waitFor({ state: 'attached' });
    assert.equal(await enPanel('Busca Subaru').count(), 1, 'no se repite');
    return `${await enPanel('Busca Subaru').getAttribute('data-cuando')} · ${(await enPanel('Busca Subaru').textContent()).replace(/\s+/g, ' ').trim()}`;
  };
  await enMenu('Panel');
  assert.match(await subaru('2026-02-03', null), /^coinciden .*1 nuevo Entró el 03\/02$/, 'pasó el día programado: vuelve a su grupo, no es un atrasado');
  assert.match(await subaru('2026-02-03', iso(enDias(20))), /^futuro .*1 nuevo/, 'con fecha puesta queda en su fecha, aunque sea lejos');
  assert.match(await subaru('2026-02-03', iso(enDias(-1))), /^vencido .*Era el/, 'atrasado: la fecha la puso el equipo');
  const previo = await page.evaluate(() => import('/js/util.js').then(m => (m.esHabil(m.hoy()) ? m.sumarDias(m.hoy(), -1) : '')));
  if (previo) assert.match(await subaru(previo, null), /^hoy .*Hoy$/, 'llegó el día programado: para hoy');
  // Sin nadie en ese grupo, igual se ve, en 0
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('engel-demo-db'));
    localStorage.setItem('copia-db', JSON.stringify(d));
    for (const i of d.interesados) i.proximo_contacto = i.proximo_contacto || '2027-12-01';
    localStorage.setItem('engel-demo-db', JSON.stringify(d));
  });
  await page.reload();
  await page.click('#agenda summary.agenda-grupo.coinciden');
  assert.match(await page.textContent('#agenda details.coinciden'), /sin contactar0\s*Ningún cliente con coincidencias quedó sin contactar/);
  await page.evaluate(() => { localStorage.setItem('engel-demo-db', localStorage.getItem('copia-db')); localStorage.removeItem('copia-db'); });
  // En Equipo, los de cada uno van aparte: no figuran como atrasados
  await subaru('2026-02-03', null);
  await page.goto(`${BASE}/crm.html?demo#/equipo`);
  const sueltos = page.locator('.act-persona:has-text("Juan Vendedor") .eq-sueltos');
  await sueltos.locator('summary').click();
  assert.match((await sueltos.locator('.eq-item:has-text("Otro Subaru")').textContent()), /^Sin contactar/);
  await sinScroll('Equipo: sin contactar');
  await subaru(iso(enDias(0)), null);
  await page.goto(`${BASE}/crm.html?demo#/interesados`);
  assert.match(await page.textContent('.fila-persona:has-text("Busca Subaru") .chip-contacto'), new RegExp(`Mañana|${habil.slice(8)}/${habil.slice(5, 7)}`));

  paso = 'mi cuenta: seguridad';
  await page.goto(`${BASE}/crm.html?demo#/cuenta`);
  await page.waitForSelector('.lista-sesiones li:has-text("Este dispositivo")');

  for (const r of ['catalogo', 'ajustes', 'usuarios', 'cuenta', 'interesados', 'proveedores', 'proveedores/oportunidades', 'equipo', 'oportunidades/control']) {
    paso = `pantalla ${r}`;
    await page.goto(`${BASE}/crm.html?demo#/${r}`);
    await page.waitForSelector('main h1');
    await sinScroll(r);
  }
  await page.screenshot({ path: `tests/captura-${viewport.width}.png`, fullPage: false });
  await ctx.close();
}

try {
  // Sin nada corre los dos tamaños; "node tests/recorrido.mjs 375" corre uno solo
  const solo = Number(process.argv[2]) || 0;
  for (const v of [{ width: 1280, height: 860 }, { width: 375, height: 740 }]) if (!solo || v.width === solo) await correr(v);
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
