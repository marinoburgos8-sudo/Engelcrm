import { filas, porId } from '../datos.js';
import { esc, fmtFecha, diasHasta, hoy, copiar, aviso, horaArgentina, ZONA } from '../util.js';
import { agendaDe, queBusca, cuandoContactar } from '../agenda.js';
import { verCliente } from '../seguimiento.js';
import {
  etiquetaHTML, enStockPropio, ventaActivaDe, resumenDocs, linkCatalogo, esOferente,
} from '../negocio.js';
import { oportunidadesNuevasDe } from '../avisos-oportunidades.js';
import { filtroVisibles, MEDIOS } from '../contactos.js';
import { app } from '../estado-app.js';
import { icono } from '../iconos.js';
import { nuevoVehiculo } from './vehiculos.js';
import { nuevoInteresado } from './interesados.js';

const TIPOS_TAREA = {
  vencida: { texto: 'Entrega vencida', clase: 'rojo' },
  entrega: { texto: 'Entrega próxima', clase: 'neutro' },
  despublicar: { texto: 'Pausar aviso', clase: 'naranja' },
  papeles: { texto: 'Papeles', clase: 'neutro' },
};

function saludo() {
  const h = horaArgentina();
  return h < 13 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
}

let verTodos = false;

// En que grupo cae cada fecha
function grupo(fecha) {
  const d = diasHasta(fecha);
  if (d < 0) return { clave: 'vencido', texto: 'Atrasados' };
  if (d === 0) return { clave: 'hoy', texto: 'Hoy' };
  return { clave: 'futuro', texto: 'Próximos días' };
}

// Un cuadradito por cliente: quien es, que busca, en que quedo la charla, cuantos autos tiene y cuando le toca
function cuadradito(f) {
  const i = f.persona;
  const vende = esOferente(i);
  const n = f.coincidencias;
  const clave = grupo(f.fecha).clave;
  const cuando = clave === 'vencido' ? `Era el ${fmtFecha(f.fecha).slice(0, 5)}` : clave === 'hoy' ? (f.motivo === 'oportunidad' ? 'Nuevo' : 'Hoy') : cuandoContactar(f.fecha).texto;
  const ultima = f.ultimo ? (f.ultimo.nota ? `“${f.ultimo.nota}”` : `Hablaron el ${fmtFecha(f.ultimo.fecha).slice(0, 5)} por ${MEDIOS[f.ultimo.medio] || f.ultimo.medio}`) : 'Todavía no le habló nadie';
  const dueno = verTodos && i.vendedor_id ? filas('miembros').find(m => m.user_id === i.vendedor_id) : null;
  return `<li><button type="button" class="cliente ${clave}" data-cliente="${esc(i.id)}" data-cuando="${clave}">
    <span class="cliente-nombre">${esc(i.nombre || 'Sin nombre')}</span>
    <span class="cliente-busca">${esc(queBusca(i))}</span>
    <span class="cliente-ultima">${esc(ultima)}</span>
    ${dueno ? `<span class="cliente-ultima">Lo atiende ${esc(dueno.nombre || dueno.email)}</span>` : ''}
    <span class="cliente-pie"><span class="cliente-n ${n ? '' : 'sin'}">${n ? `${n} ${vende ? 'comprador' : 'auto'}${n === 1 ? '' : vende ? 'es' : 's'}` : `Ver si sigue ${vende ? 'vendiendo' : 'buscando'}`}</span>
      <span class="cliente-cuando">${esc(cuando)}</span></span>
  </button></li>`;
}

const POR_GRUPO = 12;
const expandidos = new Set(); // grupos con "mostrar todos"
// Que grupos quedan abiertos o cerrados (lo elige cada uno; se recuerda en este navegador)
function gruposGuardados() {
  try { return JSON.parse(localStorage.getItem('engel-agenda-grupos')) || {}; } catch { return {}; }
}
function guardarGrupo(clave, abierto) {
  const g = gruposGuardados();
  g[clave] = abierto;
  try { localStorage.setItem('engel-agenda-grupos', JSON.stringify(g)); } catch { /* sin almacenamiento */ }
}

// Lo mas cercano primero, en tres grupos que se abren y se cierran. Si hay muchos atrasados
// ese grupo arranca cerrado, para que se vea enseguida a quien contactar hoy.
function listaAgenda(filasAg) {
  const grupos = [];
  for (const f of filasAg) {
    const g = grupo(f.fecha);
    if (grupos.at(-1)?.clave !== g.clave) grupos.push({ ...g, filas: [] });
    grupos.at(-1).filas.push(f);
  }
  const guardados = gruposGuardados();
  return grupos.map(g => {
    const abierto = guardados[g.clave] ?? !(g.clave === 'vencido' && g.filas.length > 8);
    const visibles = expandidos.has(g.clave) ? g.filas : g.filas.slice(0, POR_GRUPO);
    const resto = g.filas.length - visibles.length;
    return `<details class="agenda-bloque ${g.clave}" data-grupo="${g.clave}" ${abierto ? 'open' : ''}>
      <summary class="agenda-grupo ${g.clave}"><span class="agenda-flecha" aria-hidden="true"></span>${g.texto}<span class="agenda-cuenta">${g.filas.length}</span></summary>
      <ul class="clientes">${visibles.map(cuadradito).join('')}</ul>
      ${resto ? `<button class="btn btn-chico agenda-mas" data-mas="${g.clave}">Mostrar ${resto} más</button>` : ''}
    </details>`;
  }).join('');
}

export default function panel(cont) {
  const dibujar = () => {
    const activas = filas('ventas').filter(s => s.estado === 'en_proceso' || s.estado === 'lista');
    const stock = filas('vehiculos').filter(enStockPropio);
    const publicados = stock.filter(v => v.publicado);
    const interesados = filas('interesados').filter(filtroVisibles().visible);
    const nuevas = oportunidadesNuevasDe(app.usuario.userId);
    const auto = s => porId('vehiculos', s.vehiculo_id);

    // A quien contactar: lo mas cercano primero (los vencidos arriba de todo)
    const agenda = agendaDe(app.usuario.userId, { todos: app.esAdmin && verTodos });
    const paraHoy = agenda.filter(f => f.fecha <= hoy()).length;
    // El resto de los pendientes (entregas, avisos, papeles), ordenado por prioridad
    const tareas = [
      ...activas.filter(s => s.fecha_entrega && diasHasta(s.fecha_entrega) < 0).map(s => ({
        tipo: 'vencida', href: `#/venta/${s.id}`, titulo: etiquetaHTML(auto(s)),
        detalle: `${esc(s.cliente_nombre || 'Sin cliente')} · era el ${fmtFecha(s.fecha_entrega)}` })),
      ...activas.filter(s => s.fecha_entrega && diasHasta(s.fecha_entrega) >= 0 && diasHasta(s.fecha_entrega) <= 7).map(s => ({
        tipo: 'entrega', href: `#/venta/${s.id}`, titulo: etiquetaHTML(auto(s)),
        detalle: `${esc(s.cliente_nombre || 'Sin cliente')} · ${diasHasta(s.fecha_entrega) === 0 ? 'hoy' : fmtFecha(s.fecha_entrega)}` })),
      ...filas('vehiculos').filter(v => ventaActivaDe(v.id) && (v.ml_estado === 'publicado' || v.mp_estado === 'publicado')).map(v => ({
        tipo: 'despublicar', href: `#/vehiculo/${v.id}/publicar`, titulo: etiquetaHTML(v),
        detalle: `Vendido: pausar en ${[v.ml_estado === 'publicado' && 'MercadoLibre', v.mp_estado === 'publicado' && 'Marketplace'].filter(Boolean).join(' y ')}` })),
      ...activas.map(s => ({ s, r: resumenDocs(s.vehiculo_id) })).filter(x => !x.r.completo).map(x => ({
        tipo: 'papeles', href: `#/venta/${x.s.id}`, titulo: etiquetaHTML(auto(x.s)),
        detalle: `${x.r.ok} de ${x.r.total} papeles listos · ${esc(x.s.cliente_nombre || 'Sin cliente')}` })),
    ];

    const fecha = new Date().toLocaleDateString('es-AR', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' });
    const stat = (href, n, etiqueta, ayuda) => `<a class="stat" href="${href}"><span class="stat-etiqueta">${etiqueta}</span>
      <span class="stat-numero">${n}</span><span class="stat-ayuda">${ayuda}</span></a>`;

    cont.innerHTML = `
      <header class="encabezado-pagina">
        <div>
          <p class="sobretitulo">${esc(fecha.charAt(0).toUpperCase() + fecha.slice(1))}</p>
          <h1>${saludo()}${app.miembro?.nombre ? `, ${esc(app.miembro.nombre.split(' ')[0])}` : ''}</h1>
        </div>
      </header>

      <section class="tarjeta" id="agenda">
        <div class="tarjeta-cabecera agenda-cab">
          <h2>${verTodos && app.esAdmin ? 'Clientes para contactar' : 'Mis clientes para contactar'}</h2>
          <div class="acciones">
            ${paraHoy ? `<span class="chico">${paraHoy} para hoy</span>` : ''}
            ${app.esAdmin ? `<select id="agenda-quien" aria-label="De quién">
              <option value="mios">Míos y sin asignar</option><option value="todos" ${verTodos ? 'selected' : ''}>De todo el equipo</option></select>` : ''}
          </div>
        </div>
        ${agenda.length ? `<div class="agenda">${listaAgenda(agenda)}</div>`
          : `<div class="vacio-ok">${icono('ok')}<p><b>Nadie para contactar</b><br><span class="chico">Ni hoy ni en los próximos 7 días.</span></p></div>`}
      </section>

      <section class="stats" aria-label="Resumen">
        ${stat('#/vehiculos/stock', stock.length, 'En stock', `${publicados.length} en el catálogo`)}
        ${stat('#/ventas/activas', activas.length, 'Ventas en curso', `${tareas.filter(t => t.tipo === 'vencida').length} con entrega vencida`)}
        ${stat('#/oportunidades/nueva/mias', nuevas.length, 'Oportunidades nuevas', 'para contactar')}
        ${stat('#/interesados/activos', interesados.length, 'Interesados activos', `${paraHoy} para contactar hoy`)}
      </section>

      <div class="panel-grilla">
        <div class="panel-principal">
        <section class="tarjeta tarjeta-lista">
          <div class="tarjeta-cabecera">
            <h2>Para hacer</h2>
            ${tareas.length ? `<span class="chico">${tareas.length} pendiente${tareas.length === 1 ? '' : 's'}</span>` : ''}
          </div>
          ${tareas.length ? `<ul class="tareas">${tareas.slice(0, 14).map(t => `<li>
              <a class="tarea" href="${t.href}">
                <span class="etiqueta etiqueta-${TIPOS_TAREA[t.tipo].clase}">${TIPOS_TAREA[t.tipo].texto}</span>
                <span class="tarea-texto"><span class="tarea-titulo">${t.titulo}</span><span class="tarea-detalle">${t.detalle}</span></span>
                <span class="tarea-flecha">${icono('derecha')}</span>
              </a></li>`).join('')}</ul>
            ${tareas.length > 14 ? `<p class="chico pie-lista">y ${tareas.length - 14} más</p>` : ''}`
            : `<div class="vacio-ok">${icono('ok')}<p><b>Todo al día</b><br><span class="chico">No hay entregas, avisos ni papeles pendientes.</span></p></div>`}
        </section>
        </div>

        <aside class="panel-lateral">
          <section class="tarjeta">
            <h2>Accesos rápidos</h2>
            <div class="rapidos">
              <button class="rapido" id="r-auto">${icono('auto')}<span>Cargar vehículo</span></button>
              <a class="rapido" href="#/venta/nueva">${icono('ventas')}<span>Nueva venta</span></a>
              <button class="rapido" id="r-interesado">${icono('interesados')}<span>Nuevo interesado</span></button>
            </div>
          </section>
          <section class="tarjeta">
            <h2>Catálogo para clientes</h2>
            <p class="chico">${publicados.length} vehículo${publicados.length === 1 ? '' : 's'} visible${publicados.length === 1 ? '' : 's'}. Mandá este link por WhatsApp.</p>
            <div class="link-copiar"><span>${esc(linkCatalogo().replace(/^https?:\/\//, ''))}</span></div>
            <div class="acciones">
              <button class="btn btn-primario btn-chico" id="copiar-cat">Copiar link</button>
              <a class="btn btn-chico" href="${esc(linkCatalogo())}" target="_blank" rel="noopener">Ver catálogo</a>
            </div>
          </section>
        </aside>
      </div>`;
    cont.querySelector('#copiar-cat').onclick = async () => {
      if (await copiar(linkCatalogo())) aviso('Link copiado. Pegalo en WhatsApp para mandarlo.');
    };
    cont.querySelector('#agenda')?.addEventListener('toggle', e => {
      if (e.target.matches('details[data-grupo]')) guardarGrupo(e.target.dataset.grupo, e.target.open);
    }, true);
    cont.querySelector('#agenda')?.addEventListener('click', e => {
      const c = e.target.closest('[data-cliente]');
      // El cliente de otro vendedor se abre solo para mirar
      if (c) { const v = porId('interesados', c.dataset.cliente)?.vendedor_id; verCliente(c.dataset.cliente, { soloMirar: Boolean(v && v !== app.usuario.userId) }); return; }
      const mas = e.target.closest('[data-mas]');
      if (mas) { expandidos.add(mas.dataset.mas); dibujar(); }
    });
    cont.querySelector('#agenda-quien')?.addEventListener('change', e => { verTodos = e.target.value === 'todos'; dibujar(); });
    cont.querySelector('#r-auto').onclick = () => nuevoVehiculo();
    cont.querySelector('#r-interesado').onclick = () => nuevoInteresado();
  };
  dibujar();
  return { actualizar: dibujar };
}
