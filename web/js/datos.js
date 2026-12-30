// Almacen en memoria + guardado automatico con cola de reintentos.
// Todo cambio se ve al instante en pantalla y se manda a la base en orden.
// Si se corta internet, la cola queda guardada en el navegador y se reintenta sola.
import { explicarError } from './db.js';
import { aviso, uuid } from './util.js';

export const TABLAS = ['miembros', 'vehiculos', 'interesados', 'ventas', 'permutas', 'documentos',
  'archivos', 'fotos', 'infracciones', 'municipios', 'config', 'oportunidades', 'proveedores', 'contactos'];
const CLAVES = { documentos: ['vehiculo_id', 'item'], config: ['clave'], miembros: ['user_id'], oportunidades: ['clave'] };
export const clavesDe = t => CLAVES[t] || ['id'];
const claveFila = (t, f) => clavesDe(t).map(k => f[k]).join('|');

let motor;
let usuario;
let colaKey;
let cola = [];
const tablas = Object.fromEntries(TABLAS.map(t => [t, []]));
const oyentes = new Set();
const estadoOyentes = new Set();
const pendientesRecarga = new Set();
const borradas = new Map(); // filas que ya no existen: 'propia' (la borro esta pestaña) o 'ajena'
let procesando = false;
let espera = 0;
let pausa = 1000; // primera demora entre reintentos
let ultimoError = '';
let reintento;
let sesionCerrada = () => {};

// Cada pestaña tiene un numero mientras esta abierta: los cambios sin mandar de una pestaña abierta los manda ella
const PESTANIA = uuid();
const nombrePestania = id => `engel-pestania-${id}`;

export function iniciarDatos(m, opciones = {}) {
  motor = m;
  pausa = opciones.pausa || pausa;
  try { navigator.locks.request(nombrePestania(PESTANIA), () => new Promise(() => {})); } catch { /* navegador viejo */ }
  window.addEventListener('online', () => procesar());
}

// Se llama al entrar. La cola es de cada usuario: lo que dejo uno sin mandar no sale con el nombre de otro.
// alCerrarse: que hacer si la sesion ya no sirve (la cerro un administrador, vencio, o entro otro usuario)
export async function abrirCola(userId, alCerrarse) {
  usuario = userId;
  sesionCerrada = alCerrarse || sesionCerrada;
  colaKey = `engel-cola-${motor.modo}-${userId}`;
  cola = [];
  const anterior = `engel-cola-${motor.modo}`; // antes habia una sola para todos
  const viejas = leerCola(anterior);
  if (viejas.length) escribirCola([...leerCola(colaKey), ...viejas]);
  localStorage.removeItem(anterior);
  await retomarCola();
}

function leerCola(k) {
  try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; }
}
function escribirCola(ops) {
  try {
    if (ops.length) localStorage.setItem(colaKey, JSON.stringify(ops));
    else localStorage.removeItem(colaKey);
  } catch { /* sin espacio */ }
}
// Lo que tienen sin mandar las otras pestañas no se toca
const persistir = () => escribirCola([...leerCola(colaKey).filter(op => op.pestania !== PESTANIA), ...cola]);
// Una sola escritura por tanda (importar 300 autos son 300 cambios seguidos)
let porPersistir = false;
function persistirPronto() {
  if (porPersistir) return;
  porPersistir = true;
  queueMicrotask(() => { porPersistir = false; persistir(); });
}

// Toma los cambios sin mandar que quedaron de una pestaña que ya se cerro. Devuelve si habia alguno
export async function retomarCola() {
  let abiertas = [];
  try { abiertas = (await navigator.locks.query()).held.map(l => l.name); } catch { /* navegador viejo */ }
  const todas = leerCola(colaKey);
  const ajena = op => op.pestania !== PESTANIA && abiertas.includes(nombrePestania(op.pestania));
  const sueltas = todas.filter(op => op.pestania !== PESTANIA && !ajena(op));
  if (!sueltas.length) return false;
  for (const op of sueltas) { op.pestania = PESTANIA; delete op.enviando; delete op.intentos; }
  cola.push(...sueltas);
  escribirCola([...todas.filter(ajena), ...cola]);
  return true;
}
// Los cambios de esta pestaña ya no importan (se borro todo en modo prueba)
export function vaciarCola() { cola = []; persistir(); }

export const filas = t => tablas[t];
export const porId = (t, id) => tablas[t].find(f => f.id === id);
export const buscar = (t, fn) => tablas[t].find(fn);
export const config = clave => tablas.config.find(c => c.clave === clave)?.valor ?? '';

export function alCambiar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); }
export function alEstado(fn) { estadoOyentes.add(fn); fn(estado()); return () => estadoOyentes.delete(fn); }
// Sube con cada cambio de datos: sirve para no recalcular lo que no cambio
let version = 0;
export const versionDatos = () => version;
function emitir(t, origen) { version++; for (const fn of oyentes) fn(t, origen); }
function emitirEstado(extra) { const e = { ...estado(), ...extra }; for (const fn of estadoOyentes) fn(e); }
export function estado() { return { pendientes: cola.length, sinConexion: espera > 0, error: espera ? ultimoError : '' }; }
export const hayPendientes = () => cola.length > 0;

let cargado = 0; // cuando se trajo todo por ultima vez
export async function cargarTodo() {
  await Promise.all(TABLAS.map(t => recargar(t, true)));
  cargado = Date.now();
}
// Trae todo de nuevo, salvo que se haya traido hace menos de "ms" (al reconectar o al cambiar el dia)
export async function recargarTodo(ms = 0) {
  if (!cargado || Date.now() - cargado < ms) return;
  cargado = Date.now();
  await Promise.all(TABLAS.map(t => traer(t)));
}

// ¿Sigue abierta la sesion de este usuario? Si no, se avisa. Sin internet da error: no se sabe.
export async function sesionViva() {
  const s = await motor.sesion();
  if (s?.userId === usuario) return true;
  sesionCerrada();
  return false;
}

const pedidos = {}; // ultimo pedido de cada tabla
const cambiosPropios = {}; // cuantas veces se guardo o borro algo de cada tabla
export function recargar(t, forzar = false) {
  if (!forzar && cola.some(op => op.t === t)) { pendientesRecarga.add(t); return Promise.resolve(); }
  const pedido = { propios: cambiosPropios[t] };
  pedidos[t] = pedido;
  pedido.fin = traerTabla(t, pedido);
  return pedido.fin;
}
async function traerTabla(t, pedido) {
  const nuevas = await motor.listar(t, { claves: clavesDe(t) });
  // Una tabla que vuelve vacia puede ser que la sesion se cerro (la base no muestra nada): no se borra la pantalla
  if (!nuevas.length && tablas[t].length && pedidos[t] === pedido && !(await sesionViva())) return undefined;
  if (pedidos[t] !== pedido) return pedidos[t].fin; // se pidio otra vez mientras tanto: vale la ultima
  // Se guardo algo mientras se traia: lo que llego puede ser de antes. Se trae de nuevo al terminar de guardar
  if (pedido.propios !== cambiosPropios[t]) return undefined;
  // Superpone lo que todavia esta en la cola (no se pierde lo recien escrito)
  for (const op of cola) {
    if (op.t !== t) continue;
    const i = nuevas.findIndex(f => claveFila(t, f) === op.k);
    if (op.tipo === 'borrar') { if (i >= 0) nuevas.splice(i, 1); } else if (i >= 0) Object.assign(nuevas[i], op.fila);
    else if (op.crear) nuevas.push({ ...op.fila });
  }
  if (!CLAVES[t]) {
    const estan = new Set(nuevas.map(f => f.id));
    for (const f of tablas[t]) if (!estan.has(f.id) && !borradas.has(f.id)) borradas.set(f.id, 'ajena');
  }
  // Si no cambio nada no se vuelve a dibujar
  if (JSON.stringify(nuevas) === JSON.stringify(tablas[t])) return undefined;
  tablas[t].splice(0, tablas[t].length, ...nuevas);
  emitir(t, 'base');
  return undefined;
}
// Trae una tabla y, si no se pudo (un corte), vuelve a probar en un rato
const porTraer = {};
async function traer(t) {
  clearTimeout(porTraer[t]);
  try { await recargar(t); } catch { porTraer[t] = setTimeout(() => traer(t), 15 * pausa); }
}

// Guarda (crea o modifica) una fila. "cambios" tiene que incluir la clave (id).
export function guardar(t, cambios) {
  const k = claveFila(t, cambios);
  const actual = tablas[t].find(f => claveFila(t, f) === k);
  // Un dato que se estaba escribiendo en algo que ya se borro no lo vuelve a crear a medias
  if (!actual && borradas.has(k)) {
    if (borradas.get(k) === 'ajena') aviso('Eso ya no existe: lo borró otra persona. El cambio no se guardó.', 'error', 7000);
    return;
  }
  if (actual) Object.assign(actual, cambios);
  else tablas[t].push({ ...cambios });
  // Se junta solo con el ultimo de la cola: si se juntara con uno anterior se cambiaria el orden
  // (ej. enlazar un cliente con un auto que en la base todavia no existe)
  cambiosPropios[t] = (cambiosPropios[t] || 0) + 1;
  const previa = cola.at(-1);
  if (previa && previa.t === t && previa.k === k && previa.tipo === 'guardar' && !previa.enviando) Object.assign(previa.fila, cambios);
  // crear = fila nueva (upsert completo); si no, se actualizan solo los campos cambiados
  else cola.push({ pestania: PESTANIA, t, k, tipo: 'guardar', crear: !actual, fila: { ...cambios } });
  persistirPronto();
  emitir(t, 'local');
  procesar();
}

// Borra una fila. Devuelve si se pudo borrar en la base (para sacar despues sus archivos)
export function borrar(t, fila) {
  const k = claveFila(t, fila);
  const i = tablas[t].findIndex(f => claveFila(t, f) === k);
  if (i >= 0) tablas[t].splice(i, 1);
  if (!CLAVES[t]) borradas.set(k, 'propia');
  cambiosPropios[t] = (cambiosPropios[t] || 0) + 1;
  // Los cambios pendientes de esa fila ya no importan (la que la crea si: otras pueden depender de ella)
  cola = cola.filter(op => op.enviando || op.crear || op.tipo === 'borrar' || op.t !== t || op.k !== k);
  const filtro = Object.fromEntries(clavesDe(t).map(c => [c, fila[c]]));
  return new Promise(ok => {
    cola.push({ pestania: PESTANIA, t, k, tipo: 'borrar', filtro, fin: ok });
    persistirPronto();
    emitir(t, 'local');
    procesar();
  });
}

const INTENTOS = 5; // una falla de la base que no se arregla no puede trabar todo lo demas
// ¿Hay que esperar y volver a mandar? (si no, el cambio se descarta y se avisa)
async function esperarPor(e, op) {
  if (e.red) return true;
  // Sin permiso, sin sesion o sin filas: puede ser que la sesion se haya cerrado. El cambio queda para cuando vuelva a entrar
  if (e.sesion || e.sinFilas || e.codigo === '42501') {
    let viva;
    try { viva = await sesionViva(); } catch { return true; }
    if (!viva) return 'cerrada';
    if (!e.sesion) return false;
  }
  if (!e.servidor && !e.sesion) return false;
  op.intentos = (op.intentos || 0) + 1;
  return op.intentos < INTENTOS;
}

// Filas nuevas seguidas de la misma tabla van en un solo envio (importar 300 autos, anotar 200 avisos). Entran todas o ninguna:
// si el envio falla van de a una ("sola"), asi se guardan las demas y se sabe cual es la que no entra.
let porEnvio = 100;
function proximoEnvio() {
  const [a] = cola;
  const forma = op => op.tipo === 'guardar' && op.crear && !op.sola && `${op.t} ${Object.keys(op.fila)}`;
  const suya = forma(a);
  if (!suya) return [a];
  const hasta = cola.findIndex((op, n) => n >= porEnvio || forma(op) !== suya);
  return hasta < 0 ? [...cola] : cola.slice(0, hasta);
}

export async function procesar() {
  if (procesando || !motor || !colaKey) return;
  procesando = true;
  clearTimeout(reintento);
  const tocadas = new Set();
  emitirEstado({ guardando: cola.length > 0 });
  while (cola.length) {
    const envio = proximoEnvio();
    const [op] = envio;
    const juntas = envio.length > 1;
    for (const o of envio) o.enviando = true;
    let falla = null;
    try {
      if (op.tipo === 'borrar') await motor.borrar(op.t, op.filtro);
      else if (juntas) await motor.guardarVarias(op.t, envio.map(o => o.fila), clavesDe(op.t));
      else await motor.guardar(op.t, op.fila, clavesDe(op.t), op.crear);
    } catch (e) { falla = e; }
    if (falla && juntas) {
      porEnvio = Math.ceil(porEnvio / 4); // con mala señal, envios mas chicos
      if (!falla.red) { for (const o of envio) { o.sola = true; delete o.enviando; } continue; }
    }
    const seguir = falla && await esperarPor(falla, op);
    if (seguir) {
      for (const o of envio) delete o.enviando;
      procesando = false;
      persistir();
      if (seguir === 'cerrada') return;
      espera = Math.min((espera || pausa) * 2, 30 * pausa);
      ultimoError = explicarError(falla);
      emitirEstado();
      reintento = setTimeout(procesar, espera);
      return;
    }
    espera = 0;
    cola.splice(0, envio.length);
    tocadas.add(op.t);
    // Borrar algo que ya no estaba es lo mismo que borrarlo
    const bien = !falla || (op.tipo === 'borrar' && falla.sinFilas === true);
    if (!bien) aviso(`No se pudo guardar: ${explicarError(falla)}`, 'error', 7000);
    op.fin?.(bien);
    persistir();
  }
  procesando = false;
  emitirEstado({ guardando: false });
  // Con un error, la pantalla vuelve a mostrar lo que realmente quedo en la base
  for (const t of new Set([...tocadas, ...pendientesRecarga])) {
    pendientesRecarga.delete(t);
    traer(t);
  }
}

// Cambios que llegan de otros usuarios (tiempo real)
export function cambioRemoto(t) {
  if (!TABLAS.includes(t)) return;
  clearTimeout(porTraer[t]);
  porTraer[t] = setTimeout(() => traer(t), 400);
}
