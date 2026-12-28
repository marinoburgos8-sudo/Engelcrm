import { buscar, porId } from '../datos.js';
import { esc, fmtFechaHora, fmtFecha } from '../util.js';
import { etiquetaVehiculo } from '../negocio.js';
import { DOC_ITEMS } from '../constantes.js';
import { app } from '../estado-app.js';
import { explicarError } from '../db.js';

const NOMBRES = {
  vehiculos: 'Vehículo', ventas: 'Venta', permutas: 'Permuta', documentos: 'Papeles', archivos: 'Archivo', fotos: 'Foto',
  interesados: 'Interesado', infracciones: 'Infracción', municipios: 'Página de multas', config: 'Ajuste', miembros: 'Usuario', oportunidades: 'Oportunidad',
};
const CAMPOS_OCULTOS = ['id', 'creado', 'actualizado', 'creado_por', 'vehiculo_id', 'venta_id'];

let tablaFiltro = '';

export default function historial(cont) {
  cont.innerHTML = `
    <h1>Historial de cambios</h1>
    <div class="filtros">
      <select id="tabla" aria-label="Qué mostrar"><option value="">Todo</option>
        ${Object.entries(NOMBRES).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select>
    </div>
    <div id="lista"><p class="chico">Cargando…</p></div>`;
  const sel = cont.querySelector('#tabla');
  sel.value = tablaFiltro;
  sel.onchange = () => { tablaFiltro = sel.value; cargar(); };
  const lista = cont.querySelector('#lista');

  async function cargar() {
    try {
      let filas = await app.motor.listar('auditoria', { orden: 'id', desc: true, limite: 500 });
      if (tablaFiltro) filas = filas.filter(f => f.tabla === tablaFiltro);
      lista.innerHTML = filas.length ? `<ul class="historial">${filas.slice(0, 300).map(fila).join('')}</ul>` : '<p class="vacio">Sin cambios registrados.</p>';
    } catch (e) {
      lista.innerHTML = `<p class="error">${esc(explicarError(e))}</p>`;
    }
  }
  cargar();
  return { actualizar() {} };
}

function quien(uid) {
  const m = buscar('miembros', x => x.user_id === uid);
  return m ? m.nombre || m.email : 'Sistema';
}

function queCosa(f) {
  const c = f.cambios || {};
  const vehId = f.tabla === 'vehiculos' ? f.registro : (f.tabla === 'documentos' ? f.registro.split(':')[0] : c.vehiculo_id?.despues ?? c.vehiculo_id);
  const v = vehId ? porId('vehiculos', vehId) : null;
  if (f.tabla === 'documentos') return `${DOC_ITEMS[f.registro.split(':')[1]] || ''} de ${v ? etiquetaVehiculo(v) : 'un vehículo'}`;
  if (f.tabla === 'interesados') return porId('interesados', f.registro)?.nombre || c.nombre || '';
  if (f.tabla === 'oportunidades') {
    const [comp, tipo, otro] = f.registro.split(':');
    const lado = tipo === 'v' ? etiquetaVehiculo(porId('vehiculos', otro)) : porId('interesados', otro)?.nombre || '';
    return `${porId('interesados', comp)?.nombre || 'comprador'} / ${lado}`;
  }
  if (f.tabla === 'ventas') {
    const s = porId('ventas', f.registro);
    return s ? `${etiquetaVehiculo(porId('vehiculos', s.vehiculo_id))} a ${s.cliente_nombre}` : c.cliente_nombre || '';
  }
  if (f.tabla === 'infracciones') return c.dominio?.despues ?? c.dominio ?? porId('infracciones', f.registro)?.dominio ?? '';
  if (v) return etiquetaVehiculo(v);
  return c.nombre?.despues ?? c.nombre ?? c.dominio ?? f.registro.slice(0, 8);
}

function valor(v, campo) {
  if (v === null || v === undefined || v === '') return '(vacío)';
  if (campo === 'responsable_id' || campo === 'vendedor_id') return quien(v);
  if (v === true) return 'sí';
  if (v === false) return 'no';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return fmtFecha(v);
  return String(v).slice(0, 80);
}

function fila(f) {
  const accion = { crear: 'creó', modificar: 'modificó', borrar: 'borró' }[f.accion] || f.accion;
  let detalle = '';
  if (f.accion === 'modificar' && f.cambios) {
    detalle = Object.entries(f.cambios).filter(([k]) => !CAMPOS_OCULTOS.includes(k))
      .map(([k, x]) => `<li><b>${esc(k.replace(/^b_/, 'busca ').replace(/_id$/, '').replace(/_/g, ' '))}</b>: ${esc(valor(x.antes, k))} → ${esc(valor(x.despues, k))}</li>`).join('');
  }
  return `<li><div><small>${fmtFechaHora(f.fecha)}</small> · <b>${esc(quien(f.usuario))}</b> ${accion}
    ${esc(NOMBRES[f.tabla] || f.tabla).toLowerCase()}: ${esc(queCosa(f))}</div>${detalle ? `<ul>${detalle}</ul>` : ''}</li>`;
}
