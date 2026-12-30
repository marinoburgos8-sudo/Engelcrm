// Auditoria visual: compara todas las pantallas de una version anterior con las de ahora
// (mismos datos de ejemplo, misma hora) y dice cuales cambiaron. Sirve para confirmar que un
// cambio no toco pantallas que no tenian que ver con el pedido (ver docs/CAMBIOS.md).
// Uso: node tests/auditar.mjs [version anterior, por defecto HEAD] [carpeta para guardar antes/despues]
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const raiz = new URL('..', import.meta.url).pathname;
const version = process.argv[2] || 'HEAD';
const salida = process.argv[3];
const TIPOS = { '.woff2': 'font/woff2', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const id = n => `00000000-0000-4000-8000-0000000000${n}`;

// Pantallas del CRM (nombre que ve el usuario -> direccion). Al agregar una pantalla, sumarla aca.
const PANTALLAS = {
  Panel: '', Vehículos: 'vehiculos', 'Ficha de un auto en consigna': `vehiculo/${id('a1')}`, 'Ficha de un auto propio': `vehiculo/${id('a2')}`,
  'Ficha de un auto: papeles': `vehiculo/${id('a1')}/papeles`, 'Ficha de un auto: publicación': `vehiculo/${id('a1')}/publicar`,
  'Ficha de un auto: interesados': `vehiculo/${id('a1')}/interesados`, Ventas: 'ventas', 'Una venta': `venta/${id('d1')}`, 'Nueva venta': 'venta/nueva',
  Proveedores: 'proveedores', 'Un proveedor': `proveedor/${id('e1')}`, 'Oportunidades de proveedores': 'proveedores/oportunidades',
  Oportunidades: 'oportunidades', 'Control de oportunidades': 'oportunidades/control', Interesados: 'interesados',
  'Cliente que compra': `interesado/${id('c1')}`, 'Cliente sin coincidencias': `interesado/${id('c2')}`, 'Cliente que vende': `interesado/${id('c3')}`,
  Equipo: 'equipo', Infracciones: 'infracciones', Catálogo: 'catalogo', 'Fotos de varios autos': 'fotos', Historial: 'historial', Importar: 'importar', Ajustes: 'ajustes', Usuarios: 'usuarios', 'Mi cuenta': 'cuenta',
  'Catálogo público': '*catalogo.html?demo',
};
const AHORA = new Date('2026-12-15T15:00:00Z'); // hora fija: "hoy" es siempre el mismo dia

function datos() {
  const yo = id('01'); const juan = id('b2'); const creado = '2026-12-10T13:00:00.000Z';
  const auto = d => ({ dominio: '', tipo: 'auto', version: '', color: 'Gris', combustible: 'Nafta', transmision: 'Manual', notas: '', archivado: false, publicado: true, moneda: 'USD',
    precio_consultar: false, descripcion: '', titular: '', consignante_contacto: '', ml_estado: 'no', ml_link: '', mp_estado: 'no', mp_link: '', responsable_id: juan, creado_por: juan, creado, ...d });
  const persona = d => ({ telefono: '11 5555 0101', email: '', origen: 'salon', estado: 'nuevo', notas: '', vendedor_id: yo, creado_por: yo, proximo_contacto: null, descartado: null, creado,
    b_tipo: '', b_marca: '', b_modelo: '', b_color: '', b_combustible: '', b_transmision: '', b_otros: '', b_moneda: 'USD', v_moneda: 'USD', ...d });
  return {
    miembros: [{ user_id: yo, nombre: 'Usuario de prueba', email: 'demo@engel.local', rol: 'admin', activo: true, creado },
      { user_id: juan, nombre: 'Juan Vendedor', email: 'juan@engel.local', rol: 'vendedor', activo: true, creado }],
    vehiculos: [auto({ id: id('a1'), dominio: 'AB123CD', marca: 'Toyota', modelo: 'Corolla', anio: 2019, km: 78000, precio: 17500, tenencia: 'consigna', titular: 'Consignante Uno', consignante_contacto: '11 5555 0202' }),
      auto({ id: id('a2'), dominio: 'AC456EF', marca: 'Toyota', modelo: 'Corolla', anio: 2020, km: 61000, precio: 19800, tenencia: 'propio' }),
      auto({ id: id('a3'), dominio: 'AD789GH', marca: 'Fiat', modelo: 'Cronos', anio: 2021, km: 30000, precio: 14000, tenencia: 'propio' }),
      auto({ id: id('a5'), dominio: 'AA321BC', marca: 'Toyota', modelo: 'Corolla', anio: 2016, km: 120000, precio: 11000, tenencia: 'propio' }),
      auto({ id: id('a4'), marca: 'Toyota', modelo: 'Corolla', anio: 2018, km: 90000, precio: 15000, tenencia: 'proveedor', proveedor_id: id('e1'), publicado: false })],
    interesados: [persona({ id: id('c1'), tipo: 'compra', nombre: 'Cliente Comprador', b_marca: 'Toyota', b_modelo: 'Corolla' }),
      persona({ id: id('c2'), tipo: 'compra', nombre: 'Cliente Sin Autos', b_marca: 'Ford', b_modelo: 'Ranger', vendedor_id: juan, proximo_contacto: '2026-12-17' }),
      persona({ id: id('c3'), tipo: 'vende', nombre: 'Cliente Vendedor', v_tipo: 'auto', v_marca: 'Toyota', v_modelo: 'Corolla', v_anio: 2017, v_km: 99000, v_precio: 13000 }),
      persona({ id: id('c4'), tipo: 'compra', nombre: 'Cliente Atrasado', b_marca: 'Fiat', b_modelo: 'Cronos', estado: 'contactado', proximo_contacto: '2026-12-12' })],
    ventas: [{ id: id('d1'), vehiculo_id: id('a3'), vendedor_id: juan, cliente_nombre: 'Cliente Venta', cliente_contacto: '11 5555 0303', estado: 'en_proceso', fecha_venta: '2026-12-09', fecha_entrega: '2026-12-18',
      precio: 14000, moneda: 'USD', notas: '', creado, creado_por: juan }],
    contactos: [{ id: id('f1'), interesado_id: id('c4'), fecha: '2026-12-10', medio: 'llamada', sobre: 'Fiat Cronos 2021', nota: 'Lo piensa', creado, creado_por: juan }],
    infracciones: [{ id: id('g1'), dominio: 'AB123CD', municipio: 'Ciudad de Buenos Aires', cantidad: 2, estado: 'impaga', responsable: 'Gestor', detalles: '', creado }],
    proveedores: [{ id: id('e1'), nombre: 'Proveedor Uno', telefono: '11 5555 0404', notas: '', archivado: false, creado }],
    permutas: [], documentos: [], archivos: [], fotos: [], auditoria: [],
    oportunidades: [{ clave: `${id('c1')}:v:${id('a5')}`, comprador_id: id('c1'), vehiculo_id: id('a5'), oferente_id: null, estado: 'descartada', notas: '', proximo_contacto: null, creado, actualizado: creado }],
    municipios: [{ id: id('h1'), nombre: 'Ciudad de Buenos Aires', url: 'https://buenosaires.gob.ar/', orden: 1 }], config: [],
  };
}

// La version anterior se copia a una carpeta temporal (no toca la carpeta de trabajo)
const temporal = await mkdtemp(join(tmpdir(), 'auditar-'));
execFileSync('tar', ['-x', '-C', temporal], { input: execFileSync('git', ['-C', raiz, 'archive', version, 'web'], { maxBuffer: 1 << 28 }) });
// Las dos versiones se abren en la misma direccion (no sale a internet: los archivos se leen del disco)
const BASE = 'http://localhost:4321/';
const antes = join(temporal, 'web');
const ahora = join(raiz, 'web');
const nav = await chromium.launch();
const errores = [];

// Cada pantalla se abre en un navegador aparte, con los datos recien cargados
async function capturar(carpeta, cual, ancho, [nombre, ruta]) {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: 800 }, isMobile: ancho < 700, hasTouch: ancho < 700, colorScheme: 'light', reducedMotion: 'reduce' });
  try {
    await ctx.route('**/*', async r => {
      const arch = normalize(decodeURIComponent(new URL(r.request().url()).pathname)).replace(/^\/+/, '') || 'index.html';
      // En las versiones viejas el CRM estaba en index.html
      const leer = () => readFile(join(carpeta, arch)).catch(e => { if (arch !== 'crm.html') throw e; return readFile(join(carpeta, 'index.html')); });
      try { await r.fulfill({ body: await leer(), contentType: TIPOS[extname(arch)] || 'application/octet-stream' }); } catch { await r.fulfill({ status: 404, body: 'no' }).catch(() => {}); }
    });
    await ctx.clock.setFixedTime(AHORA);
    await ctx.addInitScript(d => { localStorage.setItem('engel-demo-db', d); localStorage.setItem('engel-demo-sesion', '1'); }, JSON.stringify(datos()));
    const page = await ctx.newPage();
    page.on('pageerror', e => errores.push(`${cual} · ${nombre}: ${e.message}`));
    const publica = ruta.startsWith('*');
    await page.goto(publica ? BASE + ruta.slice(1) : `${BASE}crm.html?demo#/${ruta}`);
    // Si la pantalla no abrio (ingreso, "no existe"), la comparacion no serviria: se avisa como error
    if (!publica && !await page.waitForSelector('#vista h1', { timeout: 8000 }).then(() => true, () => false)) errores.push(`${cual} · ${nombre}: la pantalla no abrió`);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
    // La foto vale cuando tres seguidas salen iguales (ya no se mueve nada)
    let png; let otra; let iguales = 0;
    for (let k = 0; k < 12; k++) {
      await page.evaluate(() => { for (const a of document.querySelectorAll('#avisos > *')) a.remove(); });
      otra = await page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide' });
      iguales = png?.equals(otra) ? iguales + 1 : 0;
      if (iguales === 2) break;
      png = otra;
      await page.waitForTimeout(100);
    }
    return { png: otra, texto: await page.evaluate(() => document.body.innerText) };
  } finally { await ctx.close(); }
}

// El navegador a veces dibuja un borde con 1 punto de color de diferencia (invisible): eso no cuenta como cambio
const comparador = await nav.newPage();
const seVenIguales = (a, b) => comparador.evaluate(async fotos => {
  const [x, y] = await Promise.all(fotos.map(async f => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${f}`)).blob());
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d');
    c.drawImage(img, 0, 0);
    return c.getImageData(0, 0, img.width, img.height);
  }));
  return x.width === y.width && x.height === y.height && x.data.every((v, k) => Math.abs(v - y.data[k]) <= 4);
}, [a.toString('base64'), b.toString('base64')]);

const cambiaron = new Map();
try {
  const cola = Object.entries(PANTALLAS).flatMap(p => [[p, 1280, 'compu'], [p, 375, 'celular']]);
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let x; (x = cola.shift());) {
      const [p, ancho, nombre] = x;
      const [a, b] = await Promise.all([capturar(antes, 'antes', ancho, p), capturar(ahora, 'ahora', ancho, p)]);
      if (a.png.equals(b.png) || await seVenIguales(a.png, b.png)) continue;
      cambiaron.set(p[0], [...(cambiaron.get(p[0]) || []), `${nombre}${a.texto === b.texto ? ' (solo el aspecto)' : ''}`]);
      if (salida) {
        await mkdir(salida, { recursive: true });
        const arch = `${p[0].toLowerCase().replace(/[^a-záéíóúñ0-9]+/gi, '-')}-${nombre}`;
        await writeFile(join(salida, `${arch}-1-antes.png`), a.png);
        await writeFile(join(salida, `${arch}-2-ahora.png`), b.png);
      }
    }
  }));
} finally {
  await nav.close();
  await rm(temporal, { recursive: true, force: true });
}
const total = Object.keys(PANTALLAS).length;
console.log(`Comparado con ${version}: ${total} pantallas, en compu y celular.`);
console.log(cambiaron.size ? `CAMBIARON ${cambiaron.size}:` : 'NINGUNA CAMBIÓ.');
for (const p of Object.keys(PANTALLAS)) if (cambiaron.has(p)) console.log(`  - ${p}: ${cambiaron.get(p).sort().join(', ')}`);
console.log(`Quedaron iguales ${total - cambiaron.size}.`);
if (errores.length) { console.log(`ERRORES EN PANTALLA:\n  ${[...new Set(errores)].join('\n  ')}`); process.exitCode = 1; }
