// Reglas del negocio que usan varias pantallas.
import { filas, porId, config } from './datos.js';
import { DOC_ITEMS, INTERESADO_ACTIVOS, TIPOS } from './constantes.js';
import { fmtDominio, fmtKm, fmtPlata, normTexto, normDominio } from './util.js';

export function nombreVehiculo(v) {
  if (!v) return '(sin datos)';
  const t = [v.marca, v.modelo, v.version].filter(Boolean).join(' ');
  return (t || TIPOS[v.tipo] || 'Vehículo') + (v.anio ? ` ${v.anio}` : '');
}
export function etiquetaVehiculo(v) {
  if (!v) return '(sin datos)';
  return `${v.dominio ? fmtDominio(v.dominio) + ' · ' : ''}${nombreVehiculo(v)}`;
}
export const vehiculoPorDominio = d => filas('vehiculos').find(v => v.dominio && normDominio(v.dominio) === normDominio(d));

export function ventaActivaDe(vehiculoId) {
  return filas('ventas').find(s => s.vehiculo_id === vehiculoId && s.estado !== 'cancelado');
}
export function permutaDe(vehiculoId) {
  const p = filas('permutas').find(x => x.vehiculo_id === vehiculoId);
  return p ? { permuta: p, venta: porId('ventas', p.venta_id) } : null;
}
export function enStock(v) {
  return !v.archivado && !ventaActivaDe(v.id);
}
export function estadoVehiculo(v) {
  if (ventaActivaDe(v.id)) return { clave: 'vendido', texto: 'Vendido' };
  if (v.archivado) return { clave: 'archivado', texto: 'Archivado' };
  return { clave: 'stock', texto: 'En stock' };
}

// Documentacion: cuantos items estan listos (o no aplican) de los 8
export function resumenDocs(vehiculoId) {
  const docs = filas('documentos').filter(d => d.vehiculo_id === vehiculoId);
  const total = Object.keys(DOC_ITEMS).length;
  const ok = Object.keys(DOC_ITEMS).filter(item => {
    const d = docs.find(x => x.item === item);
    return d && (d.estado === 'listo' || d.estado === 'no_aplica');
  }).length;
  return { ok, total, completo: ok === total };
}

// ---------------------------------------------------------------------
// Interesados: que busca y que autos coinciden
// ---------------------------------------------------------------------
export function tieneBusqueda(i) {
  return !!(i.b_tipo || i.b_marca || i.b_modelo || i.b_anio_desde || i.b_anio_hasta || i.b_km_max ||
    i.b_precio_max || i.b_color || i.b_combustible || i.b_transmision);
}
export function textoBusqueda(i) {
  const p = [];
  if (i.b_tipo) p.push(TIPOS[i.b_tipo] || i.b_tipo);
  const mm = [i.b_marca, i.b_modelo].filter(Boolean).join(' ');
  if (mm) p.push(mm);
  if (i.b_anio_desde && i.b_anio_hasta) p.push(`${i.b_anio_desde} a ${i.b_anio_hasta}`);
  else if (i.b_anio_desde) p.push(`${i.b_anio_desde} en adelante`);
  else if (i.b_anio_hasta) p.push(`hasta ${i.b_anio_hasta}`);
  if (i.b_km_max) p.push(`hasta ${fmtKm(i.b_km_max)}`);
  if (i.b_precio_max) p.push(`hasta ${fmtPlata(i.b_precio_max, i.b_moneda)}`);
  if (i.b_color) p.push(i.b_color);
  if (i.b_combustible) p.push(i.b_combustible);
  if (i.b_transmision) p.push(i.b_transmision);
  if (i.b_otros) p.push(i.b_otros);
  return p.join(' · ') || 'Sin definir';
}

// Solo filtra por lo que el interesado cargo. Si al auto le falta un dato
// (ej. no tiene km cargados) no se lo descarta.
export function coincide(i, v) {
  if (!tieneBusqueda(i) || !enStock(v)) return false;
  const contiene = (a, b) => normTexto(a).includes(normTexto(b)) || normTexto(b).includes(normTexto(a));
  if (i.b_tipo && v.tipo !== i.b_tipo) return false;
  if (i.b_marca && !(v.marca && contiene(v.marca, i.b_marca))) return false;
  if (i.b_modelo && !(v.modelo && contiene(`${v.modelo} ${v.version}`, i.b_modelo))) return false;
  if (i.b_anio_desde && v.anio && v.anio < i.b_anio_desde) return false;
  if (i.b_anio_hasta && v.anio && v.anio > i.b_anio_hasta) return false;
  if (i.b_km_max && v.km != null && v.km > i.b_km_max) return false;
  if (i.b_precio_max && v.precio != null && !v.precio_consultar && v.moneda === i.b_moneda && v.precio > i.b_precio_max) return false;
  if (i.b_color && v.color && !contiene(v.color, i.b_color)) return false;
  if (i.b_combustible && v.combustible && v.combustible !== i.b_combustible) return false;
  if (i.b_transmision && v.transmision && v.transmision !== i.b_transmision) return false;
  return true;
}
export const interesadoActivo = i => INTERESADO_ACTIVOS.includes(i.estado);
export const autosPara = i => filas('vehiculos').filter(v => coincide(i, v));
export const interesadosPara = v => filas('interesados').filter(i => interesadoActivo(i) && coincide(i, v));

// ---------------------------------------------------------------------
// Catalogo y textos para publicar
// ---------------------------------------------------------------------
export function linkCatalogo(vehiculoId) {
  const base = new URL('catalogo.html', location.href);
  const p = [];
  if (/[?&]demo\b/.test(location.search)) p.push('demo');
  if (vehiculoId) p.push(`auto=${vehiculoId}`);
  return base.origin + base.pathname + (p.length ? `?${p.join('&')}` : '');
}

function lineasAuto(v) {
  const l = [];
  if (v.anio) l.push(`📅 Año: ${v.anio}`);
  if (v.km != null && v.km !== '') l.push(`🛣️ Kilometraje: ${fmtKm(v.km)}`);
  const motor = [v.combustible, v.transmision].filter(Boolean).join(' · ');
  if (motor) l.push(`⛽ ${motor}`);
  if (v.color) l.push(`🎨 Color: ${v.color}`);
  return l;
}
const precioTexto = v => (v.precio_consultar || v.precio == null ? 'Consultar' : fmtPlata(v.precio, v.moneda));

export function tituloPublicacion(v) {
  return [v.marca, v.modelo, v.version, v.anio].filter(Boolean).join(' ').slice(0, 60);
}
// MercadoLibre no permite telefonos ni links en la descripcion
export function textoMercadoLibre(v) {
  return [
    tituloPublicacion(v), '',
    ...lineasAuto(v), '',
    v.descripcion || '',
    '', v.tenencia === 'consigna' ? '' : 'Recibimos tu usado. Consultá financiación.',
  ].filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n').trim();
}
export function textoMarketplace(v) {
  const wa = config('whatsapp');
  const dir = config('direccion');
  return [
    `🚗 ${tituloPublicacion(v)}`,
    `💲 Precio: ${precioTexto(v)}`, '',
    ...lineasAuto(v), '',
    v.descripcion || '', '',
    dir ? `📍 ${dir}` : '',
    wa ? `📲 WhatsApp: ${wa}` : '',
    v.publicado ? `🔗 Más fotos: ${linkCatalogo(v.id)}` : '',
  ].filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n').trim();
}
export function textoParaInteresado(i, autos) {
  const nombre = (i.nombre || '').split(' ')[0];
  const lista = autos.map(v => `• ${nombreVehiculo(v)}${v.km != null ? ` · ${fmtKm(v.km)}` : ''} · ${precioTexto(v)}${v.publicado ? `\n  ${linkCatalogo(v.id)}` : ''}`).join('\n');
  return `Hola${nombre ? ' ' + nombre : ''}! Te escribo de ${config('nombre') || 'la concesionaria'}. ` +
    `Entró ${autos.length > 1 ? 'algo' : 'un auto'} que puede interesarte:\n\n${lista}\n\n¿Querés venir a verlo?`;
}
