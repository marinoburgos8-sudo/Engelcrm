// Actividad del equipo: lo que cada persona tiene para hacer y lo que hizo
import { porId } from '../datos.js';
import { seguidosPor, actividadDe, nombreMiembro } from '../equipo.js';
import { MEDIOS } from '../contactos.js';
import { nombreVehiculo, autoDeOportunidad } from '../negocio.js';
import { insignia, redibujarSiLibre } from '../componentes.js';
import { esc, fmtFecha, hoy } from '../util.js';
import { app } from '../estado-app.js';

const linkCliente = i => (i ? `<a href="#/interesado/${esc(i.id)}">${esc(i.nombre || 'Sin nombre')}</a>` : 'Cliente borrado');
const lista = (items, vacio) => (items.length ? `<ul class="lista-sup">${items.join('')}</ul>` : `<p class="chico">${vacio}</p>`);

function tarjeta(m) {
  const a = actividadDe(m.user_id);
  const hoyIso = hoy();
  const porHacer = [
    ...a.paraHoy.map(i => `<li>${insignia(i.proximo_contacto === hoyIso ? 'Contactar hoy' : `Contactar (del ${fmtFecha(i.proximo_contacto)})`, 'pendiente')} ${linkCliente(i)}</li>`),
    ...a.porContactar.map(op => `<li>${insignia('Oportunidad nueva', 'stock')} ${linkCliente(op.comprador)}
      <small>busca ${esc(nombreVehiculo(autoDeOportunidad(op)))}</small></li>`),
  ];
  const proximos = a.proximos.slice(0, 8).map(i => `<li>${insignia(fmtFecha(i.proximo_contacto), 'contactado')} ${linkCliente(i)}</li>`);
  const hecho = a.hecho.slice(0, 10).map(c => `<li><b>${esc(fmtFecha(c.fecha))}</b> ${insignia(MEDIOS[c.medio] || c.medio, c.medio === 'descarte' ? 'cancelado' : 'contactado')}
    ${linkCliente(porId('interesados', c.interesado_id))}${c.sobre ? ` <small>· ${esc(c.sobre)}</small>` : ''}
    ${c.nota ? `<div><small>${esc(c.nota)}</small></div>` : ''}</li>`);

  return `<section class="tarjeta sup-persona">
    <h2>${esc(nombreMiembro(m.user_id))}</h2>
    <div class="sup-numeros">
      <div><b>${a.hechoHoy.length}</b><small>contactos hoy</small></div>
      <div><b>${a.paraHoy.length}</b><small>para contactar hoy</small></div>
      <div><b>${a.porContactar.length}</b><small>oportunidades nuevas</small></div>
      <div><b>${a.proximos.length}</b><small>contactos agendados</small></div>
    </div>
    <div class="sup-grilla">
      <div><h3>Para hacer</h3>${lista(porHacer, 'Nada para hoy.')}</div>
      <div><h3>Próximos contactos</h3>${lista(proximos, 'No hay contactos agendados.')}</div>
      <div><h3>Lo que hizo</h3>${lista(hecho, 'Todavía no hay contactos anotados.')}</div>
    </div>
  </section>`;
}

export default function vistaEquipo(cont) {
  const dibujar = () => {
    const gente = seguidosPor(app.usuario.userId);
    cont.innerHTML = `<h1>Equipo</h1>
      <p class="chico">Lo que tiene para hacer cada persona y los contactos que fue anotando. Te avisamos cuando anotan uno nuevo.
        A quién ve cada uno lo elige un administrador en <b>Usuarios</b> (los administradores ven a todos, salvo que se elijan personas puntuales).</p>
      ${gente.length ? gente.map(tarjeta).join('') : '<p class="vacio">Todavía no hay otras personas activas en el CRM.</p>'}`;
  };
  dibujar();
  return { actualizar: () => redibujarSiLibre(cont, dibujar) };
}
