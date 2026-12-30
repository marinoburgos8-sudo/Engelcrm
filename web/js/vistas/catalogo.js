// Pantalla interna: que esta publicado en el catalogo, MercadoLibre y Marketplace.
import { filas, guardar, config } from '../datos.js';
import { esc, copiar, aviso, fmtPlata, fmtKm, linkWhatsApp } from '../util.js';
import { PUBLI_ESTADOS } from '../constantes.js';
import { dominioHTML, etiquetaHTML, enStockPropio, nombreVehiculo, linkCatalogo, ventaActivaDe } from '../negocio.js';
import { fotosDe, insignia } from '../componentes.js';
import { icono } from '../iconos.js';
import { app } from '../estado-app.js';

export default function catalogo(cont) {
  const dibujar = () => {
    const stock = filas('vehiculos').filter(enStockPropio).sort((a, b) => (a.creado < b.creado ? 1 : -1));
    const vendidosPublicados = filas('vehiculos').filter(v => ventaActivaDe(v.id) && (v.ml_estado === 'publicado' || v.mp_estado === 'publicado'));
    const publicados = stock.filter(v => v.publicado).length;
    cont.innerHTML = `
      <h1>Catálogo y publicaciones</h1>
      <section class="tarjeta catalogo-link">
        <div><strong>Link del catálogo para clientes</strong> (${publicados} publicado${publicados === 1 ? '' : 's'})<br><small>${esc(linkCatalogo())}</small></div>
        <div class="acciones">
          <button class="btn" id="copiar">Copiar link</button>
          <a class="btn btn-wa" target="_blank" rel="noopener" href="${esc(linkWhatsApp('', `Mirá los autos que tenemos en ${config('nombre') || 'la concesionaria'}: ${linkCatalogo()}`))}">Compartir por WhatsApp</a>
          <a class="btn" href="${esc(linkCatalogo())}" target="_blank" rel="noopener">Ver catálogo</a>
        </div>
      </section>
      ${vendidosPublicados.length ? `<section class="tarjeta bloque alerta"><h2>Vendidos que siguen publicados</h2>
        <ul class="lista-simple">${vendidosPublicados.map(v => `<li><a href="#/vehiculo/${v.id}/publicar">${etiquetaHTML(v)}</a>
        — ${[v.ml_estado === 'publicado' && 'MercadoLibre', v.mp_estado === 'publicado' && 'Marketplace'].filter(Boolean).join(' y ')}</li>`).join('')}</ul></section>` : ''}
      <p class="chico">Tildá "Catálogo" para mostrarlo a los clientes. Para fotos, precio y textos de MercadoLibre/Marketplace, tocá el vehículo.</p>
      <div class="acciones catalogo-fotos"><a class="btn" href="#/fotos">${icono('foto')} Cargar fotos de varios autos</a></div>
      ${stock.length ? `<div class="tabla-cont"><table class="tabla">
        <thead><tr><th></th><th>Vehículo</th><th>Precio</th><th>Fotos</th><th>Catálogo</th><th>MercadoLibre</th><th>Marketplace</th></tr></thead>
        <tbody>${stock.map(v => {
          const fotos = fotosDe(v.id);
          return `<tr>
            <td>${fotos[0] ? `<img class="miniatura" src="${esc(app.motor.urlPublica('fotos', fotos[0].path))}" alt="">` : ''}</td>
            <td data-e="Vehículo"><div class="celda-auto"><a href="#/vehiculo/${v.id}/publicar">${esc(nombreVehiculo(v))}</a><br>${dominioHTML(v.dominio)} <small>${esc(fmtKm(v.km))}</small></div></td>
            <td data-e="Precio" class="col-precio">${v.precio_consultar ? 'Consultar' : esc(fmtPlata(v.precio, v.moneda)) || '<span class="muted">Sin precio</span>'}</td>
            <td data-e="Fotos">${fotos.length || '<span class="muted">Sin fotos</span>'}</td>
            <td data-e="Catálogo"><label class="check"><input type="checkbox" data-pub="${v.id}" ${v.publicado ? 'checked' : ''}> Publicado</label></td>
            <td data-e="MercadoLibre">${v.ml_estado === 'no' ? '<span class="muted">—</span>' : insignia(PUBLI_ESTADOS[v.ml_estado], `p-${v.ml_estado}`)}</td>
            <td data-e="Marketplace">${v.mp_estado === 'no' ? '<span class="muted">—</span>' : insignia(PUBLI_ESTADOS[v.mp_estado], `p-${v.mp_estado}`)}</td>
          </tr>`;
        }).join('')}</tbody></table></div>` : '<p class="vacio">No hay vehículos en stock.</p>'}`;
    cont.querySelector('#copiar').onclick = async () => { if (await copiar(linkCatalogo())) aviso('Link copiado'); };
    cont.querySelectorAll('[data-pub]').forEach(ch => ch.addEventListener('change', () => {
      guardar('vehiculos', { id: ch.dataset.pub, publicado: ch.checked });
    }));
  };
  dibujar();
  return { actualizar: dibujar };
}
