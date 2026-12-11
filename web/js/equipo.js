// Equipo: un administrador elige, para cada usuario, de quienes ve la actividad
// (puede ser mas de una persona). Se ve lo que cada uno tiene para hacer y lo que hizo.
import { filas, porId } from './datos.js';
import { oportunidades, responsablesDe } from './negocio.js';
import { filtroVisibles, MEDIOS } from './contactos.js';
import { hoy, aviso } from './util.js';
import { notificar } from './avisos-oportunidades.js';

const miembro = id => filas('miembros').find(x => x.user_id === id);
export const nombreMiembro = id => { const m = miembro(id); return m ? m.nombre || m.email : 'Usuario borrado'; };
// Personas activas cuya actividad ve este usuario. Un administrador ve a todos,
// salvo que le hayan elegido personas puntuales.
export function seguidosPor(userId) {
  const yo = miembro(userId);
  const elegidos = (yo?.sigue || []).map(miembro).filter(m => m && m.activo && m.user_id !== userId);
  if (elegidos.length || yo?.rol !== 'admin') return elegidos;
  return filas('miembros').filter(m => m.activo && m.user_id !== userId);
}

export function actividadDe(userId) {
  const { visible } = filtroVisibles();
  const hoyIso = hoy();
  const agenda = filas('interesados').filter(i => i.vendedor_id === userId && visible(i) && i.proximo_contacto)
    .sort((a, b) => a.proximo_contacto.localeCompare(b.proximo_contacto));
  const hecho = filas('contactos').filter(c => c.creado_por === userId)
    .sort((a, b) => String(b.creado || b.fecha).localeCompare(String(a.creado || a.fecha)));
  return {
    porContactar: oportunidades({ de: 'todas' }).filter(op => op.estado === 'nueva' && responsablesDe(op).includes(userId)),
    paraHoy: agenda.filter(i => i.proximo_contacto <= hoyIso),
    proximos: agenda.filter(i => i.proximo_contacto > hoyIso),
    hecho,
    hechoHoy: hecho.filter(c => c.fecha === hoyIso && c.medio !== 'descarte'),
  };
}

// Aviso cada vez que alguien del equipo anota un contacto
export function crearAvisadorEquipo(userId) {
  const clave = `engel-equipo-vistos-${userId}`;
  let vistos;
  try { vistos = new Set(JSON.parse(localStorage.getItem(clave)) || []); } catch { vistos = new Set(); }
  let primera = true;
  return function revisar() {
    const gente = seguidosPor(userId);
    const menu = document.getElementById('menu-equipo');
    if (menu) menu.hidden = !gente.length;
    const ids = new Set(gente.map(m => m.user_id));
    const nuevos = filas('contactos').filter(c => ids.has(c.creado_por) && !vistos.has(c.id));
    if (!primera) {
      for (const c of nuevos.slice(0, 3)) {
        const cliente = porId('interesados', c.interesado_id);
        const texto = c.medio === 'descarte'
          ? `${nombreMiembro(c.creado_por)} descartó a ${cliente?.nombre || 'un cliente'}`
          : `${nombreMiembro(c.creado_por)} contactó a ${cliente?.nombre || 'un cliente'} (${MEDIOS[c.medio] || c.medio})`;
        aviso(texto, 'info', 6000);
        notificar('Actividad del equipo', texto, '#/equipo');
      }
    }
    if (nuevos.length) {
      nuevos.forEach(c => vistos.add(c.id));
      try { localStorage.setItem(clave, JSON.stringify([...vistos].slice(-3000))); } catch { /* sin espacio */ }
    }
    primera = false;
  };
}
