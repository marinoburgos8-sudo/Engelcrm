// Equipo: un administrador elige, para cada usuario, de quienes ve la actividad
// (puede ser mas de una persona; un administrador sin nadie elegido ve a todos).
// Se ve lo que hizo cada uno, dia por dia, y lo que tiene para hacer.
import { filas, porId } from './datos.js';
import { oportunidades, responsablesDe, etiquetaVehiculo, esOferente, textoBusqueda, textoOferta } from './negocio.js';
import { filtroVisibles, MEDIOS } from './contactos.js';
import { hoy, sumarDias, diaLocal, aviso, ZONA } from './util.js';
import { notificar } from './avisos-oportunidades.js';

const miembro = id => filas('miembros').find(x => x.user_id === id);
export const nombreMiembro = id => { const m = miembro(id); return m ? m.nombre || m.email : 'Usuario borrado'; };

export function seguidosPor(userId) {
  const yo = miembro(userId);
  const elegidos = (yo?.sigue || []).map(miembro).filter(m => m && m.activo && m.user_id !== userId);
  if (elegidos.length || yo?.rol !== 'admin') return elegidos;
  return filas('miembros').filter(m => m.activo && m.user_id !== userId);
}

// Primer dia del periodo: 1 = hoy, 7 = ultimos 7 dias...
export const desdeDias = n => sumarDias(hoy(), -(n - 1));
const hora = ts => (ts ? new Date(ts).toLocaleTimeString('es-AR', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false }) : '');

// Todo lo que hizo una persona desde "desde" (aaaa-mm-dd), del mas nuevo al mas viejo
export function hechoPor(userId, desde) {
  const ev = [];
  for (const c of filas('contactos')) {
    if (c.creado_por !== userId || (c.fecha || '') < desde) continue;
    ev.push({ tipo: c.medio === 'descarte' ? 'descarte' : 'contacto', dia: c.fecha, orden: c.creado || c.fecha, hora: hora(c.creado),
      medio: MEDIOS[c.medio] || c.medio, cliente: porId('interesados', c.interesado_id), sobre: c.sobre, nota: c.nota });
  }
  for (const i of filas('interesados')) {
    if (i.creado_por !== userId || !i.creado || diaLocal(i.creado) < desde) continue;
    ev.push({ tipo: 'cliente', dia: diaLocal(i.creado), orden: i.creado, hora: hora(i.creado), cliente: i,
      sobre: esOferente(i) ? `Vende: ${textoOferta(i)}` : `Busca: ${textoBusqueda(i)}` });
  }
  // Autos: si en un dia cargo muchos (importacion), una sola linea
  const autosPorDia = new Map();
  for (const v of filas('vehiculos')) {
    if (v.creado_por !== userId || !v.creado || diaLocal(v.creado) < desde) continue;
    const d = diaLocal(v.creado);
    if (!autosPorDia.has(d)) autosPorDia.set(d, []);
    autosPorDia.get(d).push(v);
  }
  for (const [dia, autos] of autosPorDia) {
    autos.sort((a, b) => String(b.creado).localeCompare(String(a.creado)));
    if (autos.length > 5) ev.push({ tipo: 'autos', dia, orden: autos[0].creado, hora: hora(autos[0].creado), cantidad: autos.length });
    else for (const v of autos) ev.push({ tipo: 'auto', dia, orden: v.creado, hora: hora(v.creado), auto: v });
  }
  for (const s of filas('ventas')) {
    if (s.creado_por !== userId || !s.creado || diaLocal(s.creado) < desde) continue;
    ev.push({ tipo: 'venta', dia: diaLocal(s.creado), orden: s.creado, hora: hora(s.creado), venta: s,
      texto: `${etiquetaVehiculo(porId('vehiculos', s.vehiculo_id))}${s.cliente_nombre ? ` a ${s.cliente_nombre}` : ''}` });
  }
  ev.sort((a, b) => b.dia.localeCompare(a.dia) || String(b.orden).localeCompare(String(a.orden)));
  const cuenta = t => ev.filter(e => e.tipo === t).length;
  return {
    eventos: ev,
    totales: {
      contactos: cuenta('contacto'), clientes: cuenta('cliente'), ventas: cuenta('venta'),
      autos: cuenta('auto') + ev.filter(e => e.tipo === 'autos').reduce((n, e) => n + e.cantidad, 0),
    },
  };
}

// Lo que tiene para hacer: contactos agendados para hoy (o antes) y oportunidades nuevas
export function paraHacer(userId) {
  const { visible } = filtroVisibles();
  const hoyIso = hoy();
  const agenda = filas('interesados').filter(i => i.vendedor_id === userId && visible(i) && i.proximo_contacto)
    .sort((a, b) => a.proximo_contacto.localeCompare(b.proximo_contacto));
  return {
    paraHoy: agenda.filter(i => i.proximo_contacto <= hoyIso),
    proximos: agenda.filter(i => i.proximo_contacto > hoyIso),
    porContactar: oportunidades({ de: 'todas' }).filter(op => op.estado === 'nueva' && responsablesDe(op).includes(userId)),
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
