// Control de los administradores: ¿cada vendedor vio y atendió sus oportunidades
// el mismo día que se cargaron?
import { filas, porId, buscar } from '../datos.js';
import { oportunidades, responsablesDe, controlOportunidad, autoDeOportunidad, nombreVehiculo, responsableDelAuto, esDeProveedor } from '../negocio.js';
import { OPORTUNIDAD_ESTADOS } from '../constantes.js';
import { insignia, redibujarSiLibre } from '../componentes.js';
import { esc, fmtFechaHora, hoy, sumarDias, diaLocal, diasEntre } from '../util.js';

const filtro = { periodo: '30', vendedor: 'todos' };
const SIN = 'sin';

// Responsable del auto, debajo del nombre
const respAuto = op => { const r = responsableDelAuto(op); return r ? `<br><small>Responsable: ${esc(r.nombre)}</small>` : ''; };
const nombreMiembro = id => {
  const m = buscar('miembros', x => x.user_id === id);
  return m ? m.nombre || m.email : 'Usuario borrado';
};

// Las calculadas en el momento + las que ya no coinciden (auto vendido, cliente cerrado)
// pero tienen algo guardado, para que el control no pierda las ya resueltas.
function todas() {
  const ops = oportunidades();
  const ya = new Set(ops.map(o => o.clave));
  for (const f of filas('oportunidades')) {
    if (ya.has(f.clave) || f.estado === 'descartada') continue;
    const comprador = porId('interesados', f.comprador_id);
    const vehiculo = f.vehiculo_id ? porId('vehiculos', f.vehiculo_id) : null;
    const oferente = f.oferente_id ? porId('interesados', f.oferente_id) : null;
    if (!comprador || (!vehiculo && !oferente) || esDeProveedor(vehiculo)) continue; // las de proveedores van en su menu
    ops.push({ clave: f.clave, comprador, vehiculo, oferente, estado: f.estado, notas: f.notas, fila: f });
  }
  return ops.map(op => ({ ...op, ctl: controlOportunidad(op) }));
}

function celdaAviso(c, estado) {
  if (c.anterior) return '<small>Cargada antes del control</small>';
  if (!c.avisado) return estado === 'nueva' ? insignia('Todavía no la vio', 'impaga') : '<small>Sin registro</small>';
  const cuando = `<small>${esc(fmtFechaHora(c.avisado))}${c.avisadoA ? ` · ${esc(nombreMiembro(c.avisadoA))}` : ''}</small>`;
  return `${c.diasAviso === 0 ? insignia('El mismo día', 'ok') : insignia(`${c.diasAviso} día${c.diasAviso > 1 ? 's' : ''} después`, 'pendiente')}<br>${cuando}`;
}

function celdaContacto(c, estado) {
  if (c.anterior && !c.contactado) return '<small>Cargada antes del control</small>';
  if (!c.contactado) {
    if (estado !== 'nueva') return '<small>Sin registro</small>';
    const dias = c.cargada ? Math.max(0, diasEntre(diaLocal(c.cargada), hoy())) : 0;
    return insignia(dias ? `Sin contactar hace ${dias} día${dias > 1 ? 's' : ''}` : 'Sin contactar (hoy)', dias ? 'impaga' : 'pendiente');
  }
  return `${c.diasContacto === 0 ? insignia('El mismo día', 'ok') : insignia(`${c.diasContacto} día${c.diasContacto > 1 ? 's' : ''} después`, 'pendiente')}<br><small>${esc(fmtFechaHora(c.contactado))}</small>`;
}

export function dibujarControl(cont) {
  const vendedores = filas('miembros').filter(m => m.activo).sort((a, b) => (a.nombre || a.email).localeCompare(b.nombre || b.email));
  cont.innerHTML = `
    <p class="chico">Para cada oportunidad: cuándo se cargó, cuándo el CRM se la mostró al vendedor responsable y cuándo la contactó
      (cuando dejó de estar en "Nueva"). Cada una se programa sola para contactar el <b>próximo día hábil</b>.</p>
    <div class="filtros">
      <select id="ctl-periodo" aria-label="Período">
        <option value="7">Cargadas en los últimos 7 días</option>
        <option value="30">Cargadas en los últimos 30 días</option>
        <option value="90">Cargadas en los últimos 90 días</option>
        <option value="todo">Todas</option>
      </select>
      <select id="ctl-vendedor" aria-label="Vendedor">
        <option value="todos">Todos los vendedores</option>
        ${vendedores.map(m => `<option value="${esc(m.user_id)}">${esc(m.nombre || m.email)}</option>`).join('')}
        <option value="${SIN}">Sin responsable</option>
      </select>
    </div>
    <div id="ctl-resumen"></div>
    <div id="ctl-detalle"></div>`;
  const per = cont.querySelector('#ctl-periodo');
  const ven = cont.querySelector('#ctl-vendedor');
  per.value = filtro.periodo;
  ven.value = [...ven.options].some(o => o.value === filtro.vendedor) ? filtro.vendedor : 'todos';

  const dibujar = () => {
    const desde = filtro.periodo === 'todo' ? null : sumarDias(hoy(), -Number(filtro.periodo));
    const deQuien = op => { const r = responsablesDe(op); return r.length ? r : [SIN]; };
    const ops = todas()
      .filter(op => !desde || (op.ctl.cargada && diaLocal(op.ctl.cargada) >= desde))
      .filter(op => filtro.vendedor === 'todos' || deQuien(op).includes(filtro.vendedor))
      .sort((a, b) => String(b.ctl.cargada).localeCompare(String(a.ctl.cargada)));

    // Resumen por vendedor (sin contar las cargadas antes de que existiera el control)
    const grupos = new Map();
    for (const op of ops) {
      for (const id of deQuien(op)) {
        if (filtro.vendedor !== 'todos' && id !== filtro.vendedor) continue;
        const g = grupos.get(id) || { total: 0, vioDia: 0, vioTarde: 0, sinVer: 0, contDia: 0, contTarde: 0, sinCont: 0, anteriores: 0 };
        grupos.set(id, g);
        const c = op.ctl;
        g.total++;
        if (c.anterior) { g.anteriores++; continue; }
        if (c.avisado) { if (c.diasAviso === 0) g.vioDia++; else g.vioTarde++; } else if (op.estado === 'nueva') g.sinVer++;
        if (c.contactado) { if (c.diasContacto === 0) g.contDia++; else g.contTarde++; } else if (op.estado === 'nueva') g.sinCont++;
      }
    }
    const num = (n, tipo) => (n ? insignia(String(n), tipo) : '<span class="chico">0</span>');
    cont.querySelector('#ctl-resumen').innerHTML = grupos.size ? `
      <h2>Resumen por vendedor</h2>
      <div class="tabla-cont"><table class="tabla tabla-control">
        <thead><tr><th>Vendedor</th><th>Oportunidades</th><th>La vio el mismo día</th><th>La vio después</th><th>Sin ver</th>
          <th>Contactó el mismo día</th><th>Contactó después</th><th>Sin contactar</th></tr></thead>
        <tbody>${[...grupos].sort((a, b) => b[1].total - a[1].total).map(([id, g]) => `<tr>
          <td><strong>${esc(id === SIN ? 'Sin responsable' : nombreMiembro(id))}</strong>${g.anteriores ? `<br><small>${g.anteriores} cargada${g.anteriores > 1 ? 's' : ''} antes del control</small>` : ''}</td>
          <td data-e="Oportunidades">${g.total}</td><td data-e="La vio el mismo día">${num(g.vioDia, 'ok')}</td><td data-e="La vio después">${num(g.vioTarde, 'pendiente')}</td>
          <td data-e="Sin ver">${num(g.sinVer, 'impaga')}</td><td data-e="Contactó el mismo día">${num(g.contDia, 'ok')}</td>
          <td data-e="Contactó después">${num(g.contTarde, 'pendiente')}</td><td data-e="Sin contactar">${num(g.sinCont, 'impaga')}</td></tr>`).join('')}</tbody>
      </table></div>` : '';

    cont.querySelector('#ctl-detalle').innerHTML = ops.length ? `
      <h2>Detalle</h2>
      <div class="tabla-cont"><table class="tabla tabla-control">
        <thead><tr><th>Cargada</th><th>Comprador</th><th>Auto</th><th>Vendedor</th><th>La vio</th><th>Contactó</th><th>Estado</th></tr></thead>
        <tbody>${ops.map(op => {
          const r = responsablesDe(op);
          return `<tr data-clave="${esc(op.clave)}">
            <td data-e="Cargada">${esc(op.ctl.cargada ? fmtFechaHora(op.ctl.cargada) : '—')}</td>
            <td data-e="Comprador"><a href="#/interesado/${esc(op.comprador.id)}">${esc(op.comprador.nombre || 'Sin nombre')}</a></td>
            <td data-e="Auto"><div>${op.vehiculo ? `<a href="#/vehiculo/${esc(op.vehiculo.id)}">${esc(nombreVehiculo(op.vehiculo))}</a>${respAuto(op)}`
              : `${esc(nombreVehiculo(autoDeOportunidad(op)))}<br><small>de ${esc(op.oferente.nombre || 'un particular')}</small>${respAuto(op)}`}</div></td>
            <td data-e="Vendedor">${r.length ? esc(r.map(nombreMiembro).join(' y ')) : '<small>Sin responsable</small>'}</td>
            <td data-e="La vio"><div>${celdaAviso(op.ctl, op.estado)}</div></td>
            <td data-e="Contactó"><div>${celdaContacto(op.ctl, op.estado)}</div></td>
            <td data-e="Estado">${esc(OPORTUNIDAD_ESTADOS[op.estado] || op.estado)}</td></tr>`;
        }).join('')}</tbody>
      </table></div>` : '<p class="vacio">No hay oportunidades cargadas en ese período.</p>';
  };
  per.onchange = () => { filtro.periodo = per.value; dibujar(); };
  ven.onchange = () => { filtro.vendedor = ven.value; dibujar(); };
  dibujar();
  return () => redibujarSiLibre(cont.querySelector('#ctl-detalle'), dibujar);
}
