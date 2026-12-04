// Arranque: login, menu, navegacion, tiempo real y actualizaciones.
import { obtenerMotor, explicarError } from './db.js';
import { icono, ponerIconos } from './iconos.js';
import { iniciarDatos, cargarTodo, alCambiar, alEstado, cambioRemoto, filas, hayPendientes, procesar, guardar } from './datos.js';
import { app } from './estado-app.js';
import { ESQUEMA_REQUERIDO } from './config.js';
import { $, $$, esc, copiar, aviso } from './util.js';
import { interesadoActivo, ventasParaEntregar } from './negocio.js';
import { hoy } from './util.js';
import { crearAvisador } from './avisos-oportunidades.js';

import panel from './vistas/panel.js';
import vehiculos from './vistas/vehiculos.js';
import vehiculo from './vistas/vehiculo.js';
import ventas from './vistas/ventas.js';
import venta from './vistas/venta.js';
import interesados from './vistas/interesados.js';
import interesado from './vistas/interesado.js';
import oportunidades from './vistas/oportunidades.js';
import infracciones from './vistas/infracciones.js';
import catalogo from './vistas/catalogo.js';
import historial from './vistas/historial.js';
import ajustes from './vistas/ajustes.js';
import usuarios from './vistas/usuarios.js';
import cuenta from './vistas/cuenta.js';
import importar from './vistas/importar.js';

const RUTAS = { panel, vehiculos, vehiculo, ventas, venta, interesados, interesado, oportunidades, infracciones, catalogo, historial, ajustes, usuarios, cuenta, importar };
const SOLO_ADMIN = ['ajustes', 'usuarios', 'importar'];

let vistaActual = null;
let revisarOportunidades = () => 0;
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
  else if (sesion) await pasoVerificacion(sesion);
  else mostrarLogin();
}

function verFormulario(id) {
  for (const f of ['form-login', 'form-olvide', 'form-nueva-clave', 'form-2fa-alta', 'form-2fa-codigo']) $(`#${f}`).hidden = f !== id;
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
      await pasoVerificacion(sesion);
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
      await pasoVerificacion(s);
    } catch (ex) {
      err.textContent = explicarError(ex);
      err.hidden = false;
    } finally {
      btn.disabled = false;
    }
  };
  $('#email').focus();
}

// Verificacion en dos pasos: despues de la contraseña, el codigo del celular.
// Si la persona todavia no la activo, la tiene que activar (una sola vez).
async function pasoVerificacion(s) {
  let estado;
  try {
    estado = await app.motor.estadoMFA();
  } catch (e) {
    mostrar('login');
    verFormulario('form-login');
    $('#login-error').textContent = explicarError(e);
    $('#login-error').hidden = false;
    return;
  }
  if (estado.listo) { await entrarConSesion(s); return; }
  mostrar('login');
  for (const a of document.querySelectorAll('[data-salir-login]')) {
    a.onclick = async e => { e.preventDefault(); await app.motor.salir(); location.reload(); };
  }
  const limpiar = v => v.replace(/\D/g, '');
  const enviar = (form, input, error, factorId) => {
    const btn = form.querySelector('button[type=submit]');
    form.onsubmit = async e => {
      e.preventDefault();
      error.hidden = true;
      btn.disabled = true;
      try {
        await app.motor.verificarMFA(factorId, limpiar(input.value));
        input.value = '';
        await entrarConSesion(s);
      } catch (ex) {
        error.textContent = /invalid|code|TOTP|expired/i.test(ex.message)
          ? 'El código no es correcto o ya venció. Fijate que la hora del celular esté bien y probá con el código que aparece ahora.'
          : explicarError(ex);
        error.hidden = false;
        input.select();
      } finally {
        btn.disabled = false;
      }
    };
    // Al completar los 6 numeros entra solo
    input.oninput = () => { if (limpiar(input.value).length === 6 && !btn.disabled) form.requestSubmit(); };
    input.focus();
  };
  if (estado.falta === 'codigo') {
    verFormulario('form-2fa-codigo');
    enviar($('#form-2fa-codigo'), $('#codigo-2fa'), $('#codigo-error'), estado.factorId);
    return;
  }
  verFormulario('form-2fa-alta');
  try {
    const alta = await app.motor.altaMFA();
    $('#qr-2fa').src = alta.qr;
    $('#secreto-2fa').textContent = alta.secreto.replace(/(.{4})/g, '$1 ').trim();
    $('#copiar-secreto').onclick = async () => { if (await copiar(alta.secreto)) aviso('Clave copiada'); };
    enviar($('#form-2fa-alta'), $('#codigo-alta'), $('#alta-error'), alta.factorId);
  } catch (e) {
    $('#alta-error').textContent = `No se pudo preparar la verificación: ${explicarError(e)}`;
    $('#alta-error').hidden = false;
  }
}

async function entrarConSesion(s) {
  app.usuario = s;
  mostrar('cargando');
  try {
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
  document.body.classList.toggle('es-admin', app.esAdmin);
  app.motor.registrarIngreso?.().catch(() => {});
  mostrar('app');
  if (app.motor.modo === 'demo') {
    $('#modo-prueba').hidden = false;
  }
  revisarOportunidades = crearAvisador(s.userId);
  mostrarUsuario();
  iniciarMenu();
  iniciarEstadoGuardado();
  app.motor.escuchar(cambioRemoto);
  alCambiar(alCambiarDatos);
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

function iniciarEstadoGuardado() {
  const el = $('#estado-guardado');
  alEstado(e => {
    if (e.error && e.pendientes) {
      el.className = 'guardado sin-conexion';
      el.innerHTML = `${icono('alerta')} Sin conexión · ${e.pendientes} cambio${e.pendientes > 1 ? 's' : ''} por guardar`;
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
    if (hayPendientes()) { e.preventDefault(); e.returnValue = ''; }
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
    if (lote.some(([t]) => t === 'miembros')) { document.body.classList.toggle('es-admin', app.esAdmin); mostrarUsuario(); }
    if (vistaActual?.actualizar) {
      for (const [t, o] of lote) vistaActual?.actualizar?.(t, o);
    } else if (lote.some(([, o]) => o === 'base')) {
      const activo = document.activeElement;
      const escribiendo = activo && $('#vista').contains(activo) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activo.tagName);
      if (!escribiendo && !document.querySelector('dialog[open]')) navegar();
    }
  }, 120);
}

// Fecha de entrega pasada -> la venta queda "Entregado" sola
function entregarVencidas() {
  for (const s of ventasParaEntregar()) guardar('ventas', { id: s.id, estado: 'entregado' });
}

function actualizarContadores() {
  const conMultas = new Set(filas('infracciones').filter(i => i.estado === 'impaga' || i.estado === 'en_gestion').map(i => i.dominio));
  $('#cont-multas').textContent = conMultas.size || '';
  const llamar = filas('interesados').filter(i => interesadoActivo(i) && i.proximo_contacto && i.proximo_contacto <= hoy()).length;
  $('#cont-interesados').textContent = llamar || '';
  // Oportunidades nuevas del usuario: contador + aviso si aparece una nueva
  $('#cont-oportunidades').textContent = revisarOportunidades() || '';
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
        const activo = document.activeElement;
        const escribiendo = activo && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activo.tagName);
        if (!hayPendientes() && !escribiendo && !document.querySelector('dialog[open]')) location.reload();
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
