import { OPORTUNIDAD_ESTADOS, OPORTUNIDAD_PENDIENTES } from '../constantes.js';
import { oportunidades, esMia } from '../negocio.js';
import { tarjetaOportunidad, enlazarOportunidades } from '../oportunidad-ui.js';
import { redibujarSiLibre } from '../componentes.js';
import { notificacionesDisponibles, notificacionesActivas, pedirNotificaciones } from '../avisos-oportunidades.js';
import { aviso } from '../util.js';
import { app } from '../estado-app.js';

const filtro = { estado: 'pendientes', quien: 'mias' };
const ORDEN = { nueva: 0, contactado: 1, negociando: 2, concretada: 3, descartada: 4 };

export default function vistaOportunidades(cont) {
  cont.innerHTML = `
    <h1>Oportunidades</h1>
    <p class="chico">Cruces entre quien <b>quiere comprar</b> y un auto que coincide: en stock (propio o en consigna) o de alguien que
      <b>quiere vender</b>. Contactá a las dos partes para concretar; el estado queda guardado para que nadie las pierda ni las repita.</p>
    <div id="notif"></div>
    <div class="filtros">
      <select id="estado" aria-label="Estado">
        <option value="pendientes">Pendientes</option>
        ${Object.entries(OPORTUNIDAD_ESTADOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}
        <option value="todas">Todas</option>
      </select>
      <select id="quien" aria-label="De quién"><option value="mias">Mías (y sin responsable)</option><option value="todas">De todos</option></select>
    </div>
    <div id="lista"></div>`;
  const lista = cont.querySelector('#lista');
  cont.querySelector('#estado').value = filtro.estado;
  cont.querySelector('#quien').value = filtro.quien;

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

  const dibujar = () => {
    const ops = oportunidades()
      .filter(op => filtro.quien === 'todas' || esMia(op, app.usuario.userId))
      .filter(op => filtro.estado === 'todas' || (filtro.estado === 'pendientes' ? OPORTUNIDAD_PENDIENTES.includes(op.estado) : op.estado === filtro.estado))
      .sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado] || (a.comprador.creado < b.comprador.creado ? 1 : -1));
    lista.innerHTML = ops.length
      ? ops.map(op => tarjetaOportunidad(op)).join('')
      : `<p class="vacio">No hay oportunidades ${filtro.estado === 'pendientes' ? 'pendientes' : 'con ese filtro'}.<br>
         Aparecen solas cuando un interesado que quiere comprar coincide con un auto en stock o con alguien que quiere vender.</p>`;
  };
  enlazarOportunidades(lista);
  cont.querySelector('#estado').onchange = e => { filtro.estado = e.target.value; dibujar(); };
  cont.querySelector('#quien').onchange = e => { filtro.quien = e.target.value; dibujar(); };
  notif();
  dibujar();
  return { actualizar: () => redibujarSiLibre(lista, dibujar) };
}
