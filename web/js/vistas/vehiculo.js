import { porId, filas, borrar, guardar } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, fmtFecha, copiar, aviso, confirmar, linkWhatsApp, dominioValido, urlSegura } from '../util.js';
import { opcionesTipo, COMBUSTIBLES, TRANSMISIONES, MONEDAS, PUBLI_ESTADOS, INFRACCION_ESTADOS } from '../constantes.js';
import {
  nombreVehiculo, estadoVehiculo, ventaActivaDe, permutaDe, interesadosPara, linkCatalogo, textoMercadoLibre,
  textoMarketplace, tituloPublicacion, etiquetaVehiculo, armarOportunidad, esDeProveedor, proveedorDe, responsableDelAuto, llevaResponsable, opcionesEquipo, enCatalogo,
} from '../negocio.js';
import { tarjetaOportunidad, enlazarOportunidades } from '../oportunidad-ui.js';
import {
  camposHTML, enlazar, refrescarCampos, documentacionHTML, enlazarDocumentacion, fotosHTML, enlazarFotos,
  zipFotos, redibujarSiLibre, fmtDominio, insignia, fotosDe, autocompletarMarcaModelo } from '../componentes.js';
import { app } from '../estado-app.js';

const PESTANAS = { datos: 'Datos', papeles: 'Papeles', publicar: 'Catálogo y publicación', interesados: 'Interesados' };

export const camposVehiculo = v => [
  { c: 'dominio', e: 'Dominio (patente)', ayuda: v.dominio && !dominioValido(v.dominio) ? 'No parece una patente argentina' : '' },
  { c: 'tipo', e: 'Tipo', tipo: 'select', opciones: opcionesTipo() },
  { c: 'marca', e: 'Marca', placeholder: 'Ej: Toyota' },
  { c: 'modelo', e: 'Modelo', placeholder: 'Ej: Corolla' },
  { c: 'version', e: 'Versión (opcional)', placeholder: 'Ej: XEI 2.0 CVT' },
  { c: 'anio', e: 'Año', tipo: 'anio' },
  { c: 'km', e: 'Kilómetros', tipo: 'num' },
  { c: 'color', e: 'Color' },
  { c: 'combustible', e: 'Combustible', tipo: 'select', opciones: { '': '—', ...Object.fromEntries(COMBUSTIBLES.map(x => [x, x])) } },
  { c: 'transmision', e: 'Transmisión', tipo: 'select', opciones: { '': '—', ...Object.fromEntries(TRANSMISIONES.map(x => [x, x])) } },
];

export function marcasUsadas() {
  return [...new Set(filas('vehiculos').map(v => v.marca).filter(Boolean))].sort();
}

export default function vehiculo(cont, [id, pestana = 'datos']) {
  const v0 = porId('vehiculos', id);
  if (!v0) {
    cont.innerHTML = '<p class="vacio">Este vehículo no existe o fue borrado. <a href="#/vehiculos">Volver a vehículos</a></p>';
    return null;
  }
  if (!PESTANAS[pestana]) pestana = 'datos';

  cont.innerHTML = `
    ${esDeProveedor(v0) ? `<a class="volver" href="${v0.proveedor_id ? `#/proveedor/${esc(v0.proveedor_id)}` : '#/proveedores'}">${icono('atras')} ${esc(proveedorDe(v0)?.nombre || 'Proveedores')}</a>`
    : `<a class="volver" href="#/vehiculos">${icono('atras')} Vehículos</a>`}
    <div class="cabecera">
      <div><h1 id="titulo"></h1><div id="subtitulo" class="subtitulo"></div></div>
      <div class="acciones" id="acc-cab"></div>
    </div>
    <nav class="pestanas" aria-label="Secciones del vehículo">
      ${Object.entries(PESTANAS).map(([k, t]) => `<a href="#/vehiculo/${id}/${k}" class="${k === pestana ? 'activa' : ''}" ${k === pestana ? 'aria-current="page"' : ''}>${t}${k === 'interesados' ? ' <span class="contador" id="n-int"></span>' : ''}</a>`).join('')}
    </nav>
    <div id="cuerpo"></div>`;

  const cuerpo = cont.querySelector('#cuerpo');
  const cabecera = () => {
    const v = porId('vehiculos', id);
    if (!v) return;
    cont.querySelector('#titulo').textContent = nombreVehiculo(v);
    const e = estadoVehiculo(v);
    const venta = ventaActivaDe(v.id);
    const perm = permutaDe(v.id);
    cont.querySelector('#subtitulo').innerHTML = `
      <span class="dominio">${esc(fmtDominio(v.dominio) || 'Sin dominio')}</span>
      ${insignia(e.texto, e.clave)}
      ${llevaResponsable(v) ? `<span>Responsable: <b>${esc(responsableDelAuto({ vehiculo: v })?.nombre || 'sin asignar')}</b></span>` : ''}
      ${venta ? `<a href="#/venta/${venta.id}">Ver venta a ${esc(venta.cliente_nombre || 'cliente')} (${fmtFecha(venta.fecha_venta)})</a>` : ''}
      ${perm?.venta ? `<a href="#/venta/${perm.venta.id}">Entró como permuta (${fmtFecha(perm.venta.fecha_venta)})</a>` : ''}`;
    cont.querySelector('#acc-cab').innerHTML = e.clave === 'stock'
      ? `<a class="btn btn-primario" href="#/venta/nueva/${v.id}">${icono('ventas')} Vender</a>` : '';
    const n = e.clave === 'stock' ? interesadosPara(v).length : 0;
    cont.querySelector('#n-int').textContent = n || '';
  };
  cabecera();

  const dibujo = { datos, papeles, publicar, interesados }[pestana];
  const vista = dibujo(cuerpo, id) || {};
  return {
    actualizar(tabla) {
      if (!porId('vehiculos', id)) { cont.innerHTML = '<p class="vacio">Este vehículo fue borrado. <a href="#/vehiculos">Volver</a></p>'; return; }
      cabecera();
      vista.actualizar?.(tabla);
    },
  };
}

// --------------------------- Datos ----------------------------------
function datos(cuerpo, id) {
  const v = porId('vehiculos', id);
  cuerpo.innerHTML = `
    <section class="tarjeta"><h2>Datos del vehículo</h2><div id="f-datos">${camposHTML(v, camposVehiculo(v))}</div></section>
    <section class="tarjeta"><h2>Tenencia</h2><div id="f-tenencia"></div></section>
    <section class="tarjeta"><h2>Notas internas</h2><div id="f-notas">${camposHTML(v, [{ c: 'notas', e: 'Notas (no se muestran en el catálogo)', tipo: 'textarea', ancho: 'full' }])}</div></section>
    <section class="tarjeta" id="multas"></section>
    <section class="tarjeta peligro">
      <h2>Otras acciones</h2>
      <div id="f-arch">${camposHTML(v, [{ c: 'archivado', e: 'Archivado (ya no está en el playón y no es una venta)', tipo: 'checkbox', ancho: 'full' }])}</div>
      <button class="btn btn-peligro" id="borrar">Borrar vehículo</button>
    </section>`;
  const tenencia = () => {
    const x = porId('vehiculos', id);
    const el = cuerpo.querySelector('#f-tenencia');
    const provs = filas('proveedores').filter(p => !p.archivado || p.id === x.proveedor_id)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const prov = esDeProveedor(x);
    el.innerHTML = camposHTML(x, [
      { c: 'tenencia', e: 'Tenencia', tipo: 'select', opciones: { propio: 'Propio', consigna: 'Consigna', proveedor: 'De un proveedor (reventa)' } },
      ...(prov ? [
        { c: 'proveedor_id', e: 'Proveedor', tipo: 'select', opciones: { '': provs.length ? 'Elegí el proveedor…' : 'No hay proveedores cargados', ...Object.fromEntries(provs.map(p => [p.id, p.nombre || 'Sin nombre'])) } },
      ] : [
        ...(llevaResponsable(x) ? [{ c: 'responsable_id', e: 'Responsable del auto', tipo: 'select', opciones: opcionesEquipo(x.responsable_id) }] : []),
        { c: 'titular', e: x.tenencia === 'consigna' ? 'Consignante (opcional)' : 'Titular (opcional)' },
        ...(x.tenencia === 'consigna' ? [{ c: 'consignante_contacto', e: 'Contacto del consignante', tipo: 'tel' }] : []),
      ]),
    ]) + (prov ? `<p class="chico ganancia">${x.proveedor_id ? `<a href="#/proveedor/${esc(x.proveedor_id)}">Ver proveedor</a>` : provs.length ? '' : '<a href="#/proveedores">Cargar un proveedor</a>'}</p>` : '');
    enlazar(el, 'vehiculos', { id }, c => { if (['tenencia', 'proveedor_id'].includes(c)) tenencia(); });
  };
  tenencia();
  enlazar(cuerpo.querySelector('#f-datos'), 'vehiculos', { id });
  autocompletarMarcaModelo(cuerpo.querySelector('#f-datos'), { marca: '[data-c=marca]', modelo: '[data-c=modelo]', version: '[data-c=version]', tipo: '[data-c=tipo]', tabla: 'vehiculos', clave: { id } });
  enlazar(cuerpo.querySelector('#f-notas'), 'vehiculos', { id });
  enlazar(cuerpo.querySelector('#f-arch'), 'vehiculos', { id });

  const multas = () => {
    const x = porId('vehiculos', id);
    const inf = x.dominio ? filas('infracciones').filter(i => i.dominio === x.dominio) : [];
    const abiertas = inf.filter(i => i.estado === 'impaga' || i.estado === 'en_gestion');
    cuerpo.querySelector('#multas').innerHTML = `<h2>Infracciones</h2>
      ${inf.length ? `<ul class="lista-simple">${inf.map(i => `<li>${esc(i.municipio || 'Sin municipio')}: ${i.cantidad} · ${INFRACCION_ESTADOS[i.estado]}${i.responsable ? ` · resuelve ${esc(i.responsable)}` : ''}</li>`).join('')}</ul>`
        : '<p class="chico">No hay infracciones cargadas para este dominio.</p>'}
      ${abiertas.length ? `<p class="rojo">${abiertas.reduce((a, i) => a + i.cantidad, 0)} infracciones sin resolver</p>` : ''}
      <a class="btn btn-chico" href="#/infracciones/${encodeURIComponent(x.dominio || '')}">Ver / cargar infracciones</a>`;
  };
  multas();

  cuerpo.querySelector('#borrar').onclick = async () => {
    const x = porId('vehiculos', id);
    const volver = esDeProveedor(x) ? (x.proveedor_id ? `#/proveedor/${x.proveedor_id}` : '#/proveedores') : '#/vehiculos';
    if (await borrarVehiculo(id)) location.hash = volver;
  };

  return {
    actualizar(tabla) {
      const x = porId('vehiculos', id);
      if (tabla === 'vehiculos') {
        refrescarCampos(cuerpo, x);
        redibujarSiLibre(cuerpo.querySelector('#f-tenencia'), tenencia);
      }
      if (tabla === 'miembros') redibujarSiLibre(cuerpo.querySelector('#f-tenencia'), tenencia);
      if (tabla === 'infracciones' || tabla === 'vehiculos') multas();
    },
  };
}

// --------------------------- Papeles --------------------------------
function papeles(cuerpo, id) {
  const dibujar = () => {
    cuerpo.innerHTML = `<section class="tarjeta"><h2>Documentación</h2>
      <p class="chico">Lo que se cargue acá queda con el vehículo: al venderlo pasa a la venta y, si la venta se borra, vuelve al stock.</p>
      <div id="docs">${documentacionHTML(id)}</div></section>`;
    enlazarDocumentacion(cuerpo.querySelector('#docs'), id);
  };
  dibujar();
  return {
    actualizar(tabla) {
      if (tabla === 'documentos' || tabla === 'archivos') redibujarSiLibre(cuerpo, dibujar);
    },
  };
}

// --------------------- Catalogo y publicacion -----------------------
function publicar(cuerpo, id) {
  const v = porId('vehiculos', id);
  cuerpo.innerHTML = `
    <section class="tarjeta">
      ${esDeProveedor(v) ? `<h2>Precio y descripción</h2>
      <p class="chico">Es de un proveedor: no va a nuestro catálogo.</p>` : '<h2>Catálogo propio (link para clientes)</h2>'}
      <div id="f-cat"></div>
      <div id="estado-cat" class="acciones"></div>
    </section>
    <section class="tarjeta">
      <h2>Fotos</h2>
      <p class="chico">La primera es la portada: para cambiarla, tocá "Hacer portada" en la que quieras. Podés elegir muchas fotos juntas; se achican solas para que suban rápido.</p>
      <div id="fotos"></div>
      <div class="acciones"><button class="btn" id="zip-fotos">${icono('descargar')} Descargar fotos (ZIP)</button></div>
    </section>
    <section class="tarjeta">
      <h2>MercadoLibre</h2>
      <p class="chico">Publicalo en MercadoLibre con el texto y las fotos de acá, y pegá el link del aviso.</p>
      <div id="f-ml">${camposHTML(v, [
        { c: 'ml_estado', e: 'Estado en MercadoLibre', tipo: 'select', opciones: PUBLI_ESTADOS },
        { c: 'ml_link', e: 'Link del aviso', placeholder: 'https://auto.mercadolibre.com.ar/…' },
      ])}</div>
      <div class="acciones">
        <button class="btn" data-copiar="ml-titulo">Copiar título</button>
        <button class="btn" data-copiar="ml">Copiar descripción</button>
        <a class="btn" href="https://www.mercadolibre.com.ar/publicar" target="_blank" rel="noopener">Abrir MercadoLibre</a>
        <span id="ml-ver"></span>
      </div>
    </section>
    <section class="tarjeta">
      <h2>Facebook Marketplace</h2>
      <p class="chico">Marketplace no permite publicar autos desde otros sistemas: copiá el texto, descargá las fotos y publicalo desde Facebook.</p>
      <div id="f-mp">${camposHTML(v, [
        { c: 'mp_estado', e: 'Estado en Marketplace', tipo: 'select', opciones: PUBLI_ESTADOS },
        { c: 'mp_link', e: 'Link de la publicación', placeholder: 'https://www.facebook.com/marketplace/item/…' },
      ])}</div>
      <div class="acciones">
        <button class="btn" data-copiar="mp">Copiar texto</button>
        <a class="btn" href="https://www.facebook.com/marketplace/create/vehicle" target="_blank" rel="noopener">Abrir Marketplace</a>
        <span id="mp-ver"></span>
      </div>
    </section>`;

  const fCat = cuerpo.querySelector('#f-cat');
  const dibujarCat = () => {
    const x = porId('vehiculos', id);
    fCat.innerHTML = camposHTML(x, [
      ...(esDeProveedor(x) ? [] : [{ c: 'publicado', e: 'Mostrar en el catálogo', tipo: 'checkbox', ancho: 'full', ayuda: 'Cuando se vende, desaparece solo del catálogo.' }]),
      { c: 'moneda', e: 'Moneda', tipo: 'select', opciones: { ARS: `Pesos (${MONEDAS.ARS})`, USD: `Dólares (${MONEDAS.USD})` } },
      { c: 'precio', e: esDeProveedor(x) ? 'Precio (el que publica el proveedor)' : 'Precio', tipo: 'plata' },
      { c: 'precio_consultar', e: 'Mostrar "Consultar" en lugar del precio', tipo: 'checkbox', ancho: 'full' },
      { c: 'descripcion', e: 'Descripción para clientes', tipo: 'textarea', ancho: 'full', filas: 5, placeholder: 'Único dueño, service oficiales, cubiertas nuevas…' },
    ]);
    enlazar(fCat, 'vehiculos', { id }, (c, valor) => {
      // De proveedor hay un solo precio: el que publican ellos
      if (c === 'precio' && esDeProveedor(porId('vehiculos', id))) guardar('vehiculos', { id, precio_proveedor: valor });
      estadoCat();
    });
  };
  const estadoCat = () => {
    const x = porId('vehiculos', id);
    const vendido = ventaActivaDe(id);
    const el = cuerpo.querySelector('#estado-cat');
    const avisos = [];
    const visible = enCatalogo(x);
    if (visible && vendido) avisos.push('Está vendido: no aparece en el catálogo.');
    if (visible && x.archivado) avisos.push('Está archivado: no aparece en el catálogo.');
    if (visible && !fotosDe(id).length) avisos.push('Le faltan fotos.');
    if (visible && x.precio == null && !x.precio_consultar) avisos.push('No tiene precio: se mostrará "Consultar".');
    el.innerHTML = `${avisos.map(a => `<p class="nota">${esc(a)}</p>`).join('')}
      ${visible && !vendido && !x.archivado ? `
        <a class="btn" href="${esc(linkCatalogo(id))}" target="_blank" rel="noopener">Ver en el catálogo</a>
        <button class="btn" id="copiar-link">Copiar link</button>
        <a class="btn btn-wa" href="${esc(linkWhatsApp('', `Mirá este ${nombreVehiculo(x)}: ${linkCatalogo(id)}`))}" target="_blank" rel="noopener">Compartir por WhatsApp</a>` : ''}`;
    el.querySelector('#copiar-link')?.addEventListener('click', async () => {
      if (await copiar(linkCatalogo(id))) aviso('Link copiado');
    });
    for (const k of ['ml', 'mp']) {
      const link = urlSegura(x[`${k}_link`]);
      cuerpo.querySelector(`#${k}-ver`).innerHTML = link ? `<a class="btn" href="${esc(link)}" target="_blank" rel="noopener">Ver aviso</a>` : '';
    }
  };
  const fotosCont = cuerpo.querySelector('#fotos');
  const dibujarFotos = () => { fotosCont.innerHTML = fotosHTML(id); };
  dibujarCat();
  dibujarFotos();
  estadoCat();
  enlazarFotos(fotosCont, id);
  enlazar(cuerpo.querySelector('#f-ml'), 'vehiculos', { id }, () => estadoCat());
  enlazar(cuerpo.querySelector('#f-mp'), 'vehiculos', { id }, () => estadoCat());
  cuerpo.querySelector('#zip-fotos').onclick = () => zipFotos(id);
  cuerpo.addEventListener('click', async e => {
    const b = e.target.closest('[data-copiar]');
    if (!b) return;
    const x = porId('vehiculos', id);
    const texto = { 'ml-titulo': tituloPublicacion(x), ml: textoMercadoLibre(x), mp: textoMarketplace(x) }[b.dataset.copiar];
    if (await copiar(texto)) aviso('Copiado. Pegalo en la publicación.');
  });

  return {
    actualizar(tabla) {
      const x = porId('vehiculos', id);
      if (tabla === 'vehiculos') refrescarCampos(cuerpo, x);
      if (tabla === 'fotos') dibujarFotos();
      estadoCat();
    },
  };
}

// --------------------------- Interesados ----------------------------
function interesados(cuerpo, id) {
  const dibujar = () => {
    const v = porId('vehiculos', id);
    const lista = interesadosPara(v);
    const vendido = ventaActivaDe(id);
    cuerpo.innerHTML = `<section class="tarjeta">
      <h2>Compradores que buscan algo así</h2>
      ${v.tenencia === 'consigna' ? '<p class="chico">Está en consigna: cada oportunidad tiene el WhatsApp del comprador y del consignante.</p>' : ''}
      ${esDeProveedor(v) ? `<p class="chico">Es de ${esc(proveedorDe(v)?.nombre || 'un proveedor')}: cada oportunidad tiene el WhatsApp del comprador y del proveedor (para confirmar que siga disponible).</p>` : ''}
      ${vendido ? '<p class="chico">El vehículo ya está vendido.</p>' : !lista.length
        ? '<p class="chico">Ningún interesado activo busca algo que coincida con este vehículo. Revisá que tenga marca, modelo, año y km cargados.</p>'
        : `<div id="ops">${lista.map(i => tarjetaOportunidad(armarOportunidad(i, { vehiculo: v }))).join('')}</div>`}
      ${!vendido && !v.publicado && !esDeProveedor(v) ? '<p class="nota">Tip: publicalo en el catálogo para que el mensaje al comprador incluya el link con fotos.</p>' : ''}
    </section>`;
  };
  enlazarOportunidades(cuerpo);
  dibujar();
  return { actualizar: () => redibujarSiLibre(cuerpo, dibujar) };
}

// Borra un vehiculo con sus papeles y fotos (si no esta en una venta o permuta)
export async function borrarVehiculo(id) {
  const x = porId('vehiculos', id);
  if (!x) return false;
  if (filas('ventas').some(s => s.vehiculo_id === id) || filas('permutas').some(p => p.vehiculo_id === id)) {
    aviso('No se puede borrar: está en una venta o permuta. Borrá primero la venta o quitá la permuta.', 'error', 7000);
    return false;
  }
  if (!(await confirmar(`¿Borrar ${etiquetaVehiculo(x)} con todos sus papeles y fotos? No se puede deshacer.`, 'Borrar'))) return false;
  const paths = filas('archivos').filter(a => a.vehiculo_id === id).map(a => a.path);
  const fotos = fotosDe(id).map(f => f.path);
  borrar('vehiculos', x);
  app.motor.borrarArchivos('documentos', paths).catch(() => {});
  app.motor.borrarArchivos('fotos', fotos).catch(() => {});
  return true;
}
