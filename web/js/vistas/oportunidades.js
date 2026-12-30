import { OPORTUNIDAD_ESTADOS, OPORTUNIDAD_PENDIENTES } from '../constantes.js';
import { oportunidades, esMia, responsablesDe } from '../negocio.js';
import { filas } from '../datos.js';
import { esc } from '../util.js';
import { dibujarControl } from './control-oportunidades.js';
import { listaDeTarjetas, enlazarOportunidades, TANDA } from '../oportunidad-ui.js';
import { redibujarSiLibre } from '../componentes.js';
import { notificacionesDisponibles, notificacionesActivas, pedirNotificaciones } from '../avisos-oportunidades.js';
import { aviso } from '../util.js';
import { app } from '../estado-app.js';

const filtro = { estado: 'pendientes', quien: 'todas' };
const ORDEN = { nueva: 0, contactado: 1, negociando: 2, concretada: 3 };

const pestanas = control => (app.esAdmin ? `<nav class="pestanas" aria-label="Secciones de oportunidades">
    <a href="#/oportunidades" class="${control ? '' : 'activa'}" ${control ? '' : 'aria-current="page"'}>Oportunidades</a>
    <a href="#/oportunidades/control" class="${control ? 'activa' : ''}" ${control ? 'aria-current="page"' : ''}>Seguimiento por vendedor</a>
  </nav>` : '');

export default function vistaOportunidades(cont, [estado, quien] = []) {
  // Solo administradores: ¿los vendedores vieron y contactaron a tiempo?
  if (estado === 'control' && app.esAdmin) {
    cont.innerHTML = `<h1>Oportunidades</h1>${pestanas(true)}<div id="control"></div>`;
    return { actualizar: dibujarControl(cont.querySelector('#control')) };
  }
  if (estado === 'control') estado = undefined;
  if (estado) filtro.estado = estado === 'descartada' ? 'pendientes' : estado;
  if (quien) filtro.quien = quien;
  cont.innerHTML = `
    <h1>Oportunidades</h1>
    ${pestanas(false)}
    <p class="chico">Cruces entre quien <b>quiere comprar</b> y un auto que coincide: en stock (propio o en consigna) o de alguien que
      <b>quiere vender</b>. Contactá a las dos partes para concretar; el estado queda guardado para que nadie las pierda ni las repita.</p>
    <div id="notif"></div>
    <div class="filtros">
      <select id="estado" aria-label="Estado">
        <option value="pendientes">Pendientes</option>
        ${Object.entries(OPORTUNIDAD_ESTADOS).filter(([k]) => k !== 'descartada').map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}
        <option value="todas">Todas</option>
      </select>
      <select id="quien" aria-label="De quién"><option value="todas">De todos los vendedores</option><option value="mias">Solo mías (y sin responsable)</option>
        ${filas('miembros').filter(m => m.activo && m.user_id !== app.usuario.userId).map(m => `<option value="${esc(m.user_id)}">De ${esc(m.nombre || m.email)}</option>`).join('')}</select>
    </div>
    <div id="ocultas"></div>
    <div id="lista"></div>`;
  const lista = cont.querySelector('#lista');
  cont.querySelector('#estado').value = filtro.estado;
  const selQuien = cont.querySelector('#quien');
  if (![...selQuien.options].some(o => o.value === filtro.quien)) filtro.quien = 'todas';
  selQuien.value = filtro.quien;

  const notif = () => {
    const el = cont.querySelector('#notif');
    if (!notificacionesDisponibles() || notificacionesActivas()) { el.innerHTML = ''; return; }
    el.innerHTML = `<p class="nota">¿Querés que el navegador te avise cuando aparece una oportunidad nueva, aunque estés en otra pestaña?
      <button class="btn btn-chico" id="activar">Activar avisos</button></p>`;
    el.querySelector('#activar').onclick = async () => {
      if (await pedirNotificaciones()) aviso('Avisos activados');
      else aviso('El navegador no dio permiso. Se puede habilitar desde el candadito de la barra de direcciones.', 'error', 7000);
      notif();
    };
  };

  let cuantas = TANDA;
  const dibujar = () => {
    const todas = oportunidades();
    const pasaQuien = op => filtro.quien === 'todas' || (filtro.quien === 'mias' ? esMia(op, app.usuario.userId) : responsablesDe(op).includes(filtro.quien));
    const pasaEstado = op => filtro.estado === 'todas' || (filtro.estado === 'pendientes' ? OPORTUNIDAD_PENDIENTES.includes(op.estado) : op.estado === filtro.estado);
    const ops = todas.filter(op => pasaQuien(op) && pasaEstado(op))
      .sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado] || b.ev.puntaje - a.ev.puntaje);
    // Nunca esconder coincidencias sin avisar: se dice cuantas quedan afuera por los filtros
    const porQuien = todas.filter(op => !pasaQuien(op) && pasaEstado(op)).length;
    const porEstado = todas.filter(op => !pasaEstado(op)).length;
    const estados = [...new Set(todas.filter(op => !pasaEstado(op)).map(op => OPORTUNIDAD_ESTADOS[op.estado].split(':')[0].toLowerCase()))];
    const motivos = [];
    if (porQuien) motivos.push(`${porQuien} de otro vendedor`);
    if (porEstado) motivos.push(`${porEstado} en estado ${estados.join(' o ')}`);
    const total = porQuien + porEstado;
    cont.querySelector('#ocultas').innerHTML = total
      ? `<p class="nota">${total === 1 ? 'Hay 1 coincidencia que no se ve' : `Hay ${total} coincidencias que no se ven`} con estos filtros (${motivos.join(' y ')}).
          ${porQuien ? '<button class="btn btn-chico" data-ver="quien">Ver de todos</button>' : ''}
          ${porEstado ? '<button class="btn btn-chico" data-ver="estado">Ver todas</button>' : ''}</p>` : '';
    lista.innerHTML = ops.length
      ? listaDeTarjetas(ops, cuantas)
      : `<p class="vacio">No hay oportunidades ${filtro.estado === 'pendientes' ? 'pendientes' : 'con ese filtro'}.<br>
         Aparecen solas cuando un interesado que quiere comprar coincide con un auto en stock o con alguien que quiere vender.</p>`;
  };
  enlazarOportunidades(lista);
  lista.addEventListener('click', e => { if (e.target.closest('[data-mas-ops]')) { cuantas += TANDA; dibujar(); } });
  const filtrar = () => { cuantas = TANDA; dibujar(); };
  cont.querySelector('#ocultas').addEventListener('click', e => {
    const b = e.target.closest('[data-ver]');
    if (!b) return;
    if (b.dataset.ver === 'quien') { filtro.quien = 'todas'; cont.querySelector('#quien').value = 'todas'; }
    else { filtro.estado = 'todas'; cont.querySelector('#estado').value = 'todas'; }
    filtrar();
  });
  cont.querySelector('#estado').onchange = e => { filtro.estado = e.target.value; filtrar(); };
  cont.querySelector('#quien').onchange = e => { filtro.quien = e.target.value; filtrar(); };
  notif();
  dibujar();
  return { actualizar: () => redibujarSiLibre(lista, dibujar) };
}
