import { filas, guardar, porId } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, fmtKm, fmtPlata, normDominio, dominioValido, dialogo, uuid, aCSV, descargarBlob, hoy, encuentra, aviso, confirmar, fmtFecha, linkWhatsApp, diasEntre, diaLocal, leerAnio, errorAnio } from '../util.js';
import { TIPOS, opcionesTipo } from '../constantes.js';
import {
  estadoVehiculo, nombreVehiculo, nombrePublico, etiquetaVehiculo, resumenDocs, vehiculoPorDominio, ventaActivaDe, ventaEnCurso, reingresar, interesadosPara,
  dominioHTML, linkCatalogo, esDeProveedor, responsableDelAuto, llevaResponsable,
} from '../negocio.js';
import { borrarVehiculo } from './vehiculo.js';
import { insignia, fotosDe, redibujarSiLibre, ordenarMarcaModelo, autocompletarMarcaModelo, revisarHTML, enlazarRevisar } from '../componentes.js';
import { revisarAuto } from '../revisar.js';
import { app } from '../estado-app.js';

const filtro = { texto: '', estado: 'stock', orden: 'recientes', responsable: '' };

// Dias desde que entro el vehiculo
export function diasEnStock(v) {
  if (!v.creado) return null;
  return Math.max(0, diasEntre(diaLocal(v.creado), hoy()));
}
const textoDias = d => (d === null ? '' : d === 0 ? 'Hoy' : d === 1 ? '1 día' : `${d} días`);
const precioDe = v => (v.precio_consultar ? 'Consultar' : v.precio == null ? 'Sin definir' : fmtPlata(v.precio, v.moneda));

const ORDENES = {
  recientes: (a, b) => (a.creado < b.creado ? 1 : -1),
  antiguos: (a, b) => (a.creado > b.creado ? 1 : -1),
  precio_menor: (a, b) => (a.moneda === b.moneda ? (a.precio ?? Infinity) - (b.precio ?? Infinity) : a.moneda === 'ARS' ? -1 : 1),
  precio_mayor: (a, b) => (a.moneda === b.moneda ? (b.precio ?? -1) - (a.precio ?? -1) : a.moneda === 'USD' ? -1 : 1),
  marca: (a, b) => `${a.marca} ${a.modelo}`.localeCompare(`${b.marca} ${b.modelo}`, 'es'),
  anio: (a, b) => (b.anio || 0) - (a.anio || 0),
};

export default function vehiculos(cont, [estado] = []) {
  if (estado) { filtro.estado = estado; filtro.texto = ''; }
  cont.innerHTML = `
    <div class="cabecera">
      <h1>Vehículos <span class="chico" id="cantidad"></span></h1>
      <div class="acciones">
        <button class="btn" id="csv">${icono('descargar')} CSV</button>
        <button class="btn btn-primario" id="nuevo">+ Cargar vehículo</button>
      </div>
    </div>
    <div class="filtros">
      <input type="search" id="buscar" placeholder="Buscar por dominio, marca, modelo o año" value="${esc(filtro.texto)}" aria-label="Buscar">
      <select id="estado" aria-label="Mostrar">
        <option value="stock">En stock</option><option value="vendido">Vendidos</option>
        <option value="archivado">Archivados</option><option value="todos">Todos</option>
        <option value="revisar">Datos para revisar</option>
      </select>
      <select id="responsable" aria-label="Responsable"></select>
      <select id="orden" aria-label="Ordenar">
        <option value="recientes">Más recientes</option><option value="antiguos">Más días en stock</option>
        <option value="precio_menor">Menor precio</option><option value="precio_mayor">Mayor precio</option>
        <option value="marca">Marca y modelo (A-Z)</option><option value="anio">Año (más nuevos)</option>
      </select>
    </div>
    <div id="lista"></div>`;
  cont.querySelector('#estado').value = filtro.estado;
  cont.querySelector('#orden').value = filtro.orden;

  const lista = cont.querySelector('#lista');
  const selResp = cont.querySelector('#responsable');
  // Personas del equipo, y las que ya no estan activas pero todavia tienen autos a su nombre
  const dibujarResp = () => {
    const conAutos = new Set(filas('vehiculos').filter(llevaResponsable).map(v => v.responsable_id));
    const gente = filas('miembros').filter(m => m.activo || conAutos.has(m.user_id));
    if (!['', 'sin'].includes(filtro.responsable) && !gente.some(m => m.user_id === filtro.responsable)) filtro.responsable = '';
    selResp.innerHTML = `<option value="">Responsable: todos</option>
      ${gente.map(m => `<option value="${esc(m.user_id)}">Responsable: ${esc(m.nombre || m.email)}</option>`).join('')}
      <option value="sin">Sin responsable</option>`;
    selResp.value = filtro.responsable;
  };
  const dibujar = () => {
    if (document.activeElement !== selResp) dibujarResp();
    const d = normDominio(filtro.texto);
    // Los autos de proveedores van en su propio menu (Proveedores), no se mezclan con el stock
    const nuestros = filas('vehiculos').filter(v => !esDeProveedor(v));
    const paraRevisar = nuestros.filter(v => estadoVehiculo(v).clave === 'stock' && revisarAuto(v).length);
    cont.querySelector('option[value=revisar]').textContent = `Datos para revisar${paraRevisar.length ? ` (${paraRevisar.length})` : ''}`;
    const vs = nuestros.filter(v => (filtro.estado === 'revisar' ? paraRevisar.includes(v) : filtro.estado === 'todos' || estadoVehiculo(v).clave === filtro.estado))
      .filter(v => !filtro.responsable || (llevaResponsable(v) && (responsableDelAuto({ vehiculo: v })?.id || 'sin') === filtro.responsable))
      .filter(v => (d && normDominio(v.dominio).includes(d)) || encuentra(filtro.texto, `${v.dominio} ${v.marca} ${v.modelo} ${v.version} ${v.anio || ''} ${v.color}`))
      .sort(ORDENES[filtro.orden] || ORDENES.recientes);
    cont.querySelector('#cantidad').textContent = vs.length ? `(${vs.length})` : '';
    if (!vs.length) {
      lista.innerHTML = `<p class="vacio">${filas('vehiculos').some(v => !esDeProveedor(v)) ? 'No hay vehículos con ese filtro.' : 'Todavía no hay vehículos. Tocá "+ Cargar vehículo".'}</p>`;
      return;
    }
    lista.innerHTML = `<div class="tabla-cont"><table class="tabla tabla-autos">
      <thead><tr><th></th><th>Vehículo</th><th>Precio</th><th>Estado</th><th>Catálogo</th><th>Tenencia</th><th>Días</th><th>Papeles</th><th></th></tr></thead>
      <tbody>${vs.map(v => {
        const e = estadoVehiculo(v);
        const r = resumenDocs(v.id);
        const foto = fotosDe(v.id)[0];
        const dias = diasEnStock(v);
        const nInt = e.clave === 'stock' ? interesadosPara(v).length : 0;
        const enCatalogo = v.publicado && e.clave === 'stock';
        const detalle = [fmtKm(v.km), v.color].filter(Boolean).map(esc).join(' · ');
        const resp = responsableDelAuto({ vehiculo: v });
        return `<tr data-id="${v.id}" data-href="#/vehiculo/${v.id}">
          <td class="col-foto"><div class="mini-foto">${foto ? `<img src="${esc(app.motor.urlPublica('fotos', foto.path))}" alt="" loading="lazy">` : icono('foto', 'ic-vacio')}</div></td>
          <td class="col-auto" data-e="Vehículo">
            <a href="#/vehiculo/${v.id}" class="auto-nombre" title="${esc(nombreVehiculo(v))}">${esc(nombreVehiculo(v))}</a>
            <div class="auto-sub">${v.dominio ? dominioHTML(v.dominio) : '<span class="chico">Sin dominio</span>'} ${detalle ? `<span class="chico">${detalle}</span>` : ''}
              ${nInt ? insignia(`${nInt} interesado${nInt > 1 ? 's' : ''}`, 'bueno') : ''}</div>
            ${llevaResponsable(v) ? `<div class="auto-resp">${resp ? `Responsable: <b>${esc(resp.nombre)}</b>` : '<span class="naranja">Sin responsable</span>'}</div>` : ''}
            ${filtro.estado === 'revisar' ? revisarHTML(revisarAuto(v)) : ''}
          </td>
          <td data-e="Precio" class="${v.precio == null && !v.precio_consultar ? 'chico' : 'col-precio'}">${esc(precioDe(v))}</td>
          <td data-e="Estado">${insignia(e.texto, e.clave)}</td>
          <td data-e="Catálogo">${e.clave !== 'stock' ? '<span class="chico">—</span>' : insignia(enCatalogo ? 'Visible' : 'No visible', enCatalogo ? 'publicado' : 'gris')}
            ${v.ml_estado === 'publicado' ? insignia('ML', 'ml') : ''}${v.mp_estado === 'publicado' ? insignia('MP', 'mp') : ''}</td>
          <td data-e="Tenencia">${v.tenencia === 'consigna' ? insignia('Consigna', 'consigna') : 'Propio'}</td>
          <td data-e="Días en stock" class="${dias > 90 && e.clave === 'stock' ? 'naranja' : ''}">${e.clave === 'stock' ? textoDias(dias) : '<span class="chico">—</span>'}</td>
          <td data-e="Papeles">${insignia(`${r.ok}/${r.total}`, r.completo ? 'ok' : 'pendiente')}</td>
          <td class="col-acc"><div class="acc-fila">
            <a class="btn-icono btn-borde" href="#/vehiculo/${v.id}" title="Editar" aria-label="Editar ${esc(nombreVehiculo(v))}">${icono('editar')}</a>
            <button class="btn-icono btn-borde" data-compartir="${v.id}" title="Compartir por WhatsApp" aria-label="Compartir ${esc(nombreVehiculo(v))}">${icono('enviar')}</button>
            <button class="btn-icono btn-borde" data-borrar="${v.id}" title="Borrar" aria-label="Borrar ${esc(nombreVehiculo(v))}">${icono('basura')}</button>
          </div></td>
        </tr>`;
      }).join('')}</tbody></table></div>`;
  };

  enlazarRevisar(lista, 'vehiculos', revisarAuto);
  lista.addEventListener('click', async e => {
    const comp = e.target.closest('[data-compartir]');
    if (comp) {
      const v = porId('vehiculos', comp.dataset.compartir);
      if (v.publicado && estadoVehiculo(v).clave === 'stock') {
        window.open(linkWhatsApp('', `Mirá este ${nombrePublico(v)}: ${linkCatalogo(v.id)}`), '_blank', 'noopener');
      } else {
        aviso('Para compartirlo, primero publicalo en el catálogo (pestaña "Catálogo y publicación").', 'info', 6000);
        location.hash = `#/vehiculo/${v.id}/publicar`;
      }
      return;
    }
    const bor = e.target.closest('[data-borrar]');
    if (bor) { await borrarVehiculo(bor.dataset.borrar); return; }
    const tr = e.target.closest('tr[data-href]');
    if (tr && !e.target.closest('a, button')) location.hash = tr.dataset.href;
  });
  cont.querySelector('#buscar').addEventListener('input', e => { filtro.texto = e.target.value; dibujar(); });
  cont.querySelector('#estado').addEventListener('change', e => { filtro.estado = e.target.value; dibujar(); });
  selResp.addEventListener('change', () => { filtro.responsable = selResp.value; dibujar(); });
  cont.querySelector('#orden').addEventListener('change', e => { filtro.orden = e.target.value; dibujar(); });
  cont.querySelector('#nuevo').onclick = () => nuevoVehiculo();
  cont.querySelector('#csv').onclick = () => exportarCSV();
  dibujar();
  return { actualizar: () => redibujarSiLibre(lista, dibujar) };
}

// Se quiso cargar un auto que ya esta: se avisa y, si estaba vendido o archivado, se ofrece ingresarlo otra vez
async function autoYaCargado(v) {
  const vendido = ventaActivaDe(v.id);
  if (estadoVehiculo(v).clave === 'stock' || ventaEnCurso(v.id)) {
    aviso(`${etiquetaVehiculo(v)} ya está cargado${vendido ? ' y tiene una venta en curso' : esDeProveedor(v) ? ' como auto de un proveedor' : ''}.`, 'info', 6000);
    return;
  }
  const donde = vendido ? `se vendió a ${vendido.cliente_nombre || 'un cliente'} el ${fmtFecha(vendido.fecha_venta)}` : 'está archivado';
  if (!await confirmar(`${etiquetaVehiculo(v)} ya está cargado: ${donde}. ¿Volvió a entrar?`, 'Sí, volvió al stock')) return;
  reingresar(v.id);
  aviso('El auto volvió al stock. Revisá tenencia, kilómetros, precio y papeles.', 'ok', 7000);
}

export async function nuevoVehiculo(datos = {}, { ir = true } = {}) {
  const r = await dialogo({
    titulo: 'Cargar vehículo',
    aceptar: 'Cargar',
    alAbrir: f => autocompletarMarcaModelo(f, { marca: '[name=marca]', modelo: '[name=modelo]', version: '[name=version]', tipo: '[name=tipo]' }),
    campos: [
      { nombre: 'dominio', etiqueta: 'Dominio (patente)', valor: datos.dominio || '', placeholder: 'AB123CD o ABC123', ayuda: 'Si es 0 km y todavía no tiene, dejalo vacío.' },
      { nombre: 'tipo', etiqueta: 'Tipo', tipo: 'select', opciones: opcionesTipo(), valor: 'auto' },
      { nombre: 'marca', etiqueta: 'Marca', valor: datos.marca || '', placeholder: 'Ej: Toyota', autocomplete: 'off' },
      { nombre: 'modelo', etiqueta: 'Modelo', valor: datos.modelo || '', placeholder: 'Ej: Corolla', autocomplete: 'off' },
      { nombre: 'version', etiqueta: 'Versión (opcional)', valor: datos.version || '', placeholder: 'Ej: XEI 2.0 CVT', ayuda: 'Si escribís todo junto en Modelo, se separa solo.' },
      { nombre: 'anio', etiqueta: 'Año', tipo: 'num', valor: datos.anio || '' },
    ],
    validar: x => errorAnio(x.anio),
  });
  if (!r) return null;
  const dominio = normDominio(r.dominio);
  if (dominio) {
    const existe = vehiculoPorDominio(dominio);
    if (existe) {
      await autoYaCargado(existe);
      if (ir) location.hash = `#/vehiculo/${existe.id}`;
      return porId('vehiculos', existe.id);
    }
  }
  const v = {
    id: uuid(), dominio, tipo: r.tipo, ...ordenarMarcaModelo(r), anio: leerAnio(r.anio),
    responsable_id: app.usuario.userId, creado: new Date().toISOString(), tenencia: 'propio', moneda: 'ARS', publicado: false, archivado: false,
    ml_estado: 'no', mp_estado: 'no', precio_consultar: false,
  };
  guardar('vehiculos', v);
  if (dominio && !dominioValido(dominio)) {
    setTimeout(() => aviso('Ojo: el dominio no tiene formato de patente argentina. Revisalo.', 'info', 6000), 300);
  }
  if (ir) location.hash = `#/vehiculo/${v.id}`;
  return v;
}

function exportarCSV() {
  const vs = filas('vehiculos').filter(v => !esDeProveedor(v));
  const blob = aCSV(vs, [
    ['dominio', 'Dominio'], [v => TIPOS[v.tipo], 'Tipo'], ['marca', 'Marca'], ['modelo', 'Modelo'], ['version', 'Versión'],
    ['anio', 'Año'], ['km', 'Km'], ['color', 'Color'], ['combustible', 'Combustible'], ['transmision', 'Transmisión'],
    [v => estadoVehiculo(v).texto, 'Estado'], ['tenencia', 'Tenencia'], ['titular', 'Titular / consignante'],
    [v => responsableDelAuto({ vehiculo: v })?.nombre || '', 'Responsable'],
    ['consignante_contacto', 'Contacto consignante'], ['precio', 'Precio'], ['moneda', 'Moneda'],
    [v => (v.publicado ? 'Sí' : 'No'), 'En catálogo'], ['ml_estado', 'MercadoLibre'], ['mp_estado', 'Marketplace'],
    [v => { const r = resumenDocs(v.id); return `${r.ok}/${r.total}`; }, 'Papeles listos'], [v => diasEnStock(v), 'Días en stock'], ['notas', 'Notas'],
  ]);
  descargarBlob(blob, `vehiculos-${hoy()}.csv`);
}

