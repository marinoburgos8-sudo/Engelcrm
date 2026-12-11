import { filas, porId } from '../datos.js';
import { esc, fmtFecha, diasHasta, hoy, copiar, aviso } from '../util.js';
import {
  etiquetaHTML, enStockPropio, ventaActivaDe, resumenDocs, textoBusqueda, textoOferta, linkCatalogo,
  esOferente, autoDeOportunidad, nombreVehiculo,
} from '../negocio.js';
import { oportunidadesNuevasDe } from '../avisos-oportunidades.js';
import { filtroVisibles } from '../contactos.js';
import { app } from '../estado-app.js';
import { icono } from '../iconos.js';
import { nuevoVehiculo } from './vehiculos.js';
import { nuevoInteresado } from './interesados.js';

const TIPOS_TAREA = {
  vencida: { texto: 'Entrega vencida', clase: 'rojo' },
  oportunidad: { texto: 'Oportunidad', clase: 'verde' },
  contactar: { texto: 'Contactar hoy', clase: 'azul' },
  entrega: { texto: 'Entrega próxima', clase: 'neutro' },
  despublicar: { texto: 'Pausar aviso', clase: 'naranja' },
  papeles: { texto: 'Papeles', clase: 'neutro' },
};

function saludo() {
  const h = new Date().getHours();
  return h < 13 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
}

export default function panel(cont) {
  const dibujar = () => {
    const activas = filas('ventas').filter(s => s.estado === 'en_proceso' || s.estado === 'lista');
    const stock = filas('vehiculos').filter(enStockPropio);
    const publicados = stock.filter(v => v.publicado);
    const interesados = filas('interesados').filter(filtroVisibles().visible);
    const nuevas = oportunidadesNuevasDe(app.usuario.userId);
    const auto = s => porId('vehiculos', s.vehiculo_id);

    // Una sola lista de pendientes, ordenada por prioridad
    const tareas = [
      ...activas.filter(s => s.fecha_entrega && diasHasta(s.fecha_entrega) < 0).map(s => ({
        tipo: 'vencida', href: `#/venta/${s.id}`, titulo: etiquetaHTML(auto(s)),
        detalle: `${esc(s.cliente_nombre || 'Sin cliente')} · era el ${fmtFecha(s.fecha_entrega)}` })),
      ...nuevas.map(op => ({
        tipo: 'oportunidad', href: `#/interesado/${op.comprador.id}`,
        titulo: `${esc(op.comprador.nombre || 'Un cliente')} busca ${op.vehiculo ? etiquetaHTML(op.vehiculo) : esc(nombreVehiculo(autoDeOportunidad(op)))}`,
        detalle: op.oferente ? `Lo vende ${esc(op.oferente.nombre || 'un particular')}` : op.vehiculo.tenencia === 'consigna' ? 'En consigna' : 'En stock' })),
      ...interesados.filter(i => i.proximo_contacto && i.proximo_contacto <= hoy()).map(i => ({
        tipo: 'contactar', href: `#/interesado/${i.id}`, titulo: esc(i.nombre || 'Sin nombre'),
        detalle: esc(esOferente(i) ? `Vende: ${textoOferta(i)}` : `Busca: ${textoBusqueda(i)}`) })),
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

    const fecha = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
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
        ${stat('#/interesados/activos', interesados.length, 'Interesados activos', `${tareas.filter(t => t.tipo === 'contactar').length} para contactar hoy`)}
      </section>

      <div class="panel-grilla">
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
            : `<div class="vacio-ok">${icono('ok')}<p><b>Todo al día</b><br><span class="chico">No hay entregas, contactos ni papeles pendientes.</span></p></div>`}
        </section>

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
    cont.querySelector('#r-auto').onclick = () => nuevoVehiculo();
    cont.querySelector('#r-interesado').onclick = () => nuevoInteresado();
  };
  dibujar();
  return { actualizar: dibujar };
}
