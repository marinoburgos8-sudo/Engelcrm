// Historial de contactos con cada interesado y "descartar" clientes.
import { filas, guardar, porId } from './datos.js';
import { oportunidades, guardarOportunidad, interesadoActivo } from './negocio.js';
import { hoy, uuid, aviso } from './util.js';
import { app } from './estado-app.js';

export const MEDIOS = { whatsapp: 'WhatsApp', llamada: 'Llamada', visita: 'Visita al salón', email: 'Email', otro: 'Otro', descarte: 'Descartado' };

// Del mas nuevo al mas viejo
export function contactosDe(interesadoId) {
  return filas('contactos').filter(c => c.interesado_id === interesadoId)
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || String(b.creado || '').localeCompare(String(a.creado || '')));
}
export const ultimoContacto = interesadoId => contactosDe(interesadoId).find(c => c.medio !== 'descarte') || null;
export const NO_CONTESTO = 'No contestó';
// Una charla puede ser por varios autos: los temas quedan unidos en "sobre"
const UNION = ' + ';
export const unirTemas = temas => [...new Set(temas.filter(Boolean))].join(UNION);
export const temasDe = c => (c.sobre ? c.sobre.split(UNION) : []);
export function textoTemas(c) {
  const t = temasDe(c);
  return t.length > 3 ? `${t.slice(0, 2).join(', ')} y ${t.length - 2} más` : t.length > 1 ? `${t.slice(0, -1).join(', ')} y ${t.at(-1)}` : t[0] || '';
}
// ¿Ya se le escribio a este cliente por este auto?
export const yaContactadoPor = (interesadoId, sobre) => filas('contactos').some(c => c.interesado_id === interesadoId && c.medio !== 'descarte'
  && (c.sobre === sobre || temasDe(c).includes(sobre)));

export function registrarContacto({ interesadoId, medio = 'whatsapp', sobre = '', nota = '', fecha = hoy() }) {
  const id = uuid();
  guardar('contactos', { id, interesado_id: interesadoId, fecha, medio, sobre, nota, creado: new Date().toISOString(), creado_por: app.usuario?.userId });
  const i = porId('interesados', interesadoId);
  const cambios = {};
  if (i?.estado === 'nuevo') cambios.estado = 'contactado';
  if (i?.descartado) cambios.descartado = null; // si se lo vuelve a contactar, vuelve a la lista
  if (i?.proximo_contacto && i.proximo_contacto <= fecha) cambios.proximo_contacto = null; // el "volver a contactar" ya se cumplio
  if (Object.keys(cambios).length) guardar('interesados', { id: interesadoId, ...cambios });
  return id;
}

// Cada WhatsApp que se toca queda en el historial (uno por dia y por tema, aunque se toque dos veces)
// contar: abre la ventana para decir como quedo
export function anotarWhatsApp(interesadoId, sobre = '', contar = null) {
  const i = porId('interesados', interesadoId);
  if (!i) return;
  const ya = filas('contactos').some(c => c.interesado_id === interesadoId && c.medio === 'whatsapp' && c.fecha === hoy()
    && (c.sobre === sobre || temasDe(c).includes(sobre)));
  if (ya) return;
  registrarContacto({ interesadoId, medio: 'whatsapp', sobre });
  if (document.querySelector('dialog[open]')) return; // la ventana del cliente ya lo dice
  aviso(`WhatsApp anotado en el historial de ${i.nombre || 'el cliente'}.`, 'info', 10000, contar && { texto: 'Contar cómo quedó', hacer: contar });
}

// Oportunidades donde participa (como comprador o como quien vende)
export const opsDe = id => oportunidades({ de: 'todas' }).filter(op => op.comprador.id === id || op.oferente?.id === id);

// Descartar: se descartan todas sus combinaciones de hoy y el cliente sale de la lista
export function descartarInteresado(id, motivo = '') {
  const contacto = uuid();
  for (const op of opsDe(id)) if (op.estado !== 'concretada') guardarOportunidad(op.clave, { estado: 'descartada' });
  guardar('interesados', { id, descartado: new Date().toISOString(), proximo_contacto: null });
  guardar('contactos', { id: contacto, interesado_id: id, fecha: hoy(), medio: 'descarte', sobre: '', nota: motivo, creado: new Date().toISOString(), creado_por: app.usuario?.userId });
  return contacto;
}
// Al reactivarlo vuelven las combinaciones que se fueron junto con el cliente (no las que se habian
// descartado antes una por una). La hora la pone la base: se dan 2 minutos de margen.
export function reactivarInteresado(id) {
  const desde = Date.parse(porId('interesados', id)?.descartado) - 120000;
  for (const f of filas('oportunidades')) {
    if (f.estado === 'descartada' && (f.comprador_id === id || f.oferente_id === id) && Date.parse(f.actualizado) >= desde) {
      guardarOportunidad(f.clave, { estado: f.contactado ? 'contactado' : 'nueva' });
    }
  }
  guardar('interesados', { id, descartado: null });
}

// Un descartado vuelve a verse solo cuando aparece una coincidencia NUEVA (estado "nueva"), sin contar autos de proveedores
export function filtroVisibles() {
  const conNuevas = new Set();
  for (const op of oportunidades()) {
    if (op.estado !== 'nueva') continue;
    conNuevas.add(op.comprador.id);
    if (op.oferente) conNuevas.add(op.oferente.id);
  }
  return {
    visible: i => interesadoActivo(i) && (!i.descartado || conNuevas.has(i.id)),
    volvio: i => Boolean(i.descartado && conNuevas.has(i.id)),
  };
}
