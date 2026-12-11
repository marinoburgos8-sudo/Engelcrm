// Supervision: cada usuario puede tener un supervisor (lo asigna un administrador).
// El supervisor ve la actividad de su gente y recibe avisos.
import { filas, porId } from './datos.js';
import { oportunidades, responsablesDe, controlOportunidad } from './negocio.js';
import { filtroVisibles, MEDIOS } from './contactos.js';
import { hoy, diaLocal, aviso } from './util.js';
import { notificar } from './avisos-oportunidades.js';

export const supervisadosDe = userId => filas('miembros').filter(m => m.activo && m.supervisor_id === userId && m.user_id !== userId);
export const nombreMiembro = id => { const m = filas('miembros').find(x => x.user_id === id); return m ? m.nombre || m.email : 'Usuario borrado'; };

// Todo lo que el supervisor necesita saber de una persona
export function estadoDe(userId) {
  const { visible } = filtroVisibles();
  const hoyIso = hoy();
  const ops = oportunidades({ de: 'todas' }).filter(op => responsablesDe(op).includes(userId) && op.estado === 'nueva')
    .map(op => ({ ...op, ctl: controlOportunidad(op) }));
  const cargadaAntes = op => op.ctl.cargada && diaLocal(op.ctl.cargada) < hoyIso;
  const clientes = filas('interesados').filter(i => i.vendedor_id === userId && visible(i));
  const agenda = clientes.filter(i => i.proximo_contacto).sort((a, b) => a.proximo_contacto.localeCompare(b.proximo_contacto));
  const actividad = filas('contactos').filter(c => c.creado_por === userId)
    .sort((a, b) => String(b.creado || b.fecha).localeCompare(String(a.creado || a.fecha)));
  return {
    sinVer: ops.filter(op => !op.ctl.avisado),
    // Oportunidades de dias anteriores que siguen sin contactar: eso es trabajo atrasado
    atrasadas: ops.filter(cargadaAntes),
    nuevasHoy: ops.filter(op => !cargadaAntes(op)),
    vencidos: agenda.filter(i => i.proximo_contacto < hoyIso),
    deHoy: agenda.filter(i => i.proximo_contacto === hoyIso),
    proximos: agenda.filter(i => i.proximo_contacto > hoyIso),
    actividad,
    contactosHoy: actividad.filter(c => c.fecha === hoyIso && c.medio !== 'descarte'),
  };
}
// Pendientes que requieren atencion (para el contador del menu)
export const alertasDe = e => e.atrasadas.length + e.vencidos.length;

// Avisos al supervisor: cada contacto nuevo que anota su gente y un resumen al entrar
export function crearAvisadorSupervision(userId) {
  const clave = `engel-sup-vistos-${userId}`;
  let vistos;
  try { vistos = new Set(JSON.parse(localStorage.getItem(clave)) || []); } catch { vistos = new Set(); }
  let primera = true;
  return function revisar() {
    const gente = supervisadosDe(userId);
    const menu = document.getElementById('menu-supervision');
    if (menu) menu.hidden = !gente.length;
    if (!gente.length) return 0;
    const ids = new Set(gente.map(m => m.user_id));
    const estados = gente.map(m => estadoDe(m.user_id));
    const alertas = estados.reduce((n, e) => n + alertasDe(e), 0);
    const nuevos = filas('contactos').filter(c => ids.has(c.creado_por) && !vistos.has(c.id));
    if (primera) {
      if (alertas) aviso(`Tu equipo tiene ${alertas} pendiente${alertas > 1 ? 's' : ''} atrasado${alertas > 1 ? 's' : ''} (menú Supervisión)`, 'info', 7000);
    } else {
      for (const c of nuevos.slice(0, 3)) {
        const cliente = porId('interesados', c.interesado_id);
        const texto = c.medio === 'descarte'
          ? `${nombreMiembro(c.creado_por)} descartó a ${cliente?.nombre || 'un cliente'}`
          : `${nombreMiembro(c.creado_por)} contactó a ${cliente?.nombre || 'un cliente'} (${MEDIOS[c.medio] || c.medio})`;
        aviso(texto, 'info', 6000);
        notificar('Actividad de tu equipo', texto, '#/supervision');
      }
    }
    if (nuevos.length) {
      nuevos.forEach(c => vistos.add(c.id));
      try { localStorage.setItem(clave, JSON.stringify([...vistos].slice(-3000))); } catch { /* sin espacio */ }
    }
    primera = false;
    return alertas;
  };
}
