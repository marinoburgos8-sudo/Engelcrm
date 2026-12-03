// Le avisa al vendedor cuando aparece una oportunidad nueva para el:
// contador en el menu, aviso en pantalla y notificacion del navegador.
import { oportunidades, esMia, autoDeOportunidad, nombreVehiculo } from './negocio.js';
import { aviso } from './util.js';

export function oportunidadesNuevasDe(userId) {
  return oportunidades().filter(op => op.estado === 'nueva' && esMia(op, userId));
}

export function crearAvisador(userId) {
  const clave = `engel-op-vistas-${userId}`;
  let vistas;
  try { vistas = new Set(JSON.parse(localStorage.getItem(clave)) || []); } catch { vistas = new Set(); }
  let primera = true;

  return function revisar() {
    const nuevas = oportunidadesNuevasDe(userId);
    const sinVer = nuevas.filter(op => !vistas.has(op.clave));
    if (sinVer.length) {
      if (primera) {
        aviso(`Tenés ${sinVer.length} oportunidad${sinVer.length > 1 ? 'es nuevas' : ' nueva'} para contactar (menú Oportunidades)`, 'info', 7000);
      } else {
        for (const op of sinVer.slice(0, 3)) {
          const texto = `${op.comprador.nombre || 'Un cliente'} busca algo como ${nombreVehiculo(autoDeOportunidad(op))}${op.oferente ? ` que ofrece ${op.oferente.nombre || 'un particular'}` : ''}`;
          aviso(`Oportunidad nueva: ${texto}`, 'info', 8000);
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

function notificar(titulo, cuerpo, destino = '#/oportunidades') {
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
