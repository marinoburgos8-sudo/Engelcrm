// Le avisa al vendedor cuando aparece una oportunidad nueva para el:
// contador en el menu, aviso en pantalla y notificacion del navegador.
import { oportunidades, esMia, autoDeOportunidad, nombreVehiculo, guardarOportunidad, responsableDelAuto } from './negocio.js';
import { aviso, hoy } from './util.js';
import { agendaDe } from './agenda.js';

export function oportunidadesNuevasDe(userId) {
  return oportunidades().filter(op => op.estado === 'nueva' && esMia(op, userId));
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
    for (const op of oportunidades({ de: 'todas' })) {
      if (op.estado !== 'nueva' || op.fila?.avisado || registradas.has(op.clave) || !esMia(op, userId)) continue;
      registradas.add(op.clave);
      guardarOportunidad(op.clave, { avisado: new Date().toISOString(), avisado_a: userId });
    }
  };
  document.addEventListener('visibilitychange', () => setTimeout(registrarAvisos, 0));

  return function revisar() {
    setTimeout(registrarAvisos, 0);
    const nuevas = oportunidadesNuevasDe(userId);
    const sinVer = nuevas.filter(op => !vistas.has(op.clave));
    if (primera) avisoDelDia(userId);
    if (sinVer.length) {
      if (!primera) {
        for (const op of sinVer.slice(0, 3)) {
          const quien = op.comprador.nombre || 'un cliente';
          const resp = responsableDelAuto(op);
          const texto = `Contactá a ${quien}: busca ${nombreVehiculo(autoDeOportunidad(op))}${op.oferente ? ` (lo vende ${op.oferente.nombre || 'un particular'})` : ' (lo tenemos en stock)'}${resp && resp.id !== userId ? `. Responsable del auto: ${resp.nombre}` : ''}`;
          aviso(`Oportunidad nueva. ${texto}`, 'info', 9000);
          notificar('Oportunidad nueva', texto, `#/interesado/${op.comprador.id}`);
        }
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
  const deHoy = agendaDe(userId, { diasAdelante: 0 });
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
