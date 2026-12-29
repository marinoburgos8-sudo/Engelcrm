// Equipo: dia por dia, lo que tiene para hacer cada persona y lo que ya hizo.
// Se puede mirar como lista o como mapa (persona -> cliente -> que hizo con el y en que quedo).
// Al tocar un cliente se ve lo mismo que ve quien lo atiende, solo para mirar.
import { seguidosPor, hechoPor, paraHacer, sinContactar, nombreMiembro } from '../equipo.js';
import { etiquetaHTML, esOferente, textoBusqueda, textoOferta, nombreVehiculo, autoDeOportunidad } from '../negocio.js';
import { ultimoContacto, NO_CONTESTO } from '../contactos.js';
import { fechasDeContacto, coincidenciasDe, queBusca } from '../agenda.js';
import { verCliente } from '../seguimiento.js';
import { redibujarSiLibre } from '../componentes.js';
import { esc, fmtFecha, hoy, sumarDias, diasHasta, DIAS_SEMANA, diaSemana } from '../util.js';
import { app } from '../estado-app.js';

const VISTA = 'engel-equipo-vista'; // lista o mapa: se recuerda en este navegador
const vistaGuardada = () => { try { return localStorage.getItem(VISTA) === 'mapa' ? 'mapa' : 'lista'; } catch { return 'lista'; } };
const filtro = { dia: null, quien: 'todos', vista: vistaGuardada() }; // dia null = hoy
const enteros = new Set(); // personas con el mapa completo ("Mostrar todos")
const abiertos = new Set(); // personas con "sin contactar" desplegado (sigue asi si llegan datos)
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
  const suelto = f.grupo === 'coinciden'; // sin fecha puesta: no esta atrasado
  const d = suelto ? 1 : diasHasta(f.fecha);
  const detalle = [`${vende ? 'Vende' : 'Busca'} ${vende ? textoOferta(i) : textoBusqueda(i)}`,
    n ? (vende ? `hay ${plural(n, 'comprador', 'compradores')}` : plural(n, 'auto que coincide', 'autos que coinciden')) : vende ? 'sin compradores por ahora' : 'sin autos por ahora',
    d < 0 ? `era el ${corta(f.fecha)}` : ''].filter(Boolean).join(' · ');
  const nombre = esc(i.nombre || 'Sin nombre');
  return renglon({ marca: suelto ? 'Sin contactar' : d < 0 ? 'Atrasado' : nombreDia(f.fecha, false), clase: d < 0 ? 'vencido' : d === 0 ? 'hoy' : '', cliente: i,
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

// Los que coinciden y nadie contacto: aparte y cerrado, solo mirando el dia de hoy
function sueltos(m, dia) {
  const s = dia === hoy() ? sinContactar(m.user_id) : [];
  if (!s.length) return '';
  const resto = s.length - POR_PERSONA;
  return `<details class="eq-sueltos" data-sueltos="${esc(m.user_id)}" ${abiertos.has(m.user_id) ? 'open' : ''}><summary>${s.length === 1 ? '1 cliente más con coincidencias, sin contactar' : `${s.length} clientes más con coincidencias, sin contactar`}</summary>
    <ul class="eq-lista">${s.slice(0, POR_PERSONA).map(pendiente).join('')}</ul>${resto > 0 ? `<p class="eq-vacio">Y ${resto} más: están en su Panel.</p>` : ''}</details>`;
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
      <div><h3>${d < 0 ? 'Quedó para hacer' : 'Tiene para hacer'}</h3>${lista(falta.map(pendiente), d < 0 ? 'No quedó nada de ese día.' : `Nada para ${d === 0 ? 'hoy' : 'ese día'}.`)}${sueltos(m, dia)}</div>
      ${d > 0 ? '' : `<div><h3>${d === 0 ? 'Ya hizo' : 'Hizo'}</h3>${lista(hechos.map(e => hecho(e, fechas)), d === 0 ? 'Todavía no hay nada anotado hoy.' : 'No hay nada anotado ese día.')}</div>`}
    </div>
  </section>`;
}

// ---------------------------------------------------------------------
// Mapa: persona -> cliente -> que hizo con el, en que quedo, con que auto siguen y cuando vuelve a hablarle.
// Las coincidencias no se dibujan (serian miles): se ven al tocar el cliente.
// ---------------------------------------------------------------------
const POR_PERSONA = 12;

function ramasDe(hechos, falta) {
  const ramas = new Map();
  const rama = c => { if (!ramas.has(c.id)) ramas.set(c.id, { cliente: c, pendiente: null, eventos: [] }); return ramas.get(c.id); };
  for (const f of falta) rama(f.persona).pendiente = f;
  for (const e of hechos) if (e.cliente) rama(e.cliente).eventos.unshift(e); // en el orden en que paso
  return [...ramas.values()];
}

// Con que se decidio avanzar (autos, o compradores si el cliente vende). Si en la ultima charla no contesto, con nada.
function siguenCon(i) {
  if (ultimoContacto(i.id)?.nota?.startsWith(NO_CONTESTO)) return '';
  const ops = coincidenciasDe(i.id).filter(op => op.estado !== 'nueva');
  const nombres = [...new Set(ops.map(op => (op.oferente?.id === i.id ? op.comprador.nombre || 'Sin nombre' : nombreVehiculo(autoDeOportunidad(op)))))];
  return nombres.length > 3 ? `${nombres.slice(0, 2).join(', ')} y ${nombres.length - 2} más` : nombres.join(', ');
}

// Lo que paso con el cliente ese dia, en orden; si falta contactarlo, tambien lo dice
function resultado({ cliente, pendiente, eventos }, dia, fechas) {
  const charlo = eventos.some(e => e.tipo === 'contacto');
  // Lo que se decidio se muestra en el dia de la ultima charla, no en los anteriores
  const siguen = charlo && ultimoContacto(cliente.id)?.fecha === dia ? siguenCon(cliente) : '';
  const vuelve = fechas.get(cliente.id);
  const lineas = eventos.map(e => {
    const que = e.tipo === 'cliente' ? 'Lo cargó' : e.tipo === 'descarte' ? 'Ya no sigue' : esc(e.medio);
    const tema = e.tipo === 'contacto' && e.sobre && !siguen ? `<small>${esc(e.sobre)}</small>` : '';
    return `<p><b>${que}</b>${e.hora ? ` · ${esc(e.hora)}` : ''}${e.nota ? `<i>“${esc(e.nota)}”</i>` : ''}${tema}</p>`;
  });
  if (siguen) lineas.push(`<p class="mapa-siguen">Siguen con <b>${esc(siguen)}</b></p>`);
  if (charlo && vuelve && vuelve > hoy()) lineas.push(`<p>Vuelve a hablarle el <b>${corta(vuelve)}</b></p>`);
  if (pendiente) {
    const d = diasHasta(pendiente.fecha);
    lineas.push(`<p class="mapa-falta"><b>${diasHasta(dia) < 0 ? 'Quedó sin contactar' : 'Falta contactarlo'}</b>${d < 0 && diasHasta(dia) === 0 ? ` · era el ${corta(pendiente.fecha)}` : ''}</p>`);
  }
  return `<div class="mapa-paso">${lineas.join('')}</div>`;
}

function mapaPersona(m, dia, fechas) {
  const hechos = hechoPor(m.user_id, dia);
  const falta = paraHacer(m.user_id, dia);
  const ramas = ramasDe(hechos, falta);
  const visibles = enteros.has(m.user_id) ? ramas : ramas.slice(0, POR_PERSONA);
  const otras = hechos.filter(e => !e.cliente && ['auto', 'autos', 'venta'].includes(e.tipo)).length;
  const nombre = nombreMiembro(m.user_id);
  const d = diasHasta(dia);
  const cliente = i => {
    const n = coincidenciasDe(i.id).length;
    const que = esOferente(i) ? plural(n, 'comprador', 'compradores') : plural(n, 'auto', 'autos');
    return `<button type="button" class="mapa-cliente" data-cliente="${esc(i.id)}" title="Ver el cliente y sus coincidencias">
      <b>${esc(i.nombre || 'Sin nombre')}</b><small>${esc(queBusca(i))}</small>
      <small class="${n ? 'mapa-pie' : ''}">${n ? `Ver ${que}` : 'Sin coincidencias por ahora'}</small></button>`;
  };
  return `<section class="tarjeta act-persona mapa" data-persona="${esc(m.user_id)}">
    <div class="mapa-persona"><span class="act-avatar">${esc(iniciales(nombre) || '?')}</span><h2>${esc(nombre)}</h2>
      <span class="act-resumen">${falta.length} ${d < 0 ? 'sin hacer' : 'para hacer'}${d <= 0 ? ` · ${plural(hechos.length, 'hecho', 'hechos')}` : ''}</span></div>
    ${ramas.length ? `<ul class="mapa-ramas">${visibles.map(r => `<li class="${r.pendiente ? (r.pendiente.fecha < hoy() ? 'falta vencido' : 'falta') : 'hecho'}">${cliente(r.cliente)}<span class="mapa-flecha" aria-hidden="true"></span>${resultado(r, dia, fechas)}</li>`).join('')}</ul>`
      : `<p class="eq-vacio">${d < 0 ? 'No hay clientes anotados ese día.' : `Sin clientes para ${d === 0 ? 'hoy' : 'ese día'}.`}</p>`}
    ${ramas.length > visibles.length || otras ? `<p class="mapa-mas">${ramas.length > visibles.length ? `<button type="button" class="btn btn-chico" data-todos="${esc(m.user_id)}">Mostrar ${ramas.length - visibles.length} clientes más</button>` : ''}
      ${otras ? `<small>Además cargó autos o ventas: se ven en Lista.</small>` : ''}</p>` : ''}
    ${sueltos(m, dia)}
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
        <div class="eq-derecha">
        <div class="eq-vista" role="group" aria-label="Cómo verlo">${[['lista', 'Lista'], ['mapa', 'Mapa']].map(([k, t]) =>
      `<button type="button" data-vista="${k}" aria-pressed="${filtro.vista === k}">${t}</button>`).join('')}</div>
        ${gente.length > 1 ? `<select id="eq-quien" aria-label="Persona"><option value="todos">Todas las personas</option>
          ${gente.map(m => `<option value="${esc(m.user_id)}" ${m.user_id === filtro.quien ? 'selected' : ''}>${esc(nombreMiembro(m.user_id))}</option>`).join('')}</select>` : ''}
        </div>
      </div>
      ${filtro.vista === 'mapa' ? `<p class="mapa-leyenda"><span class="hecho">Lo que hizo</span><span class="falta">Lo que falta</span></p>` : ''}
      ${visibles.map(m => (filtro.vista === 'mapa' ? mapaPersona : persona)(m, dia, fechas)).join('')}`
    : '<p class="vacio">Todavía no hay otras personas activas en el CRM.</p>'}`;
    cont.querySelector('#eq-quien')?.addEventListener('change', e => { filtro.quien = e.target.value; dibujar(); });
    for (const d of cont.querySelectorAll('[data-sueltos]')) d.ontoggle = () => { if (d.isConnected) abiertos[d.open ? 'add' : 'delete'](d.dataset.sueltos); };
    for (const el of cont.children) {
      el.addEventListener('click', e => {
        const c = e.target.closest('[data-cliente]');
        if (c) { verCliente(c.dataset.cliente, { soloMirar: true }); return; }
        const vista = e.target.closest('[data-vista]');
        if (vista) {
          filtro.vista = vista.dataset.vista;
          try { localStorage.setItem(VISTA, filtro.vista); } catch { /* sin almacenamiento */ }
          dibujar();
          cont.querySelector(`[data-vista=${filtro.vista}]`)?.focus();
          return;
        }
        const todos = e.target.closest('[data-todos]');
        if (todos) { enteros.add(todos.dataset.todos); dibujar(); return; }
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
