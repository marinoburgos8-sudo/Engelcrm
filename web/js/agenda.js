// "A quien contactar": una fila por persona, con la fecha (lo mas cercano primero),
// los autos con los que esta enlazada, la ultima charla y el WhatsApp listo.
import { filas } from './datos.js';
import { oportunidades, autoDeOportunidad, nombreVehiculo, textoParaInteresado, textoSeguimiento, textoParaQuienVende,
  textoSeguimientoQuienVende, textoBusqueda, textoOferta, esOferente } from './negocio.js';
import { filtroVisibles, ultimoContacto, yaContactadoPor } from './contactos.js';
import { hoy, sumarDias } from './util.js';

// diasAdelante: cuantos dias para adelante se muestran (los vencidos se muestran siempre)
export function agendaDe(userId, { diasAdelante = 7, todos = false } = {}) {
  const { visible } = filtroVisibles();
  const hoyIso = hoy();
  const hasta = sumarDias(hoyIso, diasAdelante);
  const mio = i => todos || !i.vendedor_id || i.vendedor_id === userId;
  const filas_ = new Map();
  const fila = i => {
    if (!filas_.has(i.id)) filas_.set(i.id, { persona: i, fecha: null, motivo: '', autos: [], nuevas: 0 });
    return filas_.get(i.id);
  };
  // 1) Contactos agendados ("volver a contactar")
  for (const i of filas('interesados')) {
    if (!visible(i) || !mio(i) || !i.proximo_contacto || i.proximo_contacto > hasta) continue;
    const f = fila(i);
    f.fecha = i.proximo_contacto;
    f.motivo = 'agendado';
  }
  // 2) Combinaciones pendientes: dicen con que auto esta enlazado; las nuevas hay que contactarlas hoy
  for (const op of oportunidades({ de: 'todas' })) {
    if (!['nueva', 'contactado', 'negociando'].includes(op.estado)) continue;
    const auto = autoDeOportunidad(op);
    for (const [p, comoVende] of [[op.comprador, false], [op.oferente, true]]) {
      if (!p || !visible(p) || !mio(p)) continue;
      const nueva = op.estado === 'nueva';
      if (!nueva && !filas_.has(p.id)) continue; // ya contactada y sin fecha agendada: no hace falta mostrarla
      const f = fila(p);
      f.autos.push({ auto, vehiculo: op.vehiculo, nueva, comoVende });
      if (nueva) {
        f.nuevas++;
        if (!f.fecha || f.fecha > hoyIso) { f.fecha = hoyIso; f.motivo = 'oportunidad'; }
      }
    }
  }
  return [...filas_.values()].filter(f => f.fecha)
    .map(f => { f.autos.sort((x, y) => y.nueva - x.nueva); return f; })
    .map(f => ({ ...f, ultimo: ultimoContacto(f.persona.id), mensaje: mensajePara(f) }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || b.nuevas - a.nuevas || (a.persona.nombre || '').localeCompare(b.persona.nombre || ''));
}

// Que esta buscando u ofreciendo (cuando todavia no hay un auto enlazado)
export const queBusca = i => (esOferente(i) ? `Vende: ${textoOferta(i)}` : `Busca: ${textoBusqueda(i)}`);

// WhatsApp listo: primer mensaje o seguimiento, segun si ya se le escribio por ese auto
function mensajePara(f) {
  const i = f.persona;
  const a = f.autos[0];
  if (!a) return '';
  const sobre = nombreVehiculo(a.auto);
  if (a.comoVende) {
    return yaContactadoPor(i.id, `Comprador para su ${sobre}`) ? textoSeguimientoQuienVende(i.nombre, a.auto) : textoParaQuienVende(i.nombre, a.auto);
  }
  if (yaContactadoPor(i.id, sobre)) return textoSeguimiento(i, a.auto);
  const enStock = f.autos.filter(x => x.vehiculo && !x.comoVende).map(x => x.vehiculo);
  return enStock.length ? textoParaInteresado(i, enStock.slice(0, 3)) : textoSeguimiento(i, a.auto);
}
