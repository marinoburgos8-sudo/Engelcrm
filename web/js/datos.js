// Almacen en memoria + guardado automatico con cola de reintentos.
// Todo cambio se ve al instante en pantalla y se manda a la base en orden.
// Si se corta internet, la cola queda guardada en el navegador y se reintenta sola.
import { explicarError } from './db.js';
import { aviso } from './util.js';

export const TABLAS = ['miembros', 'vehiculos', 'interesados', 'ventas', 'permutas', 'documentos',
  'archivos', 'fotos', 'infracciones', 'municipios', 'config', 'oportunidades', 'proveedores', 'contactos'];
const CLAVES = { documentos: ['vehiculo_id', 'item'], config: ['clave'], miembros: ['user_id'], oportunidades: ['clave'] };
export const clavesDe = t => CLAVES[t] || ['id'];
const claveFila = (t, f) => clavesDe(t).map(k => f[k]).join('|');

let motor;
let colaKey;
let cola = [];
const tablas = Object.fromEntries(TABLAS.map(t => [t, []]));
const oyentes = new Set();
const estadoOyentes = new Set();
const pendientesRecarga = new Set();
let procesando = false;
let espera = 0;
let reintento;

export function iniciarDatos(m) {
  motor = m;
  colaKey = `engel-cola-${m.modo}`;
  try { cola = JSON.parse(localStorage.getItem(colaKey)) || []; } catch { cola = []; }
  cola.forEach(op => { delete op.enviando; });
  window.addEventListener('online', () => procesar());
}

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
export function estado() { return { pendientes: cola.length, sinConexion: espera > 0 }; }
export const hayPendientes = () => cola.length > 0;

export async function cargarTodo() {
  await Promise.all(TABLAS.map(t => recargar(t, true)));
}

export async function recargar(t, forzar = false) {
  if (!forzar && cola.some(op => op.t === t)) { pendientesRecarga.add(t); return; }
  const nuevas = await motor.listar(t);
  // Superpone lo que todavia esta en la cola (no se pierde lo recien escrito)
  for (const op of cola) {
    if (op.t !== t) continue;
    const i = nuevas.findIndex(f => claveFila(t, f) === op.k);
    if (op.tipo === 'borrar') { if (i >= 0) nuevas.splice(i, 1); } else if (i >= 0) Object.assign(nuevas[i], op.fila);
    else nuevas.push({ ...op.fila });
  }
  tablas[t].splice(0, tablas[t].length, ...nuevas);
  emitir(t, 'base');
}

function persistir() {
  try { localStorage.setItem(colaKey, JSON.stringify(cola)); } catch { /* sin espacio */ }
}

// Guarda (crea o modifica) una fila. "cambios" tiene que incluir la clave (id).
export function guardar(t, cambios) {
  const k = claveFila(t, cambios);
  const actual = tablas[t].find(f => claveFila(t, f) === k);
  if (actual) Object.assign(actual, cambios);
  else tablas[t].push({ ...cambios });
  const previa = cola.find(op => op.t === t && op.k === k && op.tipo === 'guardar' && !op.enviando);
  if (previa) Object.assign(previa.fila, cambios);
  // crear = fila nueva (upsert completo); si no, se actualizan solo los campos cambiados
  else cola.push({ t, k, tipo: 'guardar', crear: !actual, fila: { ...cambios } });
  persistir();
  emitir(t, 'local');
  procesar();
}

export function borrar(t, fila) {
  const k = claveFila(t, fila);
  const i = tablas[t].findIndex(f => claveFila(t, f) === k);
  if (i >= 0) tablas[t].splice(i, 1);
  cola = cola.filter(op => !(op.t === t && op.k === k && !op.enviando));
  const filtro = Object.fromEntries(clavesDe(t).map(c => [c, fila[c]]));
  cola.push({ t, k, tipo: 'borrar', filtro });
  persistir();
  emitir(t, 'local');
  procesar();
}

// Espera a que la cola se vacie (para pasos que necesitan la fila ya en la base)
export function esperarGuardado(ms = 15000) {
  return new Promise(ok => {
    const inicio = Date.now();
    const mirar = () => (!cola.length || Date.now() - inicio > ms ? ok(!cola.length) : setTimeout(mirar, 150));
    mirar();
  });
}

export async function procesar() {
  if (procesando || !motor) return;
  procesando = true;
  clearTimeout(reintento);
  const tocadas = new Set();
  emitirEstado({ guardando: cola.length > 0 });
  while (cola.length) {
    const op = cola[0];
    op.enviando = true;
    try {
      if (op.tipo === 'guardar') await motor.guardar(op.t, op.fila, clavesDe(op.t), op.crear);
      else await motor.borrar(op.t, op.filtro);
      cola.shift();
      tocadas.add(op.t);
      espera = 0;
    } catch (e) {
      delete op.enviando;
      if (e.red || e.sesion) {
        espera = Math.min((espera || 1000) * 2, 30000);
        persistir();
        procesando = false;
        emitirEstado({ error: explicarError(e) });
        reintento = setTimeout(procesar, espera);
        return;
      }
      cola.shift();
      tocadas.add(op.t);
      aviso(`No se pudo guardar: ${explicarError(e)}`, 'error', 7000);
      // La pantalla vuelve a mostrar lo que realmente quedo en la base
      pendientesRecarga.add(op.t);
    }
    persistir();
  }
  procesando = false;
  emitirEstado({ guardando: false });
  for (const t of new Set([...tocadas, ...pendientesRecarga])) {
    pendientesRecarga.delete(t);
    recargar(t).catch(() => {});
  }
}

// Cambios que llegan de otros usuarios (tiempo real)
const recargasDemoradas = {};
export function cambioRemoto(t) {
  if (!TABLAS.includes(t)) return;
  clearTimeout(recargasDemoradas[t]);
  recargasDemoradas[t] = setTimeout(() => recargar(t).catch(() => {}), 400);
}
