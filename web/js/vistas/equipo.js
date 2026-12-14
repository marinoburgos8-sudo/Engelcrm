// Equipo: lo que hizo cada persona (dia por dia) y lo que tiene para hacer
import { seguidosPor, hechoPor, paraHacer, nombreMiembro, desdeDias } from '../equipo.js';
import { nombreVehiculo, autoDeOportunidad, etiquetaHTML } from '../negocio.js';
import { insignia, redibujarSiLibre } from '../componentes.js';
import { esc, fmtFecha, fechaLarga, hoy } from '../util.js';
import { app } from '../estado-app.js';

const filtro = { dias: 7, quien: 'todos' };
const PERIODOS = { 1: 'Hoy', 7: 'Últimos 7 días', 30: 'Últimos 30 días' };
const linkCliente = i => (i ? `<a href="#/interesado/${esc(i.id)}">${esc(i.nombre || 'Sin nombre')}</a>` : 'un cliente borrado');
const iniciales = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()).join('');

// Una linea de la actividad, escrita como frase
function evento(e) {
  let que, clase;
  switch (e.tipo) {
    case 'contacto': clase = 'contactado'; que = `Contactó a ${linkCliente(e.cliente)} por <b>${esc(e.medio)}</b>${e.sobre ? ` <small>· ${esc(e.sobre)}</small>` : ''}`; break;
    case 'descarte': clase = 'cancelado'; que = `Descartó a ${linkCliente(e.cliente)}`; break;
    case 'cliente': clase = 'stock'; que = `Cargó un cliente nuevo: ${linkCliente(e.cliente)} <small>· ${esc(e.sobre)}</small>`; break;
    case 'auto': clase = 'bueno'; que = `Cargó un auto: <a href="#/vehiculo/${esc(e.auto.id)}">${etiquetaHTML(e.auto)}</a>`; break;
    case 'autos': clase = 'bueno'; que = `Cargó <b>${e.cantidad} autos</b> <small>(importación)</small>`; break;
    case 'venta': clase = 'entregado'; que = `Registró una venta: <a href="#/venta/${esc(e.venta.id)}">${esc(e.texto)}</a>`; break;
    default: return '';
  }
  const etiqueta = { contacto: 'Contacto', descarte: 'Descarte', cliente: 'Cliente', auto: 'Auto', autos: 'Autos', venta: 'Venta' }[e.tipo];
  return `<li class="act-evento"><span class="act-hora">${esc(e.hora || '')}</span>${insignia(etiqueta, clase)}
    <div class="act-texto">${que}${e.nota ? `<div class="act-nota">“${esc(e.nota)}”</div>` : e.tipo === 'contacto' ? '<div class="act-nota vacia">Sin nota de en qué terminó</div>' : ''}</div></li>`;
}

function lineaDeTiempo(eventos) {
  if (!eventos.length) return `<p class="vacio">No hay actividad ${filtro.dias === 1 ? 'hoy' : 'en este período'}.</p>`;
  const dias = [...new Set(eventos.map(e => e.dia))];
  return dias.map(d => `<div class="act-dia"><h4>${d === hoy() ? 'Hoy' : esc(fechaLarga(d, false))}</h4>
    <ul class="act-lista">${eventos.filter(e => e.dia === d).map(evento).join('')}</ul></div>`).join('');
}

function persona(m) {
  const { eventos, totales } = hechoPor(m.user_id, desdeDias(filtro.dias));
  const p = paraHacer(m.user_id);
  const nombre = nombreMiembro(m.user_id);
  const pendientes = [
    ...p.paraHoy.map(i => `<li>${insignia(i.proximo_contacto === hoy() ? 'Hoy' : `Del ${fmtFecha(i.proximo_contacto)}`, 'pendiente')} Contactar a ${linkCliente(i)}</li>`),
    ...p.porContactar.map(op => `<li>${insignia('Oportunidad', 'stock')} ${linkCliente(op.comprador)} <small>busca ${esc(nombreVehiculo(autoDeOportunidad(op)))}</small></li>`),
    ...p.proximos.slice(0, 5).map(i => `<li>${insignia(fmtFecha(i.proximo_contacto), 'contactado')} Contactar a ${linkCliente(i)}</li>`),
  ];
  return `<section class="tarjeta act-persona" id="persona-${esc(m.user_id)}">
    <div class="act-cab">
      <span class="act-avatar">${esc(iniciales(nombre) || '?')}</span>
      <div><h2>${esc(nombre)}</h2><small>${esc(PERIODOS[filtro.dias])}: ${totales.contactos} contacto${totales.contactos === 1 ? '' : 's'},
        ${totales.clientes} cliente${totales.clientes === 1 ? '' : 's'} nuevo${totales.clientes === 1 ? '' : 's'}, ${totales.autos} auto${totales.autos === 1 ? '' : 's'}, ${totales.ventas} venta${totales.ventas === 1 ? '' : 's'}</small></div>
    </div>
    <h3>Lo que hizo</h3>
    ${lineaDeTiempo(eventos)}
    <details class="act-pendiente" ${pendientes.length ? '' : 'hidden'}>
      <summary>Lo que tiene para hacer (${p.paraHoy.length + p.porContactar.length} para hoy${p.proximos.length ? `, ${p.proximos.length} agendado${p.proximos.length > 1 ? 's' : ''} más adelante` : ''})</summary>
      <ul class="lista-sup">${pendientes.join('')}</ul>
    </details>
  </section>`;
}

export default function vistaEquipo(cont) {
  const dibujar = () => {
    const gente = seguidosPor(app.usuario.userId);
    if (filtro.quien !== 'todos' && !gente.some(m => m.user_id === filtro.quien)) filtro.quien = 'todos';
    const resumen = gente.map(m => ({ m, t: hechoPor(m.user_id, desdeDias(filtro.dias)).totales }));
    const visibles = filtro.quien === 'todos' ? gente : gente.filter(m => m.user_id === filtro.quien);
    cont.innerHTML = `<h1>Equipo</h1>
      <p class="chico">Qué hizo cada persona, día por día: contactos (con lo que se habló), clientes y autos que cargó y ventas.
        Te avisamos cuando anotan un contacto. A quién ve cada uno lo elige un administrador en <b>Usuarios</b>.</p>
      ${gente.length ? `
      <div class="filtros">
        <select id="eq-periodo" aria-label="Período">${Object.entries(PERIODOS).map(([k, t]) => `<option value="${k}" ${Number(k) === filtro.dias ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <select id="eq-quien" aria-label="Persona"><option value="todos">Todas las personas</option>
          ${gente.map(m => `<option value="${esc(m.user_id)}" ${m.user_id === filtro.quien ? 'selected' : ''}>${esc(nombreMiembro(m.user_id))}</option>`).join('')}</select>
      </div>
      <div class="tabla-cont"><table class="tabla tabla-equipo">
        <thead><tr><th>Persona</th><th>Contactos</th><th>Clientes nuevos</th><th>Autos cargados</th><th>Ventas</th></tr></thead>
        <tbody>${resumen.map(({ m, t }) => `<tr data-quien="${esc(m.user_id)}" class="${m.user_id === filtro.quien ? 'elegida' : ''}">
          <td data-e="Persona"><b>${esc(nombreMiembro(m.user_id))}</b></td>
          <td data-e="Contactos">${t.contactos}</td><td data-e="Clientes nuevos">${t.clientes}</td>
          <td data-e="Autos cargados">${t.autos}</td><td data-e="Ventas">${t.ventas}</td></tr>`).join('')}</tbody>
      </table></div>
      ${visibles.map(persona).join('')}`
    : '<p class="vacio">Todavía no hay otras personas activas en el CRM.</p>'}`;
    cont.querySelector('#eq-periodo')?.addEventListener('change', e => { filtro.dias = Number(e.target.value); dibujar(); });
    cont.querySelector('#eq-quien')?.addEventListener('change', e => { filtro.quien = e.target.value; dibujar(); });
    cont.querySelector('.tabla-equipo')?.addEventListener('click', e => {
      const fila = e.target.closest('[data-quien]');
      if (!fila) return;
      filtro.quien = filtro.quien === fila.dataset.quien ? 'todos' : fila.dataset.quien;
      dibujar();
    });
  };
  dibujar();
  return { actualizar: () => redibujarSiLibre(cont, dibujar) };
}
