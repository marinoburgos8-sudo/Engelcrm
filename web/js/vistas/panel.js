import { filas, porId } from '../datos.js';
import { esc, fmtFecha, diasHasta, hoy, copiar, aviso } from '../util.js';
import {
  enStock, etiquetaVehiculo, ventaActivaDe, resumenDocs, interesadoActivo, textoBusqueda, textoOferta, linkCatalogo,
  esOferente, autoDeOportunidad, nombreVehiculo,
} from '../negocio.js';
import { oportunidadesNuevasDe } from '../avisos-oportunidades.js';
import { app } from '../estado-app.js';

export default function panel(cont) {
  const dibujar = () => {
    const ventas = filas('ventas');
    const activas = ventas.filter(s => s.estado === 'en_proceso' || s.estado === 'lista');
    const stock = filas('vehiculos').filter(enStock);
    const publicados = stock.filter(v => v.publicado);
    const interesados = filas('interesados').filter(interesadoActivo);

    const vencidas = activas.filter(s => s.fecha_entrega && diasHasta(s.fecha_entrega) < 0);
    const proximas = activas.filter(s => s.fecha_entrega && diasHasta(s.fecha_entrega) >= 0 && diasHasta(s.fecha_entrega) <= 7);
    const llamar = interesados.filter(i => i.proximo_contacto && i.proximo_contacto <= hoy());
    const nuevas = oportunidadesNuevasDe(app.usuario.userId);
    const despublicar = filas('vehiculos').filter(v => ventaActivaDe(v.id) && (v.ml_estado === 'publicado' || v.mp_estado === 'publicado'));
    const papeles = activas.map(s => ({ s, r: resumenDocs(s.vehiculo_id) })).filter(x => !x.r.completo);

    const linea = (href, texto, extra = '') => `<li><a href="${href}">${texto}</a>${extra}</li>`;
    const nombreVenta = s => `${esc(etiquetaVehiculo(porId('vehiculos', s.vehiculo_id)))} — ${esc(s.cliente_nombre || 'sin cliente')}`;

    cont.innerHTML = `
      <h1>Hola${app.miembro?.nombre ? ', ' + esc(app.miembro.nombre) : ''}</h1>
      <div class="numeros">
        <a class="numero" href="#/vehiculos"><b>${stock.length}</b><span>en stock</span></a>
        <a class="numero" href="#/catalogo"><b>${publicados.length}</b><span>en el catálogo</span></a>
        <a class="numero" href="#/ventas"><b>${activas.length}</b><span>ventas en curso</span></a>
        <a class="numero" href="#/oportunidades"><b>${nuevas.length}</b><span>oportunidades nuevas</span></a>
      </div>

      <div class="tarjeta catalogo-link">
        <div><strong>Link del catálogo para clientes</strong><br><small>${esc(linkCatalogo())}</small></div>
        <div class="acciones">
          <button class="btn" id="copiar-cat">Copiar link</button>
          <a class="btn" href="${esc(linkCatalogo())}" target="_blank" rel="noopener">Ver catálogo</a>
        </div>
      </div>

      <div class="columnas">
        ${bloque('🚨 Entregas vencidas', vencidas.map(s => linea(`#/venta/${s.id}`, nombreVenta(s), ` <span class="rojo">· era el ${fmtFecha(s.fecha_entrega)}</span>`)), 'alerta')}
        ${bloque('📅 Entregas de los próximos 7 días', proximas.map(s => linea(`#/venta/${s.id}`, nombreVenta(s), ` · ${fmtFecha(s.fecha_entrega)}`)))}
        ${bloque('🔔 Oportunidades nuevas para contactar', nuevas.map(op => linea('#/oportunidades',
          `${esc(op.comprador.nombre || 'Un cliente')} ⇄ ${esc(op.vehiculo ? etiquetaVehiculo(op.vehiculo) : nombreVehiculo(autoDeOportunidad(op)))}`,
          op.oferente ? ` · lo vende ${esc(op.oferente.nombre || 'un particular')}` : op.vehiculo.tenencia === 'consigna' ? ' · en consigna' : ' · en stock')), 'bueno')}
        ${bloque('📞 Interesados para contactar hoy', llamar.map(i => linea(`#/interesado/${i.id}`, esc(i.nombre || 'Sin nombre'),
          ` · ${esc(esOferente(i) ? 'vende: ' + textoOferta(i) : textoBusqueda(i))}`)))}
        ${bloque('⏸ Vendidos que siguen publicados', despublicar.map(v => linea(`#/vehiculo/${v.id}/publicar`, esc(etiquetaVehiculo(v)),
          ` · pausar en ${[v.ml_estado === 'publicado' && 'MercadoLibre', v.mp_estado === 'publicado' && 'Marketplace'].filter(Boolean).join(' y ')}`)), 'alerta')}
        ${bloque('📄 Ventas con papeles pendientes', papeles.map(x => linea(`#/venta/${x.s.id}`, nombreVenta(x.s), ` · ${x.r.ok}/${x.r.total} listos`)))}
      </div>`;
    cont.querySelector('#copiar-cat').onclick = async () => {
      if (await copiar(linkCatalogo())) aviso('Link copiado. Pegalo en WhatsApp para mandarlo.');
    };
  };
  dibujar();
  return { actualizar: dibujar };
}

function bloque(titulo, items, clase = '') {
  if (!items.length) return '';
  return `<section class="tarjeta bloque ${clase}"><h2>${titulo} <span class="contador">${items.length}</span></h2><ul class="lista-simple">${items.slice(0, 12).join('')}</ul>
    ${items.length > 12 ? `<small>y ${items.length - 12} más…</small>` : ''}</section>`;
}
