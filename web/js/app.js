// Arranque: login, menu, navegacion, tiempo real y actualizaciones.
import { obtenerMotor, explicarError } from './db.js';
import { icono, ponerIconos } from './iconos.js';
import { iniciarDatos, abrirCola, retomarCola, cargarTodo, recargarTodo, sesionViva, alCambiar, alEstado, estado, cambioRemoto, filas, hayPendientes, procesar, guardar, config } from './datos.js';
import { app } from './estado-app.js';
import { ESQUEMA_REQUERIDO } from './config.js';
import { $, $$, esc, hoy, usarAreaDe } from './util.js';
import { ventasParaEntregar, oportunidades as calcularOportunidades, esMia, cumplirFechaOportunidad } from './negocio.js';
import { agendaDe } from './agenda.js';
import { crearAvisador } from './avisos-oportunidades.js';
import { anotarWhatsApp } from './contactos.js';
import { comoQuedo } from './seguimiento.js';

import panel from './vistas/panel.js';
import vehiculos from './vistas/vehiculos.js';
import vehiculo from './vistas/vehiculo.js';
import ventas from './vistas/ventas.js';
import venta from './vistas/venta.js';
import interesados from './vistas/interesados.js';
import interesado from './vistas/interesado.js';
import oportunidades from './vistas/oportunidades.js';
import equipo from './vistas/equipo.js';
import { crearAvisadorEquipo } from './equipo.js';
import infracciones from './vistas/infracciones.js';
import catalogo from './vistas/catalogo.js';
import fotos from './vistas/fotos.js';
import historial from './vistas/historial.js';
import ajustes from './vistas/ajustes.js';
import usuarios from './vistas/usuarios.js';
import cuenta from './vistas/cuenta.js';
import proveedores, { proveedor } from './vistas/proveedores.js';
import importar from './vistas/importar.js';

const RUTAS = { panel, vehiculos, vehiculo, ventas, venta, interesados, interesado, oportunidades, equipo, infracciones, catalogo, fotos, historial, ajustes, usuarios, cuenta, importar, proveedores, proveedor };
const SOLO_ADMIN = ['ajustes', 'usuarios', 'importar'];

let vistaActual = null;
let revisarOportunidades = () => 0;
let revisarEquipo = () => {};
let rutaActual = '';

function mostrar(id) {
  for (const s of ['cargando', 'login', 'app']) $(`#${s}`).hidden = s !== id;
}

function avisoFijo(id, html, tipo = 'alerta') {
  let el = document.getElementById(id);
  if (!html) { el?.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    $('#avisos-fijos').appendChild(el);
  }
  el.className = `banda banda-${tipo}`;
  el.innerHTML = html;
}

// Botones "Reintentar" / "Actualizar ahora" (sin codigo dentro del HTML: lo prohibe la politica de seguridad)
document.addEventListener('click', e => { if (e.target.closest('[data-recargar]')) location.reload(); });
// Todo WhatsApp a un interesado queda anotado en su historial de contactos
document.addEventListener('click', e => {
  const a = e.target.closest('[data-contacto]');
  if (!a) return;
  const clave = a.dataset.opClave || a.closest('.oportunidad[data-clave]')?.dataset.clave;
  anotarWhatsApp(a.dataset.contacto, a.dataset.sobre || '', () => comoQuedo(a.dataset.contacto, { claves: clave ? [clave] : null }));
  if (clave) cumplirFechaOportunidad(clave);
});

async function arrancar() {
  try {
    app.motor = await obtenerMotor();
  } catch (e) {
    $('#cargando').innerHTML = `<p class="error">No se pudo cargar el sistema: ${esc(e.message)}. Revisá tu conexión y recargá la página.</p>`;
    return;
  }
  iniciarDatos(app.motor);
  if (app.motor.modo === 'demo') $('#login-demo').hidden = false;

  let sesion = null;
  try {
    sesion = await app.motor.sesion();
  } catch (e) {
    $('#cargando').innerHTML = `<div class="tarjeta"><p class="error">${esc(explicarError(e))}</p>
      <button class="btn" data-recargar>Reintentar</button></div>`;
    return;
  }
  if (sesion && app.motor.recuperando) mostrarNuevaClave(sesion);
  else if (sesion) await entrarConSesion(sesion);
  else mostrarLogin();
}

function verFormulario(id) {
  for (const f of ['form-login', 'form-olvide', 'form-nueva-clave']) $(`#${f}`).hidden = f !== id;
}

// Llego desde el link del mail: elige la contraseña nueva y entra
function mostrarNuevaClave(sesion) {
  mostrar('login');
  verFormulario('form-nueva-clave');
  history.replaceState(null, '', location.pathname + location.search);
  const form = $('#form-nueva-clave');
  form.onsubmit = async e => {
    e.preventDefault();
    const err = $('#nueva-error');
    err.hidden = true;
    if ($('#nueva1').value !== $('#nueva2').value) {
      err.textContent = 'Las dos contraseñas no coinciden.';
      err.hidden = false;
      return;
    }
    try {
      await app.motor.cambiarClave($('#nueva1').value);
      verFormulario('form-login');
      await entrarConSesion(sesion);
    } catch (ex) {
      err.textContent = explicarError(ex);
      err.hidden = false;
    }
  };
  $('#nueva1').focus();
}

function mostrarLogin() {
  mostrar('login');
  verFormulario('form-login');
  avisarSesionCerrada();
  avisarLinkVencido();
  $('#ir-olvide').onclick = e => {
    e.preventDefault();
    $('#email-olvide').value = $('#email').value;
    $('#olvide-msg').hidden = true;
    verFormulario('form-olvide');
    $('#email-olvide').focus();
  };
  $('#volver-login').onclick = e => { e.preventDefault(); verFormulario('form-login'); };
  $('#form-olvide').onsubmit = async e => {
    e.preventDefault();
    const msg = $('#olvide-msg');
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    try {
      await app.motor.pedirRecuperacion($('#email-olvide').value.trim());
      msg.className = 'nota bueno';
      msg.textContent = 'Listo. Si ese email tiene usuario, te llega un mail con el link (fijate también en Spam). Abrilo en este mismo dispositivo.';
    } catch (ex) {
      msg.className = 'error';
      msg.textContent = explicarError(ex);
    } finally {
      msg.hidden = false;
      btn.disabled = false;
    }
  };
  const form = $('#form-login');
  form.onsubmit = async e => {
    e.preventDefault();
    const err = $('#login-error');
    err.hidden = true;
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      const s = await app.motor.entrar($('#email').value.trim(), $('#clave').value);
      $('#clave').value = '';
      await entrarConSesion(s);
    } catch (ex) {
      err.textContent = explicarError(ex);
      err.hidden = false;
    } finally {
      btn.disabled = false;
    }
  };
  $('#email').focus();
}

// La sesion se cerro: la cerro un administrador, vencio, o se salio (o entro otro) en otra pestaña. Los datos no
// quedan a la vista; lo que falto guardar espera en este navegador hasta que vuelva a entrar la misma persona.
const SESION_CERRADA = 'engel-sesion-cerrada';
let cerrando = false;
function sesionCerrada() {
  if (cerrando || app.saliendo) return;
  cerrando = true;
  try { sessionStorage.setItem(SESION_CERRADA, String(estado().pendientes)); } catch { /* sin almacenamiento */ }
  location.reload();
}
function avisarSesionCerrada() {
  let n = null;
  try { n = sessionStorage.getItem(SESION_CERRADA); sessionStorage.removeItem(SESION_CERRADA); } catch { /* sin almacenamiento */ }
  if (n === null) return;
  $('#login-aviso').textContent = `Tu sesión se cerró. Entrá de nuevo para seguir.${n === '0' ? '' : n === '1'
    ? ' Quedó 1 cambio sin guardar: se guarda solo cuando entres.' : ` Quedaron ${n} cambios sin guardar: se guardan solos cuando entres.`}`;
  $('#login-aviso').hidden = false;
}

// El link del mail para cambiar la contraseña sirve una sola vez y por un rato: si ya no vale, Supabase manda aca con el error en la direccion
function avisarLinkVencido() {
  if (!/[#?&]error(_code|_description)?=/.test(location.search + location.hash)) return;
  history.replaceState(null, '', location.pathname + (app.motor.modo === 'demo' ? '?demo' : ''));
  $('#login-aviso').textContent = 'El link del mail venció o ya se había usado. Tocá "¿Olvidaste tu contraseña?" y pedí uno nuevo.';
  $('#login-aviso').hidden = false;
}

async function entrarConSesion(s) {
  app.usuario = s;
  mostrar('cargando');
  try {
    await abrirCola(s.userId, sesionCerrada);
    await cargarTodo();
  } catch (e) {
    $('#cargando').innerHTML = `<div class="tarjeta"><p class="error">${esc(explicarError(e))}</p>
      <button class="btn" data-recargar>Reintentar</button>
      <button class="btn" id="salir-err">Salir</button></div>`;
    $('#salir-err').onclick = async () => { await app.motor.salir(); location.reload(); };
    return;
  }
  const m = app.miembro;
  if (!m || !m.activo) {
    mostrar('login');
    $('#form-login').innerHTML = `<h1>Usuario pendiente</h1>
      <p>Tu usuario (${esc(s.email)}) todavía no fue activado. Pedile a un administrador que te active en <b>Usuarios</b>.</p>
      <button class="btn" id="salir-pend">Salir</button>`;
    $('#salir-pend').onclick = async () => { await app.motor.salir(); location.reload(); };
    return;
  }
  try { sessionStorage.removeItem(SESION_CERRADA); } catch { /* sin almacenamiento */ }
  document.body.classList.toggle('es-admin', app.esAdmin);
  usarAreaDe(config('whatsapp'));
  app.motor.registrarIngreso?.().catch(() => {});
  mostrar('app');
  if (app.motor.modo === 'demo') {
    $('#modo-prueba').hidden = false;
  }
  revisarOportunidades = crearAvisador(s.userId);
  revisarEquipo = crearAvisadorEquipo(s.userId);
  mostrarUsuario();
  iniciarMenu();
  iniciarEstadoGuardado();
  alCambiar(alCambiarDatos);
  mantenerAlDia();
  window.addEventListener('hashchange', navegar);
  entregarVencidas();
  setInterval(entregarVencidas, 30 * 60 * 1000);
  navegar();
  actualizarContadores();
  revisarEsquema();
  vigilarVersion();
  procesar();
}

// Nombre, rol e iniciales del usuario en el menu lateral
function mostrarUsuario() {
  const m = app.miembro;
  const nombre = m?.nombre || app.usuario?.email || '';
  $('#usuario-nombre').textContent = nombre;
  $('#usuario-rol').textContent = m?.rol === 'admin' ? 'Administrador' : 'Vendedor';
  $('#avatar').textContent = nombre.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()).join('');
}

function iniciarMenu() {
  ponerIconos();
  const btn = $('#btn-menu');
  btn.onclick = () => {
    const abierto = document.body.classList.toggle('menu-abierto');
    btn.setAttribute('aria-expanded', abierto);
  };
  $('#fondo-menu').onclick = () => { document.body.classList.remove('menu-abierto'); btn.setAttribute('aria-expanded', false); };
  $('#menu').addEventListener('click', e => {
    if (e.target.closest('a')) document.body.classList.remove('menu-abierto');
  });
}

// La pantalla no se queda vieja: los cambios de los demas llegan en el momento y, si esa conexion se corta, al volver se
// trae todo de nuevo. Al cambiar el dia se vuelve a dibujar. Y se mira que la sesion siga abierta.
function mantenerAlDia() {
  let conectado = false;
  let dia = hoy();
  let miradaSesion = Date.now();
  app.motor.escuchar(cambioRemoto, si => { conectado = si; if (si) recargarTodo(5000); });
  app.motor.alCambiarSesion?.(id => { if (id !== app.usuario.userId) setTimeout(sesionCerrada); });
  const mirar = async () => {
    if (document.hidden) return;
    if (dia !== hoy() && libre()) {
      dia = hoy();
      entregarVencidas();
      navegar();
      actualizarContadores();
      recargarTodo();
    } else if (!conectado) recargarTodo(5 * 60000);
    if (await retomarCola()) procesar();
    if (Date.now() - miradaSesion < 3 * 60000) return;
    miradaSesion = Date.now();
    await sesionViva().catch(() => { /* sin internet: se mira despues */ });
  };
  setInterval(mirar, 60000);
  document.addEventListener('visibilitychange', mirar);
}

function iniciarEstadoGuardado() {
  const el = $('#estado-guardado');
  alEstado(e => {
    if (e.error && e.pendientes) {
      el.className = 'guardado sin-conexion';
      el.innerHTML = `${icono('alerta')} ${navigator.onLine ? 'La base no responde' : 'Sin conexión'} · ${e.pendientes} cambio${e.pendientes > 1 ? 's' : ''} por guardar`;
      el.title = e.error;
    } else if (e.pendientes) {
      el.className = 'guardado guardando';
      el.textContent = 'Guardando…';
      el.title = '';
    } else {
      el.className = 'guardado ok';
      el.innerHTML = `${icono('ok')} Guardado`;
      el.title = '';
    }
  });
  window.addEventListener('beforeunload', e => {
    if (hayPendientes() && !cerrando && !app.saliendo) { e.preventDefault(); e.returnValue = ''; }
  });
}

function navegar() {
  const partes = (location.hash.replace(/^#\/?/, '') || 'panel').split('/');
  let ruta = partes[0];
  if (!RUTAS[ruta] || (SOLO_ADMIN.includes(ruta) && !app.esAdmin)) ruta = 'panel';
  rutaActual = ruta;
  for (const a of $$('#menu a')) a.classList.toggle('activo', a.dataset.ruta === ruta || `${a.dataset.ruta}` === `${ruta}s`);
  const cont = $('#vista');
  cont.innerHTML = '';
  window.scrollTo(0, 0);
  try {
    vistaActual = RUTAS[ruta](cont, partes.slice(1)) || null;
  } catch (e) {
    console.error(e);
    cont.innerHTML = `<div class="tarjeta"><p class="error">Error al mostrar esta pantalla: ${esc(e.message)}</p></div>`;
  }
}

// ¿Se puede volver a dibujar? No, si se esta escribiendo o hay una ventana abierta
function libre() {
  const activo = document.activeElement;
  const escribiendo = activo && $('#vista').contains(activo) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activo.tagName);
  return !escribiendo && !document.querySelector('dialog[open]');
}

let demoraRedibujo;
// Se juntan los cambios de 120 ms y se avisa a la pantalla de TODAS las tablas que cambiaron
// (antes solo de la ultima, y se podian perder cambios, ej. una venta que pasa sola a entregada)
const cambiadas = new Map();
function alCambiarDatos(tabla, origen) {
  if (!cambiadas.has(tabla) || origen === 'base') cambiadas.set(tabla, origen);
  clearTimeout(demoraRedibujo);
  demoraRedibujo = setTimeout(() => {
    entregarVencidas();
    const lote = [...cambiadas];
    cambiadas.clear();
    actualizarContadores();
    if (lote.some(([t]) => t === 'config')) usarAreaDe(config('whatsapp'));
    if (lote.some(([t]) => t === 'miembros')) {
      if (!app.miembro?.activo) sesionViva().catch(() => {}); // lo desactivaron recien
      document.body.classList.toggle('es-admin', app.esAdmin);
      mostrarUsuario();
    }
    if (vistaActual?.actualizar) {
      for (const [t, o] of lote) vistaActual?.actualizar?.(t, o);
    } else if (lote.some(([, o]) => o === 'base') && libre()) navegar();
  }, 120);
}

// Fecha de entrega pasada -> la venta queda "Entregado" sola
function entregarVencidas() {
  for (const s of ventasParaEntregar()) guardar('ventas', { id: s.id, estado: 'entregado' });
}

function actualizarContadores() {
  const conMultas = new Set(filas('infracciones').filter(i => i.estado === 'impaga' || i.estado === 'en_gestion').map(i => i.dominio));
  $('#cont-multas').textContent = conMultas.size || '';
  // A cuantos hay que contactar hoy: los mismos que cuenta el Panel (atrasados y de hoy)
  $('#cont-interesados').textContent = agendaDe(app.usuario.userId).filter(f => f.grupo === 'vencido' || f.grupo === 'hoy').length || '';
  // Oportunidades nuevas del usuario: contador + aviso si aparece una nueva
  $('#cont-oportunidades').textContent = revisarOportunidades() || '';
  // Equipo: aviso de cada contacto que anota la gente que sigue este usuario
  revisarEquipo();
  // Autos de proveedores que le sirven a un interesado (oportunidades nuevas)
  $('#cont-proveedores').textContent = calcularOportunidades({ de: 'proveedores' }).filter(op => op.estado === 'nueva' && esMia(op, app.usuario.userId)).length || '';
}

async function revisarEsquema() {
  try {
    const v = await app.motor.rpc('version_esquema');
    if (v < ESQUEMA_REQUERIDO) {
      avisoFijo('banda-esquema', `La base de datos está desactualizada (versión ${v}, se necesita ${ESQUEMA_REQUERIDO}). En GitHub, revisá que la acción "Base de datos" haya terminado bien.`);
    }
  } catch (e) {
    if (/version_esquema/.test(e.message)) {
      avisoFijo('banda-esquema', 'La base de datos todavía no tiene las tablas del CRM. En GitHub, revisá la acción "Base de datos" (ver README).');
    }
  }
}

// Cuando se publica una version nueva de la web, la pestaña se recarga sola
function vigilarVersion() {
  let inicial = null;
  const mirar = async () => {
    try {
      const r = await fetch('version.json', { cache: 'no-store' });
      if (!r.ok) return;
      const { version } = await r.json();
      if (inicial === null) { inicial = version; return; }
      if (version !== inicial) {
        if (!hayPendientes() && libre()) location.reload();
        else avisoFijo('banda-version', 'Hay una versión nueva del sistema. <button class="btn btn-chico" data-recargar>Actualizar ahora</button>', 'info');
      }
    } catch { /* sin internet: se vuelve a mirar despues */ }
  };
  mirar();
  setInterval(mirar, 120000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) mirar(); });
}

export function irA(hash) { location.hash = hash; }
export { rutaActual };

arrancar();
