// Leer un PDF de multas y cargarlo en Infracciones (lo usan la pantalla de
// Infracciones y el papel "Multas" de cada vehiculo)
import { filas, guardar, porId } from './datos.js';
import { esc, uuid, aviso, dialogo } from './util.js';
import { textoPDF, leerMultas, planCarga, dominioDeNombre, textoARBA, fmtPesos } from './multas-pdf.js';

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
  for (const p of plan.filter(Boolean)) {
    if (p.nuevo) guardar('infracciones', { id: uuid(), ...p.fila, creado: new Date().toISOString() });
    else guardar('infracciones', p.fila);
  }
}

export const explicarLectura = r => r.arba ? (r.arba.dominio ? '' : 'Es un aviso de deuda de ARBA pero no encontré la patente: escribila en "Dominio" y volvé a elegir el PDF.')
  : r.error ? 'No se pudo abrir el PDF (puede estar dañado o tener contraseña).'
  : r.sinTexto ? 'Este PDF es una imagen (un escaneo o una foto): no tiene texto para leer. Cargalas a mano.'
    : r.sinMultas ? 'El informe dice que no tiene multas.'
      : r.grupos.length ? '' : 'No encontré multas en este PDF. Si tiene, cargalas a mano.';

// Al subir un PDF al papel "Multas" o "Patentes" de un vehiculo: se lee y se ofrece cargarlo
export async function ofrecerMultasDelPapel(file, vehiculoId) {
  if (!esPDF(file)) return;
  const dominio = porId('vehiculos', vehiculoId)?.dominio || '';
  const r = await analizarArchivo(file, dominio);
  if (r.arba) { await ofrecerARBA(r, file.name, vehiculoId, dominio); return; }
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

// Aviso de deuda de ARBA: se anota en el papel "Patentes" y, si hay deuda, en Infracciones
async function ofrecerARBA(r, archivo, vehiculoId, dominio) {
  const a = r.arba;
  const dom = a.dominio || dominio;
  if (!dom) { aviso(`${archivo}: es un aviso de deuda de ARBA pero no encontré la patente`, 'error', 7000); return; }
  const plan = planCarga(r.grupos.map(g => ({ ...g, dominio: dom })), filas('infracciones'), archivo);
  const nota = a.total ? `Debe ${fmtPesos(a.total)} en ARBA${a.fecha ? ` (al ${a.fecha})` : ''}${a.multas ? `, de eso ${fmtPesos(a.multas)} de multas` : ''}`
    : `Sin deuda en ARBA${a.fecha ? ` al ${a.fecha}` : ''}`;
  const estado = a.total ? 'en_proceso' : 'listo';
  const ok = await dialogo({
    titulo: 'Aviso de deuda de ARBA (patentes)',
    aceptar: 'Anotar',
    html: `${a.dominio && dominio && a.dominio !== dominio ? `<p class="error">Ojo: el aviso es de <b>${esc(a.dominio)}</b> y este vehículo es <b>${esc(dominio)}</b>.</p>` : ''}
      <p><b>${esc(dom)}</b> · ${esc(textoARBA(a))}</p>
      ${a.conceptos.length ? `<ul class="lista-multas-pdf">${a.conceptos.map(c => `<li>${esc(c.nombre)}: ${esc(fmtPesos(c.monto))}</li>`).join('')}</ul>` : ''}
      <p class="chico">Se anota en el papel <b>Patentes</b>: "${esc(nota)}" (${a.total ? 'En proceso' : 'Listo'}).
      ${plan[0] ? (plan[0].salda ? 'La deuda de ARBA que figuraba en Infracciones se marca como pagada.'
        : plan[0].nuevo ? 'También se carga en Infracciones como "ARBA (patentes)".' : 'Se actualiza la deuda de ARBA en Infracciones.') : ''}</p>`,
  });
  if (ok === null) return;
  guardar('documentos', { vehiculo_id: vehiculoId, item: 'patentes', estado, observaciones: nota });
  aplicarPlan(plan);
  aviso('Anotado');
}
