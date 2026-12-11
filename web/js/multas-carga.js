// Leer un PDF de multas y cargarlo en Infracciones (lo usan la pantalla de
// Infracciones y el papel "Multas" de cada vehiculo)
import { filas, guardar } from './datos.js';
import { esc, uuid, aviso, dialogo } from './util.js';
import { textoPDF, leerMultas, planCarga, dominioDeNombre } from './multas-pdf.js';

export const jurisdiccionesConocidas = () =>
  [...new Set([...filas('municipios').map(m => m.nombre), ...filas('infracciones').map(i => i.municipio)].filter(Boolean))];

export const esPDF = f => /\.pdf$/i.test(f.name || '') || f.type === 'application/pdf';

export async function analizarArchivo(file, dominio = '') {
  try {
    const lineas = await textoPDF(file);
    return { archivo: file.name, ...leerMultas(lineas, { dominio: dominio || dominioDeNombre(file.name), jurisdicciones: jurisdiccionesConocidas() }) };
  } catch (e) {
    console.warn('No se pudo leer el PDF', e);
    return { archivo: file.name, grupos: [], error: true };
  }
}

export function aplicarPlan(plan) {
  for (const p of plan) {
    if (p.nuevo) guardar('infracciones', { id: uuid(), ...p.fila, creado: new Date().toISOString() });
    else guardar('infracciones', p.fila);
  }
}

export const explicarLectura = r => r.error ? 'No se pudo abrir el PDF (puede estar dañado o tener contraseña).'
  : r.sinTexto ? 'Este PDF es una imagen (un escaneo o una foto): no tiene texto para leer. Cargalas a mano.'
    : r.sinMultas ? 'El informe dice que no tiene multas.'
      : r.grupos.length ? '' : 'No encontré multas en este PDF. Si tiene, cargalas a mano.';

// Al subir un PDF al papel "Multas" de un vehiculo: se lee y se ofrece cargarlo
export async function ofrecerMultasDelPapel(file, dominio) {
  if (!esPDF(file)) return;
  const r = await analizarArchivo(file, dominio);
  const motivo = explicarLectura(r);
  if (motivo) { if (!r.error) aviso(`${file.name}: ${motivo}`, 'info', 7000); return; }
  const grupos = r.grupos.map(g => ({ ...g, dominio: g.dominio || dominio })).filter(g => g.dominio);
  if (!grupos.length) return;
  const plan = planCarga(grupos, filas('infracciones'), file.name);
  const ok = await dialogo({
    titulo: 'Multas encontradas en el PDF',
    aceptar: 'Cargar en Infracciones',
    html: `<ul class="lista-multas-pdf">${plan.map((p, i) => `<li><b>${esc(grupos[i].dominio)}</b> · ${esc(grupos[i].jurisdiccion)}:
      ${grupos[i].cantidad} acta${grupos[i].cantidad === 1 ? '' : 's'}${p.nuevo ? '' : ` <span class="chico">(ya estaba con ${p.antes}: se actualiza)</span>`}</li>`).join('')}</ul>`,
  });
  if (ok === null) return;
  aplicarPlan(plan);
  aviso('Multas cargadas en Infracciones');
}
