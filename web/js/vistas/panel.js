import { filas, porId } from '../datos.js';
import { esc, fmtFecha, diasHasta, hoy, copiar, aviso, linkWhatsApp, DIAS_SEMANA, diaSemana, horaArgentina, ZONA } from '../util.js';
import { agendaDe, queBusca } from '../agenda.js';
import {
  etiquetaHTML, enStockPropio, ventaActivaDe, resumenDocs, linkCatalogo, nombreVehiculo,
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

// En que grupo cae cada fecha: atrasados, hoy, mañana o el dia
function grupo(fecha) {
  const d = diasHasta(fecha);
  if (d < 0) return { clave: 'vencido', texto: 'Atrasados' };
  if (d === 0) return { clave: 'hoy', texto: 'Hoy' };
  if (d === 1) return { clave: 'manana', texto: 'Mañana' };
  const dia = DIAS_SEMANA[diaSemana(fecha)];
  return { clave: 'futuro', texto: `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${fmtFecha(fecha).slice(0, 5)}` };
}

// La razon, en una frase: por que hay que escribirle
function porQue(f) {
  const a = f.autos[0];
  const atrasado = diasHasta(f.fecha) < 0 ? ` Había que escribirle el ${fmtFecha(f.fecha).slice(0, 5)}.` : '';
  if (a?.nueva && a.comoVende) return `Hay un cliente que busca un auto como el que vende.${atrasado}`;
  if (a?.nueva && a.vehiculo) return `Tenemos en stock un auto que le sirve.${atrasado}`;
  if (a?.nueva) return `Un particular vende un auto que le sirve.${atrasado}`;
  if (a) return `Quedaron en volver a hablar por este auto.${atrasado}`;
  return `Quedaron en volver a hablar.${atrasado}`;
}

function autoHTML(a) {
  const nombre = a.vehiculo ? `<a href="#/vehiculo/${esc(a.vehiculo.id)}">${etiquetaHTML(a.vehiculo)}</a>` : `<b>${esc(nombreVehiculo(a.auto))}</b>`;
  return `<span class="agenda-auto-nombre">${a.comoVende ? 'Su auto: ' : ''}${nombre}</span>${a.nueva ? ' <span class="etiqueta etiqueta-verde">oportunidad nueva</span>' : ''}`;
}

function filaAgenda(f) {
  const i = f.persona;
  const a = f.autos[0];
  const sobre = a ? (a.comoVende ? `Comprador para su ${nombreVehiculo(a.auto)}` : nombreVehiculo(a.auto)) : '';
  const ultimo = f.ultimo
    ? `Última charla: ${esc(fmtFecha(f.ultimo.fecha).slice(0, 5))} por ${esc(MEDIOS[f.ultimo.medio] || f.ultimo.medio)}${f.ultimo.nota ? ` — “${esc(f.ultimo.nota)}”` : ''}`
    : 'Todavía no le escribió nadie.';
  return `<li class="agenda-fila" data-cuando="${grupo(f.fecha).clave}">
    <div class="agenda-info">
      <div class="agenda-quien">
        <a class="agenda-nombre" href="#/interesado/${esc(i.id)}">${esc(i.nombre || 'Sin nombre')}</a>
        ${i.telefono ? `<span class="agenda-tel">${esc(i.telefono)}</span>` : '<span class="naranja chico">sin teléfono</span>'}
      </div>
      <p class="agenda-porque">${esc(porQue(f))}</p>
      <div class="agenda-auto">${a ? `${autoHTML(a)}${f.autos.length > 1 ? ` <span class="chico">y ${f.autos.length - 1} auto${f.autos.length > 2 ? 's' : ''} más</span>` : ''}${a.responsable && !a.comoVende ? `<span class="agenda-resp">Responsable del auto: <b>${esc(a.responsable.nombre)}</b>${a.responsable.id === app.usuario.userId ? ' (vos)' : ''}</span>` : ''}`
        : `<span class="chico">${esc(queBusca(i))}</span>`}</div>
      ${a?.notas ? `<p class="agenda-nota">Nota de la combinación: “${esc(a.notas)}”</p>` : ''}
      <p class="agenda-nota">${ultimo}</p>
    </div>
    ${i.telefono ? `<a class="btn btn-wa btn-chico" data-contacto="${esc(i.id)}" data-sobre="${esc(sobre)}"${a?.clave ? ` data-op-clave="${esc(a.clave)}"` : ''} target="_blank" rel="noopener"
      href="${esc(linkWhatsApp(i.telefono, f.mensaje))}">Escribir por WhatsApp</a>` : ''}
  </li>`;
}

// Agrupada por dia, lo mas cercano primero
const POR_GRUPO = 10;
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

// Agrupada por dia, lo mas cercano primero. Cada grupo se abre y se cierra; si hay muchos
// atrasados ese grupo arranca cerrado, para que se vea enseguida a quien contactar hoy.
function listaAgenda(filasAg) {
  const grupos = [];
  for (const f of filasAg) {
    const g = grupo(f.fecha);
    const id = g.clave === 'futuro' ? `dia-${f.fecha}` : g.clave;
    if (grupos.at(-1)?.id !== id) grupos.push({ ...g, id, filas: [] });
    grupos.at(-1).filas.push(f);
  }
  const guardados = gruposGuardados();
  return grupos.map(g => {
    const abierto = guardados[g.id] ?? !(g.clave === 'vencido' && g.filas.length > 3);
    const visibles = expandidos.has(g.id) ? g.filas : g.filas.slice(0, POR_GRUPO);
    const resto = g.filas.length - visibles.length;
    return `<details class="agenda-bloque ${g.clave}" data-grupo="${esc(g.id)}" ${abierto ? 'open' : ''}>
      <summary class="agenda-grupo ${g.clave}"><span class="agenda-flecha" aria-hidden="true"></span>${esc(g.texto)}<span class="agenda-cuenta">${g.filas.length}</span></summary>
      <ul class="agenda-lista">${visibles.map(filaAgenda).join('')}</ul>
      ${resto ? `<button class="btn btn-chico agenda-mas" data-mas="${esc(g.id)}">Mostrar ${resto} más</button>` : ''}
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

      <section class="stats" aria-label="Resumen">
        ${stat('#/vehiculos/stock', stock.length, 'En stock', `${publicados.length} en el catálogo`)}
        ${stat('#/ventas/activas', activas.length, 'Ventas en curso', `${tareas.filter(t => t.tipo === 'vencida').length} con entrega vencida`)}
        ${stat('#/oportunidades/nueva/mias', nuevas.length, 'Oportunidades nuevas', 'para contactar')}
        ${stat('#/interesados/activos', interesados.length, 'Interesados activos', `${paraHoy} para contactar hoy`)}
      </section>

      <div class="panel-grilla">
        <div class="panel-principal">
        <section class="tarjeta tarjeta-lista" id="agenda">
          <div class="tarjeta-cabecera agenda-cab">
            <h2>A quién contactar</h2>
            <div class="acciones">
              ${paraHoy ? `<span class="chico">${paraHoy} para hoy</span>` : ''}
              ${app.esAdmin ? `<select id="agenda-quien" aria-label="De quién">
                <option value="mios">Míos y sin asignar</option><option value="todos" ${verTodos ? 'selected' : ''}>De todo el equipo</option></select>` : ''}
            </div>
          </div>
          ${agenda.length ? `<div class="agenda">${listaAgenda(agenda)}</div>`
            : `<div class="vacio-ok">${icono('ok')}<p><b>Nadie para contactar</b><br><span class="chico">Ni hoy ni en los próximos 7 días.</span></p></div>`}
        </section>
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
