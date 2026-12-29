// "A quien contactar": una fila por persona, con la fecha (lo mas cercano primero),
// los autos con los que esta enlazada y la ultima charla. La usan el Panel, Equipo e Interesados.
// Los autos de proveedores no cuentan: sus coincidencias se ven solo en el menu Proveedores.
import { filas, versionDatos } from './datos.js';
import { oportunidades, autoDeOportunidad, nombreVehiculo, textoBusqueda, textoOferta, esOferente, controlOportunidad } from './negocio.js';
import { filtroVisibles, ultimoContacto } from './contactos.js';
import { hoy, diasHasta, fmtFecha, DIAS_SEMANA, diaLocal, diaSemana, proximoHabil } from './util.js';

// ¿Ya se hablo con esta persona desde "desde" (un dia aaaa-mm-dd o un momento exacto)?
// Se contacta a la persona, no a cada coincidencia: vale cualquier charla, sea por el auto que sea.
function hablaronDesde(personaId, desde) {
  const dia = desde.length > 10 ? diaLocal(desde) : desde;
  return filas('contactos').some(c => c.interesado_id === personaId && c.medio !== 'descarte'
    && ((c.fecha || '') > dia || (c.fecha === dia && (dia === desde || !c.creado || Date.parse(c.creado) >= Date.parse(desde)))));
}
// Que tema queda anotado al escribirle a cada parte de una combinacion
export const sobreDe = (op, comoVende) => (comoVende ? `Comprador para su ${nombreVehiculo(autoDeOportunidad(op))}` : nombreVehiculo(autoDeOportunidad(op)));

// La fecha propia de una combinacion, salvo que ya se haya hablado con esa persona ese dia o despues
const fechaPendiente = (op, p) => {
  const f = op.fila?.proximo_contacto;
  return f && !(f <= hoy() && hablaronDesde(p.id, f)) ? f : null;
};
// Una combinacion nueva se programa sola (ver "programada"), salvo que ya se haya hablado con la persona desde que aparecio
// o que a la combinacion se le haya puesto una fecha para mas adelante
const nuevaPendiente = (op, p) => {
  if (op.estado !== 'nueva') return false;
  if (op.fila?.proximo_contacto && op.fila.proximo_contacto > hoy()) return false;
  return !yaHablaron(op, p);
};

// Coincidencias en curso de una persona (autos para quien compra, compradores para quien vende), mejores primero
const EN_CURSO = ['nueva', 'contactado', 'negociando'];
export function coincidenciasDe(id) {
  return oportunidades().filter(op => EN_CURSO.includes(op.estado) && (op.comprador.id === id || op.oferente?.id === id));
}
// ¿Ya se hablo con esta persona despues de que entro el auto (o el comprador, si es alguien que vende)?
// No importa cuando se cargo a la persona: si se anoto que se le hablo ayer y no entro nada despues, ya esta.
export function yaHablaron(op, p) {
  const otro = op.oferente?.id === p.id ? op.comprador : op.vehiculo || op.oferente;
  return hablaronDesde(p.id, otro.creado || '0000-00-00');
}
// Que dia toca contactar por una combinacion nueva: el dia habil siguiente a cuando se cargo. Si recien se
// mostro despues de ese dia (cambio lo que busca, o el vendedor no habia entrado), el siguiente a ese.
export function programada(op) {
  const { cargada, avisado } = controlOportunidad(op);
  const dia = cargada ? proximoHabil(diaLocal(cargada)) : hoy();
  return avisado && diaLocal(avisado) > dia ? proximoHabil(diaLocal(avisado)) : dia;
}
// Lo pendiente de cada persona (Map id -> ficha). Se recalcula solo si cambiaron los datos o el dia.
// - puesta: la fecha que le puso el equipo (en su ficha o en una combinacion), la mas cercana
// - programadas: los dias que el CRM programo solo, por cada combinacion nueva
// - grupo: 'vencido' | 'hoy' | 'futuro' por la fecha puesta. Sin fecha puesta: 'hoy' el dia programado y, antes o
//   despues de ese dia, 'coinciden' (tiene coincidencias y nadie lo contacto). '' = no hay que contactarlo.
const memo = { version: -1, dia: '', fichas: null };
function pendientes() {
  if (memo.version === versionDatos() && memo.dia === hoy()) return memo.fichas;
  const fichas = new Map();
  const ficha = i => {
    if (!fichas.has(i.id)) fichas.set(i.id, { persona: i, puesta: null, programadas: [], autos: [], nuevas: 0, coincidencias: 0, entro: '' });
    return fichas.get(i.id);
  };
  const poner = (f, fecha) => { if (fecha && (!f.puesta || fecha < f.puesta)) f.puesta = fecha; };
  for (const i of filas('interesados')) if (i.proximo_contacto) poner(ficha(i), i.proximo_contacto);
  for (const op of oportunidades()) {
    if (!EN_CURSO.includes(op.estado)) continue;
    const auto = autoDeOportunidad(op);
    for (const [p, comoVende] of [[op.comprador, false], [op.oferente, true]]) {
      if (!p) continue;
      const f = ficha(p);
      const nueva = nuevaPendiente(op, p);
      const suya = fechaPendiente(op, p);
      f.coincidencias++;
      poner(f, suya);
      if (nueva) {
        f.nuevas++;
        if (!suya) f.programadas.push(programada(op));
        const entro = (comoVende ? op.comprador : op.vehiculo || op.oferente).creado || '';
        if (entro > f.entro) f.entro = entro;
      }
      f.autos.push({ auto, vehiculo: op.vehiculo, nueva, comoVende, clave: op.clave, fecha: suya || (nueva ? programada(op) : null) });
    }
  }
  for (const f of fichas.values()) {
    f.programadas.sort();
    // La fecha que vale: la puesta; si no hay, la programada para hoy o la proxima
    f.fecha = f.puesta || f.programadas.find(d => d >= hoy()) || null;
    f.grupo = f.puesta ? (f.puesta < hoy() ? 'vencido' : f.puesta === hoy() ? 'hoy' : 'futuro') : f.fecha === hoy() ? 'hoy' : f.nuevas ? 'coinciden' : '';
  }
  Object.assign(memo, { version: versionDatos(), dia: hoy(), fichas });
  return fichas;
}
export const fechaPuesta = id => pendientes().get(id)?.puesta || null;

// En que esta una combinacion para una persona, en pocas palabras
export function situacion(op, p) {
  const f = fechaPendiente(op, p);
  if (f) { const c = cuandoContactar(f); return { clave: c.clave, texto: f < hoy() ? `Había que hablarle el ${fmtFecha(f).slice(0, 5)}` : `Vuelve a hablarle: ${c.texto.toLowerCase()}` }; }
  if (nuevaPendiente(op, p)) {
    const dia = programada(op);
    if (dia < hoy() || fechaPuesta(p.id)) return { clave: 'futuro', texto: 'Todavía sin hablar' };
    return { clave: dia === hoy() ? 'hoy' : 'futuro', texto: `Para contactar: ${cuandoContactar(dia).texto.toLowerCase()}` };
  }
  const u = ultimoContacto(p.id);
  return u ? { clave: 'hecho', texto: `Ya le habló el ${fmtFecha(u.fecha).slice(0, 5)}` } : { clave: 'futuro', texto: 'Todavía sin hablar' };
}

// Fecha para contactar a cada persona, la puesta o la que programo el CRM (Map id -> 'aaaa-mm-dd')
export function fechasDeContacto() {
  return new Map([...pendientes()].filter(([, f]) => f.fecha).map(([id, f]) => [id, f.fecha]));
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

// A quien tiene que contactar una persona del equipo: por fecha, y los que coinciden sin fecha puesta con lo
// cargado ultimo arriba. soloSuyos: sin los clientes que no tienen vendedor asignado.
const ORDEN = ['vencido', 'hoy', 'coinciden', 'futuro'];
export function agendaDe(userId, { todos = false, soloSuyos = false } = {}) {
  const { visible } = filtroVisibles();
  const mio = i => todos || i.vendedor_id === userId || (!i.vendedor_id && !soloSuyos);
  const peso = (x, f) => (f.fecha && x.fecha === f.fecha ? 0 : x.nueva ? 1 : 2); // primero el auto por el que toca
  return [...pendientes().values()].filter(f => f.grupo && visible(f.persona) && mio(f.persona))
    .map(f => ({ ...f, autos: [...f.autos].sort((x, y) => peso(x, f) - peso(y, f)), ultimo: ultimoContacto(f.persona.id) }))
    .sort((a, b) => ORDEN.indexOf(a.grupo) - ORDEN.indexOf(b.grupo)
      || (a.grupo === 'coinciden' ? b.entro.localeCompare(a.entro) : a.fecha.localeCompare(b.fecha))
      || b.nuevas - a.nuevas || (a.persona.nombre || '').localeCompare(b.persona.nombre || ''));
}

// Que esta buscando u ofreciendo (cuando todavia no hay un auto enlazado)
export const queBusca = i => (esOferente(i) ? `Vende: ${textoOferta(i)}` : `Busca: ${textoBusqueda(i)}`);
