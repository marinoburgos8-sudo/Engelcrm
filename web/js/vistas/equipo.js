// Equipo: dia por dia, lo que tiene para hacer cada persona y lo que ya hizo.
// Al tocar un cliente se ve lo mismo que ve quien lo atiende, solo para mirar.
import { seguidosPor, hechoPor, paraHacer, nombreMiembro } from '../equipo.js';
import { etiquetaHTML, esOferente, textoBusqueda, textoOferta } from '../negocio.js';
import { fechasDeContacto } from '../agenda.js';
import { verCliente } from '../seguimiento.js';
import { redibujarSiLibre } from '../componentes.js';
import { esc, fmtFecha, hoy, sumarDias, diasHasta, DIAS_SEMANA, diaSemana } from '../util.js';
import { app } from '../estado-app.js';

const filtro = { dia: null, quien: 'todos' }; // dia null = hoy
const iniciales = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()).join('');
const corta = f => fmtFecha(f).slice(0, 5);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function nombreDia(f, conFecha = true) {
  const d = diasHasta(f);
  const t = { 0: 'Hoy', 1: 'Mañana', '-1': 'Ayer' }[d];
  if (!conFecha) return t || `${DIAS_SEMANA[diaSemana(f)].slice(0, 3)} ${corta(f)}`;
  const dia = DIAS_SEMANA[diaSemana(f)];
  return t ? `${t}, ${dia} ${corta(f)}` : `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${corta(f)}`;
}

// Un renglon: cuando, que y el detalle. Si es de un cliente, se toca para verlo.
function renglon({ marca, clase = '', titulo, detalle, cliente = null, hecho = false }) {
  const dentro = `<span class="eq-marca ${clase}">${esc(marca)}</span><span class="eq-que">${titulo}</span><small>${detalle}</small>`;
  return `<li>${cliente ? `<button type="button" class="eq-item ${hecho ? 'hecho' : ''}" data-cliente="${esc(cliente.id)}" title="Ver el cliente y sus autos">${dentro}</button>`
    : `<div class="eq-item ${hecho ? 'hecho' : ''}">${dentro}</div>`}</li>`;
}

function pendiente(f) {
  const i = f.persona;
  const n = f.coincidencias;
  const vende = esOferente(i);
  const d = diasHasta(f.fecha);
  const detalle = [`${vende ? 'Vende' : 'Busca'} ${vende ? textoOferta(i) : textoBusqueda(i)}`,
    n ? (vende ? `hay ${plural(n, 'comprador', 'compradores')}` : plural(n, 'auto que coincide', 'autos que coinciden')) : vende ? 'sin compradores por ahora' : 'sin autos por ahora',
    d < 0 ? `era el ${corta(f.fecha)}` : ''].filter(Boolean).join(' · ');
  const nombre = esc(i.nombre || 'Sin nombre');
  return renglon({ marca: d < 0 ? 'Atrasado' : nombreDia(f.fecha, false), clase: d < 0 ? 'vencido' : d === 0 ? 'hoy' : '', cliente: i,
    titulo: n ? `Contactar a ${nombre}` : `Preguntarle a ${nombre} si sigue ${vende ? 'vendiendo' : 'buscando'}`, detalle: esc(detalle) });
}

function hecho(e, fechas) {
  const marca = e.hora || 'Hecho';
  const cliente = e.cliente ? esc(e.cliente.nombre || 'Sin nombre') : 'un cliente borrado';
  switch (e.tipo) {
    case 'contacto': {
      const vuelve = e.cliente && fechas.get(e.cliente.id);
      return renglon({ marca, hecho: true, cliente: e.cliente, titulo: `Contactó a ${cliente}`, detalle: [`${esc(e.medio)}${e.sobre ? `, ${esc(e.sobre)}` : ''}`,
        e.nota ? `<i>“${esc(e.nota)}”</i>` : '', vuelve && vuelve > hoy() ? `vuelve a hablarle el ${corta(vuelve)}` : ''].filter(Boolean).join(' · ') });
    }
    case 'descarte': return renglon({ marca, hecho: true, cliente: e.cliente, titulo: `${cliente} ya no sigue`, detalle: e.nota ? `<i>“${esc(e.nota)}”</i>` : 'Salió de Interesados' });
    case 'cliente': return renglon({ marca, hecho: true, cliente: e.cliente, titulo: `Cargó a ${cliente}`, detalle: esc(e.sobre) });
    case 'auto': return renglon({ marca, hecho: true, titulo: 'Cargó un auto', detalle: `<a href="#/vehiculo/${esc(e.auto.id)}">${etiquetaHTML(e.auto)}</a>` });
    case 'autos': return renglon({ marca, hecho: true, titulo: `Cargó ${e.cantidad} autos`, detalle: 'Juntos, desde un archivo o un listado' });
    case 'venta': return renglon({ marca, hecho: true, titulo: 'Registró una venta', detalle: `<a href="#/venta/${esc(e.venta.id)}">${esc(e.texto)}</a>` });
    default: return '';
  }
}

function persona(m, dia, fechas) {
  const hechos = hechoPor(m.user_id, dia);
  const falta = paraHacer(m.user_id, dia);
  const nombre = nombreMiembro(m.user_id);
  const d = diasHasta(dia);
  const lista = (items, vacio) => (items.length ? `<ul class="eq-lista">${items.join('')}</ul>` : `<p class="eq-vacio">${vacio}</p>`);
  return `<section class="tarjeta act-persona" data-persona="${esc(m.user_id)}">
    <div class="act-cab"><span class="act-avatar">${esc(iniciales(nombre) || '?')}</span><h2>${esc(nombre)}</h2>
      <span class="act-resumen">${falta.length} ${d < 0 ? 'sin hacer' : 'para hacer'}${d <= 0 ? ` · ${plural(hechos.length, 'hecho', 'hechos')}` : ''}</span></div>
    <div class="eq-cols ${d > 0 ? 'una' : ''}">
      <div><h3>${d < 0 ? 'Quedó para hacer' : 'Tiene para hacer'}</h3>${lista(falta.map(pendiente), d < 0 ? 'No quedó nada de ese día.' : `Nada para ${d === 0 ? 'hoy' : 'ese día'}.`)}</div>
      ${d > 0 ? '' : `<div><h3>${d === 0 ? 'Ya hizo' : 'Hizo'}</h3>${lista(hechos.map(e => hecho(e, fechas)), d === 0 ? 'Todavía no hay nada anotado hoy.' : 'No hay nada anotado ese día.')}</div>`}
    </div>
  </section>`;
}

export default function vistaEquipo(cont) {
  const dibujar = () => {
    const gente = seguidosPor(app.usuario.userId);
    if (filtro.quien !== 'todos' && !gente.some(m => m.user_id === filtro.quien)) filtro.quien = 'todos';
    const visibles = filtro.quien === 'todos' ? gente : gente.filter(m => m.user_id === filtro.quien);
    const dia = filtro.dia || hoy();
    const fechas = fechasDeContacto();
    cont.innerHTML = `<h1>Equipo</h1>
      <p class="chico">Qué tiene para hacer cada uno y qué hizo, día por día. Tocá un cliente para ver con qué autos coincide y en qué quedó la charla.</p>
      ${gente.length ? `
      <div class="eq-barra">
        <div class="eq-dia">
          <button class="btn btn-chico" data-mover="-1">‹ ${esc(nombreDia(sumarDias(dia, -1), false))}</button>
          <b>${esc(nombreDia(dia))}</b>
          <button class="btn btn-chico" data-mover="1">${esc(nombreDia(sumarDias(dia, 1), false))} ›</button>
          ${Math.abs(diasHasta(dia)) > 1 ? '<button class="btn btn-chico" data-mover="0">Ir a hoy</button>' : ''}
        </div>
        ${gente.length > 1 ? `<select id="eq-quien" aria-label="Persona"><option value="todos">Todas las personas</option>
          ${gente.map(m => `<option value="${esc(m.user_id)}" ${m.user_id === filtro.quien ? 'selected' : ''}>${esc(nombreMiembro(m.user_id))}</option>`).join('')}</select>` : ''}
      </div>
      ${visibles.map(m => persona(m, dia, fechas)).join('')}`
    : '<p class="vacio">Todavía no hay otras personas activas en el CRM.</p>'}`;
    cont.querySelector('#eq-quien')?.addEventListener('change', e => { filtro.quien = e.target.value; dibujar(); });
    for (const el of cont.children) {
      el.addEventListener('click', e => {
        const c = e.target.closest('[data-cliente]');
        if (c) { verCliente(c.dataset.cliente, { soloMirar: true }); return; }
        const mover = e.target.closest('[data-mover]');
        if (!mover) return;
        const nuevo = Number(mover.dataset.mover) ? sumarDias(dia, Number(mover.dataset.mover)) : hoy();
        filtro.dia = nuevo === hoy() ? null : nuevo;
        dibujar();
      });
    }
  };
  dibujar();
  return { actualizar: () => redibujarSiLibre(cont, dibujar) };
}
