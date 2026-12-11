// Pantalla del supervisor: que hizo cada persona que supervisa, que tiene pendiente y cuando va a contactar
import { porId } from '../datos.js';
import { supervisadosDe, estadoDe, alertasDe, nombreMiembro } from '../supervision.js';
import { MEDIOS } from '../contactos.js';
import { nombreVehiculo, autoDeOportunidad } from '../negocio.js';
import { insignia, redibujarSiLibre } from '../componentes.js';
import { esc, fmtFecha, fmtFechaHora, diasEntre, diaLocal, hoy } from '../util.js';
import { app } from '../estado-app.js';

const cliente = id => porId('interesados', id);
const linkCliente = i => (i ? `<a href="#/interesado/${esc(i.id)}">${esc(i.nombre || 'Sin nombre')}</a>` : 'Cliente borrado');

function lista(items, vacio) {
  return items.length ? `<ul class="lista-sup">${items.join('')}</ul>` : `<p class="chico">${vacio}</p>`;
}

function tarjeta(m) {
  const e = estadoDe(m.user_id);
  const alertas = alertasDe(e);
  const atrasadas = e.atrasadas.map(op => {
    const dias = Math.max(1, diasEntre(diaLocal(op.ctl.cargada), hoy()));
    return `<li>${insignia(`hace ${dias} día${dias > 1 ? 's' : ''}`, 'impaga')} ${linkCliente(op.comprador)} busca ${esc(nombreVehiculo(autoDeOportunidad(op)))}
      <small>${op.ctl.avisado ? `la vio el ${esc(fmtFechaHora(op.ctl.avisado))}` : 'todavía no la vio'}</small></li>`;
  });
  const nuevasHoy = e.nuevasHoy.map(op => `<li>${insignia(op.ctl.avisado ? 'La vio' : 'Sin ver', op.ctl.avisado ? 'pendiente' : 'impaga')}
    ${linkCliente(op.comprador)} busca ${esc(nombreVehiculo(autoDeOportunidad(op)))}</li>`);
  const agenda = [...e.vencidos, ...e.deHoy, ...e.proximos.slice(0, 8)].map(i => {
    const d = diasEntre(hoy(), i.proximo_contacto);
    return `<li>${insignia(d < 0 ? `vencido hace ${-d} día${d < -1 ? 's' : ''}` : d === 0 ? 'hoy' : fmtFecha(i.proximo_contacto), d < 0 ? 'impaga' : d === 0 ? 'pendiente' : 'contactado')}
      ${linkCliente(i)}</li>`;
  });
  const actividad = e.actividad.slice(0, 10).map(c => `<li><b>${esc(fmtFecha(c.fecha))}</b> ${insignia(MEDIOS[c.medio] || c.medio, c.medio === 'descarte' ? 'cancelado' : 'contactado')}
    ${linkCliente(cliente(c.interesado_id))}${c.sobre ? ` <small>· ${esc(c.sobre)}</small>` : ''}
    <div class="${c.nota ? '' : 'naranja'}"><small>${c.nota ? esc(c.nota) : 'Sin nota de en qué terminó'}</small></div></li>`);

  return `<section class="tarjeta sup-persona">
    <div class="cabecera-seccion"><h2>${esc(nombreMiembro(m.user_id))}</h2>
      ${alertas ? insignia(`${alertas} pendiente${alertas > 1 ? 's' : ''} atrasado${alertas > 1 ? 's' : ''}`, 'impaga') : insignia('Al día', 'ok')}</div>
    <div class="sup-numeros">
      <div><b>${e.contactosHoy.length}</b><small>contactos hoy</small></div>
      <div><b>${e.atrasadas.length}</b><small>oportunidades atrasadas</small></div>
      <div><b>${e.vencidos.length}</b><small>contactos vencidos</small></div>
      <div><b>${e.deHoy.length}</b><small>para contactar hoy</small></div>
    </div>
    <div class="sup-grilla">
      <div><h3>¿Hizo su trabajo?</h3>
        ${lista(atrasadas, 'No tiene oportunidades de días anteriores sin contactar.')}
        ${nuevasHoy.length ? `<h4>Nuevas de hoy</h4>${lista(nuevasHoy, '')}` : ''}</div>
      <div><h3>Cuándo va a contactar</h3>${lista(agenda, 'No tiene contactos agendados.')}</div>
      <div><h3>Actividad reciente</h3>${lista(actividad, 'Todavía no anotó contactos.')}</div>
    </div>
  </section>`;
}

export default function vistaSupervision(cont) {
  const dibujar = () => {
    const gente = supervisadosDe(app.usuario.userId);
    cont.innerHTML = `<h1>Supervisión</h1>
      <p class="chico">La gente que supervisás: qué contactos hizo y en qué terminaron, qué le quedó sin hacer y cuándo va a volver a contactar.
        Te avisamos cada vez que anotan un contacto. Quién supervisa a quién lo asigna un administrador en <b>Usuarios</b>.</p>
      ${gente.length ? gente.map(tarjeta).join('') : '<p class="vacio">Todavía no supervisás a nadie. Un administrador te lo asigna en Usuarios.</p>'}`;
  };
  dibujar();
  return { actualizar: () => redibujarSiLibre(cont, dibujar) };
}
