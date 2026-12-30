// Prueba el guardado (web/js/datos.js) con una base de mentira que falla a proposito: cortes, sesion cerrada,
// registros que borro otra persona, dos pestañas y dos usuarios en la misma computadora.
// Lo que tiene que cumplirse siempre: lo que se escribio no se pierde, sale en orden y la pantalla no queda vieja.
import assert from 'node:assert/strict';

const almacen = new Map();
globalThis.localStorage = { getItem: k => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, String(v)), removeItem: k => almacen.delete(k) };
globalThis.window = { addEventListener() {} };
const avisos = [];
const nodo = () => ({ setAttribute() {}, remove() {}, appendChild() {}, append() {}, addEventListener() {}, classList: { add() {} }, dataset: {}, set textContent(t) { avisos.push(t); } });
globalThis.document = { getElementById: () => nodo(), createElement: nodo, body: nodo(), querySelector: () => null };
// Pestañas abiertas: cada una tiene su traba, como en el navegador
const trabas = new Set();
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true, locks: {
  request: nombre => { trabas.add(nombre); return new Promise(() => {}); },
  query: async () => ({ held: [...trabas].map(name => ({ name })) }),
} } });

const pausa = ms => new Promise(ok => setTimeout(ok, ms));
const falla = (msg, datos) => Object.assign(new Error(msg), { codigo: '' }, datos);
const RED = () => falla('Service Unavailable', { status: 503, red: true });
const sinFilas = () => falla('Ese registro ya no existe', { sinFilas: true });
let n = 0;

// Una base compartida y las pestañas que hagan falta, cada una con su copia de datos.js
const base = {};
async function pestania(userId, { entrar = true } = {}) {
  const D = await import(`../web/js/datos.js?pestania=${++n}`);
  for (const t of D.TABLAS) base[t] ||= [];
  const p = { D, enviado: [], fallar: null, antes: null, sesion: { userId }, cerradas: 0 };
  p.motor = {
    modo: 'falso',
    async sesion() { if (p.sinRed) throw RED(); return p.sesion; },
    async listar(t) {
      const copia = structuredClone(p.sesion?.userId === userId ? base[t] : []);
      if (p.demorar?.[t]) await p.demorar[t]();
      return copia;
    },
    async guardar(t, fila, claves, crear) {
      await p.antes?.(t, fila);
      const e = p.fallar?.(t, fila, crear);
      if (e) throw e;
      const i = base[t].findIndex(f => claves.every(k => f[k] === fila[k]));
      if (!p.sesion || (i < 0 && !crear)) throw sinFilas();
      p.enviado.push(`${crear ? 'crear' : 'cambiar'} ${t} ${Object.keys(fila)}`);
      if (i >= 0) Object.assign(base[t][i], fila); else base[t].push(structuredClone(fila));
    },
    // Todo o nada, como en la base
    async guardarVarias(t, filas, claves) {
      await p.antes?.(t, filas);
      for (const f of filas) { const e = p.fallar?.(t, f, true); if (e) throw e; }
      if (!p.sesion) throw sinFilas();
      p.enviado.push(`crear ${filas.length} ${t}`);
      for (const f of filas) {
        const i = base[t].findIndex(x => claves.every(k => x[k] === f[k]));
        if (i >= 0) Object.assign(base[t][i], f); else base[t].push(structuredClone(f));
      }
    },
    async borrar(t, filtro) {
      await p.antes?.(t, filtro);
      const e = p.fallar?.(t, filtro);
      if (e) throw e;
      const quedan = base[t].filter(f => !Object.entries(filtro).every(([k, v]) => f[k] === v));
      if (!p.sesion || quedan.length === base[t].length) throw sinFilas();
      p.enviado.push(`borrar ${t}`);
      base[t] = quedan;
    },
  };
  D.iniciarDatos(p.motor, { pausa: 4 });
  p.traba = [...trabas].at(-1);
  p.entrar = async () => { await D.abrirCola(userId, () => { p.cerradas++; }); await D.cargarTodo(); D.procesar(); };
  // Se cierra la pestaña (o el navegador): no manda ni escribe nada mas
  p.cerrar = async () => { p.antes = () => new Promise(() => {}); await pausa(10); trabas.delete(p.traba); };
  p.listo = async () => { for (let i = 0; i < 200 && D.hayPendientes(); i++) await pausa(5); await pausa(20); return !D.hayPendientes(); };
  if (entrar) await p.entrar();
  return p;
}
const limpiar = () => { for (const t of Object.keys(base)) base[t].length = 0; almacen.clear(); trabas.clear(); avisos.length = 0; };
const enBase = (t, id) => base[t].find(f => f.id === id);
let hechas = 0;
async function probar(nombre, fn) {
  limpiar();
  try { await fn(); hechas++; } catch (e) { console.error(`✗ ${nombre}\n  ${e.message}`); process.exitCode = 1; }
}

await probar('la base responde 503 un rato: el cambio espera y se guarda', async () => {
  const p = await pestania('ana');
  let veces = 0;
  p.fallar = () => (veces++ < 8 ? RED() : null);
  p.D.guardar('interesados', { id: 'i1', nombre: 'Juan' });
  await pausa(30);
  assert.equal(p.D.estado().pendientes, 1);
  assert.ok(p.D.estado().error, 'el estado tiene que decir que no hay conexion');
  assert.ok(await p.listo());
  assert.equal(enBase('interesados', 'i1')?.nombre, 'Juan');
  assert.equal(p.D.estado().error, '');
  assert.deepEqual(avisos, []);
});

await probar('una falla que no se arregla se avisa y no traba lo demas', async () => {
  const p = await pestania('ana');
  p.fallar = t => (t === 'vehiculos' ? falla('algo interno', { status: 500, servidor: true }) : null);
  p.D.guardar('vehiculos', { id: 'v1', marca: 'Fiat' });
  p.D.guardar('interesados', { id: 'i1', nombre: 'Juan' });
  assert.ok(await p.listo());
  assert.equal(enBase('interesados', 'i1')?.nombre, 'Juan');
  assert.equal(p.D.porId('vehiculos', 'v1'), undefined, 'lo que no se guardo no queda en pantalla');
  assert.equal(avisos.filter(a => /No se pudo guardar/.test(a)).length, 1);
});

await probar('los cambios salen en el orden en que se hicieron', async () => {
  base.interesados = [{ id: 'i1', nombre: 'Ana' }];
  const p = await pestania('ana');
  let seguir;
  const espera = new Promise(ok => { seguir = ok; });
  p.antes = () => espera;
  p.D.guardar('config', { clave: 'x', valor: '1' });
  p.D.guardar('interesados', { id: 'i1', notas: 'hola' });
  p.D.guardar('vehiculos', { id: 'v1', marca: 'Fiat' });
  p.D.guardar('vehiculos', { id: 'v1', color: 'Rojo' }); // seguido y del mismo auto: va junto
  p.D.guardar('interesados', { id: 'i1', vehiculo_id: 'v1' }); // el auto tiene que estar antes
  seguir();
  assert.ok(await p.listo());
  assert.deepEqual(p.enviado, ['crear config clave,valor', 'cambiar interesados id,notas', 'crear vehiculos id,marca,color', 'cambiar interesados id,vehiculo_id']);
});

await probar('lo que borro otra persona no vuelve a aparecer a medias', async () => {
  base.interesados = [{ id: 'i1', nombre: 'Ana' }, { id: 'i2', nombre: 'Luis' }];
  const p = await pestania('ana');
  base.interesados = [{ id: 'i2', nombre: 'Luis' }]; // otra persona borro a Ana y todavia no llego el aviso
  p.D.guardar('interesados', { id: 'i1', notas: 'le mande fotos' });
  assert.ok(await p.listo());
  assert.equal(enBase('interesados', 'i1'), undefined);
  assert.equal(p.D.porId('interesados', 'i1'), undefined);
  assert.equal(avisos.length, 1);
  p.D.guardar('interesados', { id: 'i1', notas: 'otra nota' }); // ya se sabe que no esta
  assert.ok(await p.listo());
  assert.equal(p.D.porId('interesados', 'i1'), undefined);
  assert.equal(avisos.length, 2);
});

await probar('escribir y borrar enseguida no lo vuelve a crear', async () => {
  base.vehiculos = [{ id: 'v1', marca: 'Fiat' }];
  const p = await pestania('ana');
  const borro = p.D.borrar('vehiculos', { id: 'v1' });
  p.D.guardar('vehiculos', { id: 'v1', color: 'Rojo' }); // el campo que se estaba escribiendo
  assert.equal(await borro, true);
  assert.ok(await p.listo());
  assert.deepEqual(base.vehiculos, []);
  assert.deepEqual(p.D.filas('vehiculos'), []);
  assert.deepEqual(avisos, []);
});

await probar('borrar avisa si se pudo (los archivos se sacan recien despues)', async () => {
  base.vehiculos = [{ id: 'v1', marca: 'Fiat' }];
  const p = await pestania('ana');
  p.fallar = () => falla('update or delete on table "vehiculos" violates foreign key constraint', { codigo: '23503', status: 409 });
  assert.equal(await p.D.borrar('vehiculos', { id: 'v1' }), false);
  await p.listo();
  assert.ok(p.D.porId('vehiculos', 'v1'), 'vuelve a la pantalla');
  p.fallar = null;
  base.vehiculos = []; // ya lo habia borrado otro: es lo mismo que haberlo borrado
  assert.equal(await p.D.borrar('vehiculos', { id: 'v1' }), true);
});

await probar('sesion cerrada por un administrador: se avisa, no se vacia la pantalla y el cambio espera', async () => {
  base.interesados = [{ id: 'i1', nombre: 'Ana' }];
  const p = await pestania('ana');
  p.sesion = null; // la base deja de mostrar datos y no guarda nada, sin dar error
  await p.D.recargar('interesados');
  assert.equal(p.cerradas, 1);
  assert.equal(p.D.filas('interesados').length, 1);
  p.D.guardar('interesados', { id: 'i1', notas: 'hable y compra' });
  await pausa(30);
  assert.equal(p.D.estado().pendientes, 1, 'el cambio no se pierde');
  await p.cerrar();
  const despues = await pestania('ana'); // vuelve a entrar
  assert.ok(await despues.listo());
  assert.equal(enBase('interesados', 'i1').notas, 'hable y compra');
});

await probar('sin internet no se cierra la sesion', async () => {
  const p = await pestania('ana');
  p.sinRed = true;
  p.fallar = () => falla('JWT expired', { status: 401, sesion: true });
  p.D.guardar('interesados', { id: 'i1', nombre: 'Juan' });
  await pausa(60);
  assert.equal(p.cerradas, 0);
  assert.equal(p.D.estado().pendientes, 1);
  p.sinRed = false; p.fallar = null;
  assert.ok(await p.listo());
  assert.ok(enBase('interesados', 'i1'));
});

await probar('lo que un usuario dejo sin mandar no sale con otro usuario', async () => {
  const ana = await pestania('ana');
  ana.fallar = () => RED();
  ana.D.guardar('interesados', { id: 'i1', nombre: 'De Ana' });
  await pausa(20);
  await ana.cerrar();
  const beto = await pestania('beto');
  await pausa(30);
  assert.deepEqual(beto.enviado, []);
  assert.equal(beto.D.filas('interesados').length, 0);
  await beto.cerrar();
  const otra = await pestania('ana');
  assert.ok(await otra.listo());
  assert.equal(enBase('interesados', 'i1').nombre, 'De Ana');
});

await probar('la cola que dejo la version anterior del sistema se manda', async () => {
  localStorage.setItem('engel-cola-falso', JSON.stringify([{ t: 'interesados', k: 'i1', tipo: 'guardar', crear: true, enviando: true, fila: { id: 'i1', nombre: 'Viejo' } }]));
  const p = await pestania('ana');
  assert.ok(await p.listo());
  assert.equal(enBase('interesados', 'i1').nombre, 'Viejo');
  assert.equal(localStorage.getItem('engel-cola-falso'), null);
});

await probar('dos pestañas sin conexion: ninguna pisa ni repite los cambios de la otra', async () => {
  const uno = await pestania('ana');
  const dos = await pestania('ana');
  uno.fallar = dos.fallar = () => RED();
  uno.D.guardar('interesados', { id: 'i1', nombre: 'Uno' });
  await pausa(15);
  dos.D.guardar('interesados', { id: 'i2', nombre: 'Dos' });
  await pausa(15);
  await uno.cerrar(); // se cierra la primera sin haber podido mandar nada
  dos.fallar = null;
  assert.equal(await dos.D.retomarCola(), true); // la que sigue abierta manda tambien lo de la otra
  dos.D.procesar();
  assert.ok(await dos.listo());
  assert.deepEqual(base.interesados.map(i => i.nombre).sort(), ['Dos', 'Uno']);
  assert.equal(await dos.D.retomarCola(), false);
  assert.equal(almacen.get('engel-cola-falso-ana'), undefined);
});

const varios = (cuantos, t = 'vehiculos') => Array.from({ length: cuantos }, (_, i) => ({ id: `${t}-${i}`, marca: `Marca ${i}` }));

await probar('lo que se carga de golpe viaja junto y en orden', async () => {
  const p = await pestania('ana');
  for (const v of varios(250)) p.D.guardar('vehiculos', v);
  p.D.guardar('interesados', { id: 'i1', nombre: 'Juan' }); // otra tabla
  p.D.guardar('interesados', { id: 'i2', nombre: 'Luis', notas: 'x' }); // otros datos: aparte
  p.D.guardar('vehiculos', { id: 'vehiculos-3', color: 'Rojo' }); // un cambio no es una fila nueva
  assert.equal(p.D.estado().pendientes, 253);
  assert.ok(await p.listo());
  assert.equal(base.vehiculos.length, 250);
  assert.equal(enBase('vehiculos', 'vehiculos-3').color, 'Rojo');
  // El primero sale solo (se manda apenas se carga); los demas ya esperan y van juntos
  assert.deepEqual(p.enviado, ['crear vehiculos id,marca', 'crear 100 vehiculos', 'crear 100 vehiculos', 'crear 49 vehiculos',
    'crear interesados id,nombre', 'crear interesados id,nombre,notas', 'cambiar vehiculos id,color']);
  assert.deepEqual(avisos, []);
});

await probar('si una de las que van juntas no entra, se avisa esa y las demas se guardan', async () => {
  const p = await pestania('ana');
  p.fallar = (t, f) => (f.id === 'vehiculos-7' ? falla('duplicate key value violates unique constraint "vehiculos_dominio_unico"', { codigo: '23505', status: 409 }) : null);
  for (const v of varios(30)) p.D.guardar('vehiculos', v);
  assert.ok(await p.listo());
  assert.equal(base.vehiculos.length, 29);
  assert.equal(p.D.filas('vehiculos').length, 29);
  assert.equal(avisos.filter(a => /No se pudo guardar/.test(a)).length, 1);
});

await probar('un corte en medio de una carga grande no pierde ni repite nada', async () => {
  const p = await pestania('ana');
  let veces = 0;
  p.fallar = () => (++veces > 120 && veces < 130 ? RED() : null);
  for (const v of varios(300)) p.D.guardar('vehiculos', v);
  p.D.guardar('interesados', { id: 'i1', nombre: 'Juan' });
  assert.ok(await p.listo());
  assert.deepEqual(base.vehiculos.map(v => v.id), varios(300).map(v => v.id));
  assert.ok(enBase('interesados', 'i1'));
  assert.deepEqual(avisos, []);
});

await probar('si se cierra la sesion con una carga grande a medias, el resto espera', async () => {
  const p = await pestania('ana');
  p.antes = () => { if (p.enviado.length === 2) p.sesion = null; };
  for (const v of varios(300)) p.D.guardar('vehiculos', v);
  await pausa(60);
  assert.equal(p.cerradas, 1);
  assert.equal(base.vehiculos.length, 101);
  assert.equal(p.D.estado().pendientes, 199);
  await p.cerrar();
  const despues = await pestania('ana');
  assert.ok(await despues.listo());
  assert.equal(base.vehiculos.length, 300);
  assert.deepEqual(avisos, []);
});

await probar('una respuesta vieja que llega tarde no pisa lo nuevo', async () => {
  base.vehiculos = [{ id: 'v1', color: 'Rojo' }];
  const p = await pestania('ana');
  let soltar;
  p.demorar = { vehiculos: () => new Promise(ok => { soltar = ok; }) };
  const vieja = p.D.recargar('vehiculos'); // sale antes del cambio
  await pausa(5);
  p.demorar = null;
  p.D.guardar('vehiculos', { id: 'v1', color: 'Azul' });
  p.D.guardar('vehiculos', { id: 'v2', color: 'Gris' });
  await pausa(5);
  soltar();
  await vieja;
  assert.equal(p.D.porId('vehiculos', 'v1').color, 'Azul');
  assert.ok(p.D.porId('vehiculos', 'v2'), 'el auto recien cargado sigue en pantalla');
  p.D.guardar('vehiculos', { id: 'v2', publicado: true });
  assert.ok(await p.listo());
  assert.equal(enBase('vehiculos', 'v2').publicado, true);
  assert.deepEqual(avisos, []);
});

await probar('un cambio de otra persona llega aunque la primera lectura falle', async () => {
  base.vehiculos = [{ id: 'v1', color: 'Rojo' }];
  const p = await pestania('ana');
  base.vehiculos[0].color = 'Verde';
  let veces = 0;
  p.demorar = { vehiculos: async () => { if (veces++ < 2) throw RED(); } };
  p.D.cambioRemoto('vehiculos');
  for (let i = 0; i < 100 && p.D.porId('vehiculos', 'v1').color !== 'Verde'; i++) await pausa(10);
  assert.equal(p.D.porId('vehiculos', 'v1').color, 'Verde');
});

await probar('al reconectar se trae todo, pero solo se vuelve a dibujar lo que cambio', async () => {
  base.vehiculos = [{ id: 'v1', color: 'Rojo' }];
  base.interesados = [{ id: 'i1', nombre: 'Ana' }];
  const p = await pestania('ana');
  const dibujadas = [];
  p.D.alCambiar(t => dibujadas.push(t));
  base.interesados.push({ id: 'i2', nombre: 'Luis' });
  await p.D.recargarTodo(60000); // recien se trajo: no hace falta
  assert.equal(p.D.filas('interesados').length, 1);
  await p.D.recargarTodo();
  assert.equal(p.D.filas('interesados').length, 2);
  assert.deepEqual(dibujadas, ['interesados']);
});

if (!process.exitCode) console.log(`GUARDADO OK (${hechas} casos)`);
process.exit(process.exitCode || 0);
