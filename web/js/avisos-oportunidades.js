// Le avisa al vendedor cuando aparece una oportunidad nueva para el:
// contador en el menu, aviso en pantalla y notificacion del navegador.
import { oportunidades, esMia, autoDeOportunidad, nombreVehiculo, guardarOportunidad, responsableDelAuto } from './negocio.js';
import { aviso, hoy, fmtFecha, diasHasta, diaSemana, DIAS_SEMANA } from './util.js';
import { agendaDe, programada, fechaPuesta } from './agenda.js';
import { nombreMiembro } from './equipo.js';

export function oportunidadesNuevasDe(userId) {
  return oportunidades().filter(op => op.estado === 'nueva' && esMia(op, userId));
}

// Al que acaba de cargar el auto (o el cliente) se le avisa con quienes coincide, aunque los atienda otro
const reciente = x => Date.now() - Date.parse(x.creado) < 600000;
const cargadoPor = (x, userId) => reciente(x) && (x.creado_por ?? userId) === userId; // recien cargado aca: todavia sin creado_por
const lista = (nombres, max = 4) => {
  const n = [...new Set(nombres)];
  return n.length > max ? `${n.slice(0, max).join(', ')} y ${n.length - max} más` : n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0];
};
function cuandoSera(f) {
  const d = diasHasta(f);
  return d === 0 ? 'hoy' : d === 1 ? 'mañana' : `el ${DIAS_SEMANA[diaSemana(f)]} ${fmtFecha(f).slice(0, 5)}`;
}

// Un solo aviso por auto cargado, con todos los clientes que coinciden (o por cliente cargado, con sus autos)
function avisosDe(ops, userId) {
  const grupos = new Map();
  for (const op of ops) {
    const auto = op.vehiculo || op.oferente;
    const porCliente = Date.parse(op.comprador.creado) > Date.parse(auto.creado);
    const k = porCliente ? op.comprador.id : auto.id;
    if (!grupos.has(k)) grupos.set(k, { porCliente, ops: [] });
    grupos.get(k).ops.push(op);
  }
  return [...grupos.values()].map(({ porCliente, ops: suyas }) => {
    const op = suyas[0];
    const n = suyas.length;
    // Quien ya tiene una fecha puesta por el equipo queda para ese dia
    const varios = n > 1 && !porCliente;
    const libres = suyas.filter(o => !fechaPuesta(o.comprador.id)).length;
    const programado = !libres ? (varios ? 'Ya tienen fecha para contactarlos.' : `Ya tiene fecha para contactarlo: ${cuandoSera(fechaPuesta(op.comprador.id))}.`)
      : `Quedó programado contactar${varios ? 'los' : 'lo'} ${cuandoSera(programada(op))}${libres < n && varios ? ', salvo a los que ya tienen fecha' : ''}.`;
    if (porCliente) {
      return { destino: `#/interesado/${op.comprador.id}`,
        texto: `${op.comprador.nombre || 'El cliente'} coincide con ${n === 1 ? '1 auto' : `${n} autos`}: ${lista(suyas.map(o => nombreVehiculo(autoDeOportunidad(o))))}. ${programado}` };
    }
    const resp = responsableDelAuto(op);
    const cliente = ({ comprador: c }) => `${c.nombre || 'Sin nombre'}${c.vendedor_id && c.vendedor_id !== userId ? ` (lo atiende ${nombreMiembro(c.vendedor_id)})` : ''}`;
    return { destino: op.vehiculo ? `#/vehiculo/${op.vehiculo.id}/interesados` : `#/interesado/${op.oferente.id}`,
      texto: `${nombreVehiculo(autoDeOportunidad(op))}${op.oferente ? ` (lo vende ${op.oferente.nombre || 'un particular'})` : ''} coincide con ${n === 1 ? '1 cliente' : `${n} clientes`}: ${lista(suyas.map(cliente))}. ${programado}${
        resp && resp.id !== userId ? ` Responsable del auto: ${resp.nombre}.` : ''}` };
  });
}

export function crearAvisador(userId) {
  const clave = `engel-op-vistas-${userId}`;
  let vistas;
  try { vistas = new Set(JSON.parse(localStorage.getItem(clave)) || []); } catch { vistas = new Set(); }
  let primera = true;

  // Para el control de los administradores: queda guardado cuando el CRM le mostro
  // al vendedor cada oportunidad nueva suya (solo con la pantalla a la vista).
  const registradas = new Set();
  const registrarAvisos = () => {
    if (document.hidden) return;
    for (const op of oportunidades()) {
      if (op.estado !== 'nueva' || op.fila?.avisado || registradas.has(op.clave) || !esMia(op, userId)) continue;
      registradas.add(op.clave);
      guardarOportunidad(op.clave, { avisado: new Date().toISOString(), avisado_a: userId });
    }
  };
  document.addEventListener('visibilitychange', () => setTimeout(registrarAvisos, 0));

  return function revisar() {
    setTimeout(registrarAvisos, 0);
    const nuevas = oportunidadesNuevasDe(userId);
    const sinVer = oportunidades().filter(op => op.estado === 'nueva' && !vistas.has(op.clave)
      && (esMia(op, userId) || cargadoPor(op.vehiculo || op.oferente, userId) || cargadoPor(op.comprador, userId)));
    if (primera) avisoDelDia(userId);
    if (sinVer.length) {
      if (!primera) {
        const avisos = avisosDe(sinVer, userId);
        for (const { texto, destino } of avisos.slice(0, 3)) {
          aviso(texto, 'info', 15000, { texto: 'Ver', hacer: () => { location.hash = destino; } });
          notificar('Coincidencia nueva', texto, destino);
        }
        if (avisos.length > 3) aviso(`Hay ${avisos.length - 3} más con coincidencias.`, 'info', 15000, { texto: 'Ver todas', hacer: () => { location.hash = '#/oportunidades'; } });
      }
      sinVer.forEach(op => vistas.add(op.clave));
      try { localStorage.setItem(clave, JSON.stringify([...vistas].slice(-3000))); } catch { /* sin espacio */ }
    }
    primera = false;
    return nuevas.length;
  };
}

// Al entrar, una vez por dia: a quien hay que contactar hoy y por que auto
function avisoDelDia(userId) {
  const clave = `engel-agenda-aviso-${userId}`;
  try { if (localStorage.getItem(clave) === hoy()) return; } catch { /* sin almacenamiento */ }
  const deHoy = agendaDe(userId).filter(f => f.grupo === 'vencido' || f.grupo === 'hoy');
  if (!deHoy.length) return;
  const nombres = deHoy.slice(0, 3).map(f => `${f.persona.nombre || 'Sin nombre'}${f.autos[0] ? ` (${nombreVehiculo(f.autos[0].auto)})` : ''}`);
  const resto = deHoy.length - nombres.length;
  const lista = resto > 0 ? `${nombres.join(', ')} y ${resto} más` : nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0];
  const texto = `Hoy tenés que contactar a ${deHoy.length === 1 ? '' : `${deHoy.length}: `}${lista}. Están en el Panel, lo más urgente primero.`;
  aviso(texto, 'info', 10000);
  notificar('Para contactar hoy', texto, '#/');
  try { localStorage.setItem(clave, hoy()); } catch { /* sin almacenamiento */ }
}

export function notificar(titulo, cuerpo, destino = '#/oportunidades') {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
  try {
    const n = new Notification(titulo, { body: cuerpo, icon: 'img/favicon.png', tag: `engel-${destino}` });
    n.onclick = () => { window.focus(); location.hash = destino; n.close(); };
  } catch { /* algunos celulares no permiten notificaciones sin instalar la app */ }
}

export const notificacionesDisponibles = () => 'Notification' in window;
export const notificacionesActivas = () => 'Notification' in window && Notification.permission === 'granted';
export async function pedirNotificaciones() {
  if (!('Notification' in window)) return false;
  return (await Notification.requestPermission()) === 'granted';
}
