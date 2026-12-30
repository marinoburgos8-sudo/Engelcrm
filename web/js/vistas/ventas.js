import { filas, porId, buscar } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, fmtFecha, diasHasta, encuentra, normDominio, aCSV, descargarBlob, hoy } from '../util.js';
import { VENTA_ESTADOS } from '../constantes.js';
import { etiquetaHTML, etiquetaVehiculo, resumenDocs } from '../negocio.js';
import { insignia } from '../componentes.js';

const filtro = { texto: '', estado: 'todas' };

export default function ventas(cont, [estado] = []) {
  if (estado) { filtro.estado = estado; filtro.texto = ''; }
  cont.innerHTML = `
    <div class="cabecera">
      <h1>Ventas</h1>
      <div class="acciones">
        <button class="btn" id="csv">${icono('descargar')} CSV</button>
        <a class="btn btn-primario" href="#/venta/nueva">+ Nueva venta</a>
      </div>
    </div>
    <div class="filtros">
      <input type="search" id="buscar" placeholder="Buscar por dominio, cliente o auto" value="${esc(filtro.texto)}" aria-label="Buscar">
      <select id="estado" aria-label="Mostrar">
        <option value="todas">Todas</option>
        <option value="activas">En curso</option>
        ${Object.entries(VENTA_ESTADOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}
      </select>
    </div>
    <div id="lista"></div>`;
  cont.querySelector('#estado').value = filtro.estado;
  const lista = cont.querySelector('#lista');

  const dibujar = () => {
    const d = normDominio(filtro.texto);
    const vs = filas('ventas')
      .filter(s => filtro.estado === 'todas' || (filtro.estado === 'activas' ? ['en_proceso', 'lista'].includes(s.estado) : s.estado === filtro.estado))
      .filter(s => {
        const v = porId('vehiculos', s.vehiculo_id) || {};
        return (d && normDominio(v.dominio).includes(d))
          || encuentra(filtro.texto, `${s.cliente_nombre} ${s.cliente_contacto} ${v.dominio} ${v.marca} ${v.modelo} ${v.version} ${v.anio || ''}`, s.cliente_contacto);
      })
      .sort((a, b) => (a.fecha_venta < b.fecha_venta ? 1 : a.fecha_venta > b.fecha_venta ? -1 : 0));
    if (!vs.length) {
      lista.innerHTML = `<p class="vacio">${filas('ventas').length ? 'No hay ventas con ese filtro.' : 'Todavía no hay ventas cargadas.'}</p>`;
      return;
    }
    lista.innerHTML = `<div class="tabla-cont"><table class="tabla">
      <thead><tr><th>Fecha</th><th>Vehículo</th><th>Cliente</th><th>Entrega</th><th>Estado</th><th>Papeles</th></tr></thead>
      <tbody>${vs.map(s => {
        const v = porId('vehiculos', s.vehiculo_id);
        const r = resumenDocs(s.vehiculo_id);
        const dias = diasHasta(s.fecha_entrega);
        const activa = ['en_proceso', 'lista'].includes(s.estado);
        const claseEnt = activa && dias !== null ? (dias < 0 ? 'rojo' : dias <= 7 ? 'naranja' : '') : '';
        const nPerm = filas('permutas').filter(p => p.venta_id === s.id).length;
        const vend = buscar('miembros', m => m.user_id === s.vendedor_id);
        return `<tr data-href="#/venta/${s.id}">
          <td data-e="Fecha">${fmtFecha(s.fecha_venta)}</td>
          <td data-e="Vehículo"><a href="#/venta/${s.id}">${etiquetaHTML(v)}</a>${nPerm ? ` <small>+${nPerm} permuta${nPerm > 1 ? 's' : ''}</small>` : ''}</td>
          <td data-e="Cliente">${esc(s.cliente_nombre)}${vend ? `<br><small>Vendió: ${esc(vend.nombre)}</small>` : ''}</td>
          <td data-e="Entrega" class="${claseEnt}">${fmtFecha(s.fecha_entrega)}</td>
          <td data-e="Estado">${insignia(VENTA_ESTADOS[s.estado], s.estado)}</td>
          <td data-e="Papeles">${insignia(`${r.ok}/${r.total}`, r.completo ? 'ok' : 'pendiente')}</td>
        </tr>`;
      }).join('')}</tbody></table></div>`;
  };
  lista.addEventListener('click', e => {
    const tr = e.target.closest('tr[data-href]');
    if (tr && !e.target.closest('a')) location.hash = tr.dataset.href;
  });
  cont.querySelector('#buscar').addEventListener('input', e => { filtro.texto = e.target.value; dibujar(); });
  cont.querySelector('#estado').addEventListener('change', e => { filtro.estado = e.target.value; dibujar(); });
  cont.querySelector('#csv').onclick = exportarCSV;
  dibujar();
  return { actualizar: dibujar };
}

function exportarCSV() {
  const blob = aCSV(filas('ventas'), [
    ['fecha_venta', 'Fecha venta'],
    [s => porId('vehiculos', s.vehiculo_id)?.dominio, 'Dominio'],
    [s => etiquetaVehiculo(porId('vehiculos', s.vehiculo_id)), 'Vehículo'],
    ['cliente_nombre', 'Cliente'], ['cliente_contacto', 'Contacto'],
    [s => buscar('miembros', m => m.user_id === s.vendedor_id)?.nombre, 'Vendedor'],
    ['fecha_entrega', 'Fecha entrega'], [s => VENTA_ESTADOS[s.estado], 'Estado'],
    [s => filas('permutas').filter(p => p.venta_id === s.id).map(p => porId('vehiculos', p.vehiculo_id)?.dominio).join(' '), 'Permutas'],
    [s => { const r = resumenDocs(s.vehiculo_id); return `${r.ok}/${r.total}`; }, 'Papeles listos'],
    ['notas', 'Notas'],
  ]);
  descargarBlob(blob, `ventas-${hoy()}.csv`);
}
