import { buscar, porId } from '../datos.js';
import { esc, fmtFechaHora, fmtFecha, fmtNum } from '../util.js';
import { etiquetaVehiculo } from '../negocio.js';
import {
  DOC_ITEMS, DOC_ESTADOS, INFRACCION_ESTADOS, INTERESADO_ESTADOS, INTERESADO_TIPOS, OPORTUNIDAD_ESTADOS, ORIGENES, PUBLI_ESTADOS, TIPOS, VENTA_ESTADOS,
} from '../constantes.js';
import { MEDIOS } from '../contactos.js';
import { app } from '../estado-app.js';
import { explicarError } from '../db.js';

const NOMBRES = {
  vehiculos: 'Vehículo', ventas: 'Venta', permutas: 'Permuta', documentos: 'Papeles', archivos: 'Archivo', fotos: 'Foto', interesados: 'Interesado',
  contactos: 'Contacto', oportunidades: 'Oportunidad', proveedores: 'Proveedor', infracciones: 'Infracción', municipios: 'Página de multas', config: 'Ajuste', miembros: 'Usuario',
};
const CAMPOS_OCULTOS = ['id', 'creado', 'actualizado', 'actualizado_por', 'creado_por', 'vehiculo_id', 'venta_id'];
// Como se llama cada dato en las pantallas
const CAMPOS = {
  anio: 'año', km: 'kilómetros', version: 'versión', transmision: 'transmisión', descripcion: 'descripción', telefono: 'teléfono', direccion: 'dirección',
  consignante_contacto: 'contacto del consignante', publicado: 'en el catálogo', precio_consultar: 'precio a consultar', precio_proveedor: 'precio del proveedor',
  ml_estado: 'MercadoLibre', ml_link: 'link de MercadoLibre', mp_estado: 'Marketplace', mp_link: 'link de Marketplace', origen: 'cómo llegó',
  proximo_contacto: 'volver a contactar', vendedor_id: 'vendedor', interesado_id: 'interesado vinculado', oferente_id: 'quien vende', cliente_nombre: 'cliente', cliente_contacto: 'teléfono del cliente',
  fecha_venta: 'fecha de venta', fecha_entrega: 'fecha de entrega', auto_volvio: 'el auto volvió a entrar', avisado: 'visto', avisado_a: 'visto por', sigue: 'a quién sigue',
  sobre: 'por qué auto', nota: 'cómo quedó', anio_desde: 'año desde', anio_hasta: 'año hasta', km_max: 'kilómetros hasta', precio_max: 'precio hasta', otros: 'otros detalles', url: 'dirección web',
};
const LISTAS = {
  tenencia: { propio: 'Propio', consigna: 'Consigna', proveedor: 'De proveedor' }, moneda: { ARS: 'Pesos', USD: 'Dólares' }, rol: { admin: 'Administrador', vendedor: 'Vendedor' },
  origen: ORIGENES, medio: MEDIOS, item: DOC_ITEMS, ml_estado: PUBLI_ESTADOS, mp_estado: PUBLI_ESTADOS,
};
const ESTADOS = { ventas: VENTA_ESTADOS, interesados: INTERESADO_ESTADOS, oportunidades: OPORTUNIDAD_ESTADOS, infracciones: INFRACCION_ESTADOS, documentos: DOC_ESTADOS };

const DE_A = 300;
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
  const lista = cont.querySelector('#lista');
  let cuantos = DE_A;
  let pedido = 0;
  sel.onchange = () => { tablaFiltro = sel.value; cuantos = DE_A; cargar(); };

  async function cargar() {
    const este = ++pedido;
    try {
      const filas = await app.motor.listar('auditoria', { orden: 'id', desc: true, limite: cuantos + 1, donde: tablaFiltro ? { tabla: tablaFiltro } : null });
      if (este !== pedido) return; // mientras tanto se eligio otra cosa
      const hayMas = filas.length > cuantos;
      lista.innerHTML = filas.length ? `<ul class="historial">${filas.slice(0, cuantos).map(fila).join('')}</ul>
        ${hayMas ? `<div class="acciones"><span class="chico">Se ven los últimos ${fmtNum(cuantos)}.</span> <button type="button" class="btn btn-chico" id="mas">Ver más antiguos</button></div>` : ''}`
        : '<p class="vacio">Sin cambios registrados.</p>';
      lista.querySelector('#mas')?.addEventListener('click', e => { e.target.disabled = true; cuantos += DE_A; cargar(); });
    } catch (e) {
      if (este === pedido) lista.innerHTML = `<p class="error">${esc(explicarError(e))}</p>`;
    }
  }
  cargar();
  return { actualizar() {} };
}

function quien(uid, sino = 'Sistema') {
  const m = buscar('miembros', x => x.user_id === uid);
  return m ? m.nombre || m.email : sino;
}
const cliente = id => (id && porId('interesados', id)?.nombre) || 'un cliente';
const auto = id => { const v = id && porId('vehiculos', id); return v ? etiquetaVehiculo(v) : 'un vehículo que ya no está'; };

// De que se trata. Al crear o borrar viene la ficha entera; al modificar, solo lo que cambio (el resto se busca en lo cargado)
function queCosa(f) {
  const c = f.cambios || {};
  const dato = k => (f.accion === 'modificar' ? c[k]?.despues : c[k]) ?? (NOMBRES[f.tabla] && porId(f.tabla, f.registro)?.[k]);
  switch (f.tabla) {
    case 'documentos': { const [v, item] = f.registro.split(':'); return `${DOC_ITEMS[item || c.item] || ''} de ${auto(v)}`; }
    case 'vehiculos': return porId('vehiculos', f.registro) || !(dato('marca') || dato('modelo') || dato('dominio')) ? auto(f.registro)
      : etiquetaVehiculo({ dominio: dato('dominio'), marca: dato('marca'), modelo: dato('modelo'), version: dato('version'), anio: dato('anio') });
    case 'oportunidades': {
      const [comprador, tipo, otro] = f.registro.split(':');
      return `${cliente(comprador)} / ${tipo === 'v' ? auto(otro) : cliente(otro)}`;
    }
    case 'ventas': return `${auto(dato('vehiculo_id'))} a ${dato('cliente_nombre') || 'un cliente sin nombre'}`;
    case 'contactos': return cliente(dato('interesado_id'));
    case 'permutas': case 'archivos': case 'fotos': return auto(dato('vehiculo_id'));
    case 'infracciones': return [dato('dominio'), dato('municipio')].filter(Boolean).join(' · ');
    case 'config': return f.registro.replace(/_/g, ' ');
    case 'miembros': return quien(f.registro, dato('nombre') || dato('email') || '');
    default: return dato('nombre') || '';
  }
}

function nombreCampo(k) {
  const pre = k.startsWith('b_') ? 'busca ' : k.startsWith('v_') ? 'ofrece ' : '';
  const c = pre ? k.slice(2) : k;
  return pre + (CAMPOS[c] || c.replace(/_id$/, '').replace(/_/g, ' '));
}
function valor(v, campo, tabla) {
  if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return '(vacío)';
  if (v === true) return 'sí';
  if (v === false) return 'no';
  if (['responsable_id', 'vendedor_id', 'avisado_a'].includes(campo)) return quien(v, 'alguien que ya no está');
  if (campo === 'sigue') return v.map(x => quien(x, 'alguien que ya no está')).join(', ');
  if (campo === 'interesado_id' || campo === 'oferente_id') return cliente(v);
  if (campo === 'proveedor_id') return porId('proveedores', v)?.nombre || 'un proveedor que ya no está';
  const c = campo.replace(/^[bv]_/, '');
  const lista = c === 'estado' ? ESTADOS[tabla] : c === 'tipo' ? (campo === 'tipo' && tabla === 'interesados' ? INTERESADO_TIPOS : TIPOS) : LISTAS[c];
  if (lista?.[v]) return lista[v];
  if (typeof v === 'number') return c.startsWith('anio') ? String(v) : fmtNum(v);
  const t = String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return fmtFecha(t);
  if (/^\d{4}-\d{2}-\d{2}T/.test(t)) return fmtFechaHora(t);
  return t.length > 80 ? `${t.slice(0, 80)}…` : t;
}

function fila(f) {
  const accion = { crear: 'creó', modificar: 'modificó', borrar: 'borró' }[f.accion] || f.accion;
  let detalle = '';
  if (f.accion === 'modificar' && f.cambios) {
    detalle = Object.entries(f.cambios).filter(([k]) => !CAMPOS_OCULTOS.includes(k))
      .map(([k, x]) => `<li><b>${esc(nombreCampo(k))}</b>: ${esc(valor(x?.antes, k, f.tabla))} → ${esc(valor(x?.despues, k, f.tabla))}</li>`).join('');
  }
  return `<li><div><small>${fmtFechaHora(f.fecha)}</small> · <b>${esc(quien(f.usuario))}</b> ${accion}
    ${esc(NOMBRES[f.tabla] || f.tabla).toLowerCase()}: ${esc(queCosa(f))}</div>${detalle ? `<ul>${detalle}</ul>` : ''}</li>`;
}
