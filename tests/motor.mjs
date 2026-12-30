// Prueba el sistema con el motor REAL (web/js/db-supabase.js y la biblioteca de Supabase) contra una base de mentira
// que responde como Supabase: ingreso, usuarios nuevos, guardado, cortes, sesion cerrada por un administrador y avisos en el momento.
// El recorrido (tests/recorrido.mjs) usa el modo prueba, que no pasa por aca.
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { SUPABASE_URL, ESQUEMA_REQUERIDO } from '../web/js/config.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const RAIZ = new URL('../web/', import.meta.url).pathname;
const CSP = (await readFile(join(RAIZ, '_headers'), 'utf8')).match(/^\s+Content-Security-Policy: (.*)$/m)[1];
const TIPOS = { '.woff2': 'font/woff2', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const SITIO = 'https://engel.prueba';

// --------------------------- La base de mentira ---------------------------
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ANA = { id: id(1), email: 'ana@ejemplo.com', clave: 'clave-de-ana-1' };
const BETO = { id: id(2), email: 'beto@ejemplo.com', clave: 'clave-de-beto-1' };
const NUEVA = { id: id(3), email: 'nueva@ejemplo.com', clave: 'clave-de-nueva-1' };
const gente = [ANA, BETO, NUEVA];
const miembro = (u, rol, activo) => ({ user_id: u.id, nombre: u.email.split('@')[0], email: u.email, rol, activo, sigue: [], creado: '2026-01-01T12:00:00Z' });
const auto = (n, datos) => ({ id: id(n), dominio: '', tipo: 'auto', marca: 'Fiat', modelo: 'Cronos', version: '', anio: 2020, km: 50000, color: '', combustible: '', transmision: '',
  tenencia: 'propio', titular: '', consignante_contacto: '', notas: '', archivado: false, publicado: false, precio: 15000, moneda: 'USD', precio_consultar: false, descripcion: '',
  ml_estado: 'no', ml_link: '', mp_estado: 'no', mp_link: '', creado: '2026-01-02T12:00:00Z', actualizado: '2026-01-02T12:00:00Z', creado_por: ANA.id, responsable_id: null, proveedor_id: null, precio_proveedor: null, ...datos });
const persona = (n, nombre) => ({ id: id(n), nombre, telefono: '11 5555 0000', email: '', origen: 'salon', estado: 'nuevo', proximo_contacto: null, notas: '', b_tipo: '', b_marca: '', b_modelo: '',
  b_anio_desde: null, b_anio_hasta: null, b_km_max: null, b_precio_max: null, b_moneda: 'ARS', b_color: '', b_combustible: '', b_transmision: '', b_otros: '', tipo: 'compra', vendedor_id: ANA.id,
  vehiculo_id: null, v_tipo: 'auto', v_marca: '', v_modelo: '', v_version: '', v_anio: null, v_km: null, v_color: '', v_combustible: '', v_transmision: '', v_precio: null, v_moneda: 'ARS',
  descartado: null, creado: '2026-01-03T12:00:00Z', actualizado: '2026-01-03T12:00:00Z', creado_por: ANA.id });
const base = {
  miembros: [miembro(ANA, 'admin', true), miembro(BETO, 'vendedor', true), miembro(NUEVA, 'vendedor', false)],
  vehiculos: [auto(11), auto(12, { marca: 'Ford', modelo: 'Ka' })],
  interesados: [persona(21, 'Carla Prueba'), persona(22, 'Diego Prueba')],
  config: [{ clave: 'nombre', valor: 'Engel Automotores' }, { clave: 'whatsapp', valor: '351 555 0000' }],
};
const filasDe = t => (base[t] ||= []);
const sesiones = new Map(); // sesion -> usuario
const altas = new Set(); // emails que habilito un administrador (tabla privada "altas")
let corte = 0; // cuantos pedidos a la base fallan con 503
const pedidos = [];
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const usuarioDe = u => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: {}, identities: [], created_at: '2026-01-01T12:00:00Z' });
function abrirSesion(u) {
  const sid = crypto.randomUUID();
  sesiones.set(sid, u);
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, session_id: sid, role: 'authenticated', exp })}.firma`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: sid, user: usuarioDe(u) };
}
function quien(req) {
  const jwt = (req.headers().authorization || '').replace(/^Bearer /, '').split('.')[1];
  if (!jwt) return null;
  try { return sesiones.get(JSON.parse(Buffer.from(jwt, 'base64url')).session_id) || null; } catch { return null; }
}
// Los permisos, como en la base: solo un miembro activo con la sesion abierta ve o cambia algo (si no, vuelve vacio, sin error)
function responder(req) {
  const url = new URL(req.url());
  const metodo = req.method();
  const cuerpo = req.postDataJSON?.() ?? null;
  const json = (status, datos) => ({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: datos === undefined ? '' : JSON.stringify(datos) });
  if (metodo === 'OPTIONS') return json(204);
  const u = quien(req);
  if (url.pathname.startsWith('/auth/v1/')) {
    const que = url.pathname.slice(9);
    if (que === 'token') {
      const g = gente.find(x => x.email === cuerpo.email && x.clave === cuerpo.password);
      return g ? json(200, abrirSesion(g)) : json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    }
    if (que === 'user') return u ? json(200, usuarioDe(u)) : json(403, { code: 403, error_code: 'session_not_found', msg: 'Session from session_id claim in JWT does not exist' });
    if (que === 'signup') {
      // Como el disparador nuevo_usuario(): si un administrador no lo habilito, no se crea
      if (!altas.delete(cuerpo.email)) return json(500, { code: 500, error_code: 'unexpected_failure', msg: 'Database error saving new user' });
      const g = { id: crypto.randomUUID(), email: cuerpo.email, clave: cuerpo.password };
      gente.push(g);
      filasDe('miembros').push(miembro(g, 'vendedor', false));
      return json(200, { ...usuarioDe(g), identities: [{ id: g.id, provider: 'email' }] });
    }
    if (que === 'logout') { for (const [s, x] of sesiones) if (x === u) sesiones.delete(s); return json(204); }
  }
  if (corte > 0) { corte--; return { ...json(503, { message: 'Service Unavailable' }) }; }
  const activo = u && filasDe('miembros').find(m => m.user_id === u.id)?.activo;
  const m = url.pathname.match(/^\/rest\/v1\/(rpc\/)?(\w+)$/);
  if (m?.[1]) {
    if (m[2] === 'version_esquema') return json(200, ESQUEMA_REQUERIDO);
    if (m[2] === 'seguridad') return json(200, { usuarios: [], ingresos: [], logins: [], sesion_actual: null });
    if (['permitir_alta', 'admin_cambiar_clave'].includes(m[2])) {
      if (!activo || filasDe('miembros').find(x => x.user_id === u.id).rol !== 'admin') return json(400, { code: 'P0001', message: 'Solo un administrador puede hacer esto' });
      if (m[2] === 'permitir_alta') altas.add(cuerpo.p_email); else gente.find(x => x.id === cuerpo.p_usuario).clave = cuerpo.p_clave;
    }
    return json(200, null);
  }
  const t = m[2];
  const ve = f => activo || (t === 'miembros' && u && f.user_id === u.id);
  const cumple = f => [...url.searchParams].filter(([, v]) => v.startsWith('eq.')).every(([k, v]) => String(f[k]) === v.slice(3));
  if (metodo === 'GET') return json(200, filasDe(t).filter(ve).filter(cumple));
  pedidos.push({ metodo, t, cuerpo, de: u?.email });
  if (metodo === 'POST') {
    if (!activo) return json(403, { code: '42501', message: `new row violates row-level security policy for table "${t}"` });
    const claves = url.searchParams.get('on_conflict').split(',');
    for (const nueva of [cuerpo].flat()) {
      const ya = filasDe(t).find(f => claves.every(k => f[k] === nueva[k]));
      if (ya) Object.assign(ya, nueva); else filasDe(t).push({ ...nueva, creado_por: u.id });
    }
    return json(201);
  }
  const tocadas = filasDe(t).filter(ve).filter(cumple);
  if (metodo === 'PATCH') for (const f of tocadas) Object.assign(f, cuerpo, { actualizado: new Date().toISOString() });
  if (metodo === 'DELETE') base[t] = filasDe(t).filter(f => !tocadas.includes(f));
  return json(200, tocadas);
}

// ------------------------------ El navegador ------------------------------
const navegador = await chromium.launch();
const enchufes = new Set(); // conexiones de avisos en el momento
async function computadora() {
  const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await contexto.route(`${SITIO}/**`, async r => {
    const ruta = new URL(r.request().url()).pathname.replace(/^\//, '') || 'crm.html';
    try { await r.fulfill({ body: await readFile(join(RAIZ, ruta)), headers: { 'content-type': TIPOS[extname(ruta)] || 'application/octet-stream', 'content-security-policy': CSP } }); } catch { await r.fulfill({ status: 404, body: 'no' }); }
  });
  await contexto.route(`${SUPABASE_URL}/**`, r => (contexto.sinRed ? r.abort('internetdisconnected') : r.fulfill(responder(r.request()))));
  await contexto.routeWebSocket(/\/realtime\/v1\/websocket/, ws => {
    enchufes.add(ws);
    ws.onClose(() => enchufes.delete(ws));
    ws.onMessage(msg => {
      const x = JSON.parse(msg);
      const [topic, event, ref] = Array.isArray(x) ? [x[2], x[3], x[1]] : [x.topic, x.event, x.ref];
      if (!['phx_join', 'heartbeat', 'phx_leave'].includes(event)) return;
      const response = event === 'phx_join' ? { postgres_changes: [{ id: 1, event: '*', schema: 'public' }] } : {};
      ws.send(JSON.stringify({ topic, event: 'phx_reply', payload: { status: 'ok', response }, ref }));
    });
  });
  const errores = [];
  const abrir = async (hash = '') => {
    const p = await contexto.newPage();
    p.on('pageerror', e => errores.push(e.message));
    await p.goto(`${SITIO}/crm.html${hash}`);
    return p;
  };
  return { contexto, abrir, errores };
}
const avisarCambio = tabla => { for (const ws of enchufes) ws.send(JSON.stringify({ topic: 'realtime:cambios', event: 'postgres_changes', ref: null, payload: { ids: [1], data: { type: 'UPDATE', schema: 'public', table: tabla, commit_timestamp: new Date().toISOString(), columns: [], record: {}, old_record: {}, errors: null } } })); };
const entrar = async (p, u, clave = u.clave) => { await p.fill('#email', u.email); await p.fill('#clave', clave); await p.click('#form-login button[type=submit]'); };
const guardado = p => p.waitForFunction(() => document.querySelector('#estado-guardado')?.textContent.trim() === 'Guardado', null, { timeout: 15000 });
let hechas = 0;
const paso = async (nombre, fn) => { try { await fn(); hechas++; } catch (e) { console.error(`✗ ${nombre}\n  ${e.message}`); process.exitCode = 1; } };

const pc = await computadora();
const p = await pc.abrir();

await paso('sin usuario no se ve nada; con clave equivocada tampoco', async () => {
  await p.waitForSelector('#form-login:visible');
  assert.equal(await p.locator('#login-aviso').isVisible(), false);
  await entrar(p, ANA, 'otra-clave-mal');
  await p.waitForSelector('#login-error:visible');
  assert.match(await p.textContent('#login-error'), /Email o contraseña incorrectos/);
  assert.equal(await p.locator('#app').isVisible(), false);
});

await paso('un usuario sin activar no ve datos', async () => {
  const otra = await computadora();
  const q = await otra.abrir();
  await entrar(q, NUEVA);
  await q.waitForSelector('#salir-pend');
  assert.equal(await q.locator('#app').isVisible(), false);
  await otra.contexto.close();
});

await paso('entrar y guardar: se manda solo lo que cambio', async () => {
  await entrar(p, ANA);
  await p.waitForSelector('#app:visible');
  await p.evaluate(() => { location.hash = '#/interesados'; });
  await p.waitForSelector('text=Carla Prueba');
  await p.evaluate(x => { location.hash = `#/interesado/${x}`; }, id(21));
  await p.waitForSelector('#f-contacto [data-c=notas]');
  pedidos.length = 0;
  await p.fill('#f-contacto [data-c=notas]', 'Quiere financiar');
  await p.waitForTimeout(900);
  await guardado(p);
  assert.deepEqual(pedidos.filter(x => x.t === 'interesados').map(x => [x.metodo, x.cuerpo]), [['PATCH', { notas: 'Quiere financiar' }]]);
  assert.equal(base.interesados[0].notas, 'Quiere financiar');
});

await paso('lo que se carga de golpe viaja en pocos envios', async () => {
  pedidos.length = 0;
  await p.evaluate(async () => {
    const { guardar } = await import('./js/datos.js');
    for (let n = 100; n < 250; n++) guardar('proveedores', { id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, nombre: `Proveedor ${n}` });
  });
  await guardado(p);
  assert.deepEqual(pedidos.filter(x => x.t === 'proveedores').map(x => [x.metodo, [x.cuerpo].flat().length]), [['POST', 1], ['POST', 100], ['POST', 49]]);
  assert.equal(filasDe('proveedores').length, 150);
});

await paso('la base no responde un rato: se avisa, no se pierde y se guarda solo', async () => {
  corte = 3;
  await p.fill('#f-contacto [data-c=notas]', 'Quiere financiar en 12');
  await p.waitForSelector('#estado-guardado.sin-conexion', { timeout: 8000 });
  assert.match(await p.textContent('#estado-guardado'), /La base no responde · 1 cambio por guardar/);
  corte = 0;
  await guardado(p);
  assert.equal(base.interesados[0].notas, 'Quiere financiar en 12');
});

await paso('un cambio de otra persona aparece en el momento, y tambien lo que paso mientras no habia conexion', async () => {
  await p.evaluate(() => { location.hash = '#/interesados'; });
  await p.waitForSelector('text=Diego Prueba');
  base.interesados.push(persona(23, 'Elena Prueba'));
  avisarCambio('interesados');
  await p.waitForSelector('text=Elena Prueba', { timeout: 5000 });
  await p.waitForTimeout(5200); // recien cargado no se vuelve a traer todo
  for (const ws of [...enchufes]) { enchufes.delete(ws); await ws.close(); }
  base.interesados.push(persona(24, 'Fabio Prueba')); // sin conexion: nadie avisa
  await p.waitForSelector('text=Fabio Prueba', { timeout: 15000 });
});

await paso('si un administrador cierra la sesion, los datos dejan de verse y lo escrito se guarda al volver a entrar', async () => {
  await p.evaluate(x => { location.hash = `#/interesado/${x}`; }, id(22));
  await p.waitForSelector('#f-contacto [data-c=notas]');
  for (const [s, u] of sesiones) if (u === ANA) sesiones.delete(s);
  await p.fill('#f-contacto [data-c=notas]', 'Viene el sabado');
  await p.waitForSelector('#login-aviso:visible', { timeout: 10000 });
  assert.match(await p.textContent('#login-aviso'), /Tu sesión se cerró.*Quedó 1 cambio sin guardar/);
  assert.equal(await p.getByText('Diego Prueba').count(), 0);
  assert.notEqual(base.interesados[1].notas, 'Viene el sabado');
  await entrar(p, ANA);
  await p.waitForSelector('#app:visible');
  await guardado(p);
  assert.equal(base.interesados[1].notas, 'Viene el sabado');
});

await paso('salir en una pestaña cierra las otras', async () => {
  const otra = await pc.abrir('#/interesados');
  await otra.waitForSelector('text=Carla Prueba');
  await p.evaluate(() => { location.hash = '#/cuenta'; });
  await p.click('#salir');
  await p.waitForSelector('#form-login:visible');
  await otra.waitForSelector('#form-login:visible', { timeout: 8000 });
  assert.equal(await p.locator('#login-aviso').isVisible(), false, 'si salio a proposito no se le avisa nada');
  await otra.close();
});

await paso('cerrar sesion sin internet tambien la cierra', async () => {
  await entrar(p, BETO);
  await p.waitForSelector('#app:visible');
  await guardado(p);
  await p.evaluate(() => { location.hash = '#/cuenta'; });
  await p.waitForSelector('#salir');
  pc.contexto.sinRed = true;
  await p.click('#salir');
  await p.waitForSelector('#form-login:visible');
  const restos = await p.evaluate(() => Object.keys(localStorage).filter(k => /engel-crm-|cola|borrador/.test(k)));
  assert.deepEqual(restos, []);
  pc.contexto.sinRed = false;
});

await paso('sin internet al abrir no se cierra la sesion: se puede reintentar', async () => {
  await entrar(p, ANA);
  await p.waitForSelector('#app:visible');
  pc.contexto.sinRed = true;
  await p.reload();
  await p.waitForSelector('text=Reintentar', { timeout: 15000 });
  pc.contexto.sinRed = false;
  await p.click('[data-recargar]');
  await p.waitForSelector('#app:visible');
});

await paso('un usuario nuevo se crea desde el CRM y entra con la contraseña que puso el administrador', async () => {
  await p.evaluate(() => { location.hash = '#/usuarios'; });
  await p.click('#nuevo');
  await p.fill('dialog [name=nombre]', 'Gino Nuevo');
  await p.fill('dialog [name=email]', 'Gino@Ejemplo.com');
  await p.fill('dialog [name=clave]', 'corta');
  await p.click('dialog button[value=ok]');
  await p.waitForSelector('dialog [data-mal]:has-text("al menos 10 caracteres")');
  await p.fill('dialog [name=clave]', 'clave-de-gino-1');
  await p.click('dialog button[value=ok]');
  await p.waitForSelector('.aviso:has-text("creado y activado")');
  await guardado(p);
  const gino = gente.find(x => x.email === 'gino@ejemplo.com');
  assert.deepEqual([filasDe('miembros').find(m => m.user_id === gino.id)].map(m => [m.nombre, m.rol, m.activo]), [['Gino Nuevo', 'vendedor', true]]);
  assert.equal(altas.size, 0, 'el permiso para registrarse se usa una sola vez');
  const otra = await computadora();
  const q = await otra.abrir();
  await entrar(q, gino);
  await q.waitForSelector('#app:visible');
  // Un vendedor no ve lo de administradores
  assert.equal(await q.locator('#menu a[data-ruta=usuarios]').isVisible(), false);
  await q.evaluate(() => { location.hash = '#/usuarios'; });
  await q.waitForTimeout(300);
  assert.equal(await q.locator('#nuevo').count(), 0);
  await otra.contexto.close();
});

await paso('registrarse por afuera del CRM no crea nada', async () => {
  const antes = gente.length;
  const r = await p.evaluate(async url => { const x = await fetch(`${url}/auth/v1/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'intruso@ejemplo.com', password: 'clave-de-intruso' }) }); return x.status; }, SUPABASE_URL);
  assert.deepEqual([r, gente.length], [500, antes]);
});

await paso('al activar a alguien se le pone una contraseña nueva: la que tenia deja de servir', async () => {
  await p.evaluate(() => { location.hash = '#/usuarios'; });
  const casilla = `tr[data-id="${NUEVA.id}"] [data-campo=activo]`;
  await p.click(casilla);
  await p.waitForSelector('dialog[open]:has-text("Activar a nueva")');
  await p.click('dialog button[value=cancelar]');
  await p.waitForFunction(s => !document.querySelector(s).checked, casilla);
  assert.equal(filasDe('miembros').find(m => m.user_id === NUEVA.id).activo, false, 'si se arrepiente no la activa');
  await p.click(casilla);
  const clave = await p.inputValue('dialog [name=clave]');
  await p.click('dialog button[value=ok]');
  await p.waitForSelector('.aviso:has-text("ya puede entrar")');
  await guardado(p);
  assert.equal(filasDe('miembros').find(m => m.user_id === NUEVA.id).activo, true);
  const otra = await computadora();
  const q = await otra.abrir();
  await entrar(q, NUEVA, 'clave-de-nueva-1');
  await q.waitForSelector('#login-error:visible');
  await entrar(q, NUEVA, clave);
  await q.waitForSelector('#app:visible');
  await otra.contexto.close();
});

await paso('un link del mail ya vencido lo dice, en vez de mostrar el ingreso sin explicar nada', async () => {
  const otra = await computadora();
  const q = await otra.abrir('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  await q.waitForSelector('#login-aviso:has-text("El link del mail venció o ya se había usado")');
  assert.equal(new URL(q.url()).hash, '', 'la direccion queda limpia');
  await entrar(q, BETO);
  await q.waitForSelector('#app:visible');
  assert.deepEqual(otra.errores, []);
  await otra.contexto.close();
});

assert.deepEqual(pc.errores, []);
await navegador.close();
if (!process.exitCode) console.log(`MOTOR REAL OK (${hechas} pasos)`);
