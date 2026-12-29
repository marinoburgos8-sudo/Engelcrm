// "A quien contactar": una fila por persona, con la fecha (lo mas cercano primero),
// los autos con los que esta enlazada y la ultima charla. La usan el Panel, Equipo e Interesados.
// Los autos de proveedores no cuentan: sus coincidencias se ven solo en el menu Proveedores.
import { filas } from './datos.js';
import { oportunidades, autoDeOportunidad, nombreVehiculo, textoBusqueda, textoOferta, esOferente, controlOportunidad } from './negocio.js';
import { filtroVisibles, ultimoContacto, contactosDe, temasDe } from './contactos.js';
import { hoy, sumarDias, diasHasta, fmtFecha, DIAS_SEMANA, diaLocal, diaSemana } from './util.js';

// ¿Ya se hablo con esta persona por esta combinacion desde "desde" (aaaa-mm-dd)?
// Vale un contacto por ese auto o uno general (sin auto, ej. cargado a mano en la ficha).
function hablaronDesde(personaId, sobre, desde) {
  return filas('contactos').some(c => c.interesado_id === personaId && c.medio !== 'descarte'
    && (c.fecha || '') >= desde && (!c.sobre || c.sobre === sobre || temasDe(c).includes(sobre)));
}
// Que tema queda anotado al escribirle a cada parte de una combinacion
export const sobreDe = (op, comoVende) => (comoVende ? `Comprador para su ${nombreVehiculo(autoDeOportunidad(op))}` : nombreVehiculo(autoDeOportunidad(op)));

// La fecha propia de una combinacion, salvo que ya se haya hablado con esa persona ese dia o despues
const fechaPendiente = (op, p, comoVende) => {
  const f = op.fila?.proximo_contacto;
  return f && !(f <= hoy() && hablaronDesde(p.id, sobreDe(op, comoVende), f)) ? f : null;
};
// Una combinacion nueva se contacta hoy, salvo que ya se haya hablado por ella desde que aparecio
// o que a la combinacion se le haya puesto una fecha para mas adelante
const nuevaPendiente = (op, p, comoVende) => {
  if (op.estado !== 'nueva') return false;
  if (op.fila?.proximo_contacto && op.fila.proximo_contacto > hoy()) return false;
  return !yaHablaron(op, p);
};

// Coincidencias en curso de una persona (autos para quien compra, compradores para quien vende), mejores primero
const EN_CURSO = ['nueva', 'contactado', 'negociando'];
export function coincidenciasDe(id) {
  return oportunidades().filter(op => EN_CURSO.includes(op.estado) && (op.comprador.id === id || op.oferente?.id === id));
}
// ¿Ya se hablo con esta persona por esta combinacion desde que aparecio?
export function yaHablaron(op, p) {
  const cargada = controlOportunidad(op).cargada;
  return hablaronDesde(p.id, sobreDe(op, op.oferente?.id === p.id), cargada ? diaLocal(cargada) : '0000-00-00');
}
// En que esta una combinacion para una persona, en pocas palabras
export function situacion(op, p) {
  const comoVende = op.oferente?.id === p.id;
  if (nuevaPendiente(op, p, comoVende)) return { clave: 'hoy', texto: 'Para contactar hoy' };
  const f = fechaPendiente(op, p, comoVende);
  if (f) { const c = cuandoContactar(f); return { clave: c.clave, texto: f < hoy() ? `Había que hablarle el ${fmtFecha(f).slice(0, 5)}` : `Vuelve a hablarle: ${c.texto.toLowerCase()}` }; }
  const tema = sobreDe(op, comoVende);
  const u = contactosDe(p.id).find(c => c.medio !== 'descarte' && (!c.sobre || temasDe(c).includes(tema)));
  return u ? { clave: 'hecho', texto: `Ya le habló el ${fmtFecha(u.fecha).slice(0, 5)}` } : { clave: 'futuro', texto: 'Todavía sin hablar' };
}

// Fecha mas cercana para volver a contactar a cada persona: la de su ficha o la de alguna
// de sus combinaciones pendientes (Map id -> 'aaaa-mm-dd')
export function fechasDeContacto() {
  const m = new Map();
  const poner = (id, f) => { if (f && (!m.has(id) || f < m.get(id))) m.set(id, f); };
  for (const i of filas('interesados')) poner(i.id, i.proximo_contacto);
  for (const op of oportunidades()) {
    if (!EN_CURSO.includes(op.estado) || !op.fila?.proximo_contacto) continue;
    poner(op.comprador.id, fechaPendiente(op, op.comprador, false));
    if (op.oferente) poner(op.oferente.id, fechaPendiente(op, op.oferente, true));
  }
  return m;
}

// Como se dice la fecha: atrasado, hoy, mañana o el dia
export function cuandoContactar(fecha) {
  const d = diasHasta(fecha);
  // Otro año: se aclara (15/02/27)
  const corta = fecha.slice(0, 4) === hoy().slice(0, 4) ? fmtFecha(fecha).slice(0, 5) : `${fmtFecha(fecha).slice(0, 6)}${fecha.slice(2, 4)}`;
  if (d < 0) return { clave: 'vencido', texto: `Atrasado · ${corta}` };
  if (d === 0) return { clave: 'hoy', texto: 'Hoy' };
  if (d === 1) return { clave: 'manana', texto: 'Mañana' };
  const dia = DIAS_SEMANA[diaSemana(fecha)];
  return { clave: 'futuro', texto: `${dia.charAt(0).toUpperCase()}${dia.slice(1, 3)} ${corta}` };
}

// diasAdelante: cuantos dias para adelante se muestran (los vencidos se muestran siempre)
// soloSuyos: sin los clientes que no tienen vendedor asignado
export function agendaDe(userId, { diasAdelante = 7, todos = false, soloSuyos = false } = {}) {
  const { visible } = filtroVisibles();
  const hoyIso = hoy();
  const hasta = sumarDias(hoyIso, diasAdelante);
  const mio = i => todos || i.vendedor_id === userId || (!i.vendedor_id && !soloSuyos);
  const cuantas = new Map(); // coincidencias en curso de cada persona, tengan fecha o no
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
  // 2) Combinaciones pendientes: dicen con que auto esta enlazado. Las nuevas se contactan hoy;
  //    las que tienen su propia fecha ("volver a contactar por esta combinacion"), ese dia.
  for (const op of oportunidades()) {
    if (!EN_CURSO.includes(op.estado)) continue;
    const auto = autoDeOportunidad(op);
    for (const [p, comoVende] of [[op.comprador, false], [op.oferente, true]]) {
      if (!p || !visible(p) || !mio(p)) continue;
      cuantas.set(p.id, (cuantas.get(p.id) || 0) + 1);
      // Si ya se la contacto (o se la agendo para despues), no vuelve a aparecer para hoy
      const nueva = nuevaPendiente(op, p, comoVende);
      const fp = fechaPendiente(op, p, comoVende);
      const fechaOp = fp && fp <= hasta ? fp : null;
      if (!nueva && !fechaOp && !filas_.has(p.id)) continue; // ya contactada y sin fecha: no hace falta mostrarla
      const f = fila(p);
      const cuando = nueva ? hoyIso : fechaOp;
      f.autos.push({ auto, vehiculo: op.vehiculo, nueva, comoVende, clave: op.clave, fecha: cuando });
      if (nueva) f.nuevas++;
      if (cuando && (!f.fecha || cuando < f.fecha)) { f.fecha = cuando; f.motivo = nueva ? 'oportunidad' : 'combinacion'; }
    }
  }
  return [...filas_.values()].filter(f => f.fecha)
    // Primero el auto que marca la fecha de la fila, despues las oportunidades nuevas
    .map(f => { const peso = x => (x.fecha === f.fecha ? 0 : x.nueva ? 1 : 2); f.autos.sort((x, y) => peso(x) - peso(y)); return f; })
    .map(f => ({ ...f, ultimo: ultimoContacto(f.persona.id), coincidencias: cuantas.get(f.persona.id) || 0 }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || b.nuevas - a.nuevas || (a.persona.nombre || '').localeCompare(b.persona.nombre || ''));
}

// Que esta buscando u ofreciendo (cuando todavia no hay un auto enlazado)
export const queBusca = i => (esOferente(i) ? `Vende: ${textoOferta(i)}` : `Busca: ${textoBusqueda(i)}`);
