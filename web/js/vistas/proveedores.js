// Proveedores: otras concesionarias que nos pasan sus autos para revenderlos.
// Sus autos NO se mezclan con "Vehículos": se ven solo acá, con las oportunidades
// que tienen con los interesados cargados en el CRM.
import { filas, guardar, porId, borrar } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, fmtKm, fmtPlata, leerNum, normTexto, normDominio, dialogo, uuid, aviso, confirmar, linkWhatsApp } from '../util.js';
import { MONEDAS, OPORTUNIDAD_ESTADOS, OPORTUNIDAD_PENDIENTES } from '../constantes.js';
import { estadoVehiculo, nombreVehiculo, interesadosPara, dominioHTML, esDeProveedor, gananciaDe, proveedorDe, oportunidades, vehiculoPorDominio } from '../negocio.js';
import { camposHTML, enlazar, refrescarCampos, redibujarSiLibre, insignia, fotosDe, ordenarMarcaModelo, autocompletarMarcaModelo } from '../componentes.js';
import { tarjetaOportunidad, enlazarOportunidades } from '../oportunidad-ui.js';
import { tipoPorModelo } from '../marcas.js';
import { app } from '../estado-app.js';

const filtro = { texto: '', proveedor: '', estado: 'disponibles', ops: 'pendientes' };
const ORDEN_OP = Object.fromEntries(Object.keys(OPORTUNIDAD_ESTADOS).map((k, i) => [k, i]));

const autosDeProveedores = () => filas('vehiculos').filter(esDeProveedor);
const activos = () => filas('proveedores').filter(p => !p.archivado).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const precioDe = v => (v.precio_consultar ? 'Consultar' : v.precio == null ? '—' : fmtPlata(v.precio, v.moneda));
const ESTADOS = {
  disponibles: ['Disponibles', v => estadoVehiculo(v).clave === 'stock'],
  vendidos: ['Vendidos por nosotros', v => estadoVehiculo(v).clave === 'vendido'],
  no_estan: ['Ya no los tienen', v => estadoVehiculo(v).clave === 'archivado'],
  todos: ['Todos', () => true],
};

// Tabla de autos de proveedores (la usan la lista general y la ficha de cada proveedor)
function tablaAutos(vs, { conProveedor = true } = {}) {
  if (!vs.length) return '';
  return `<div class="tabla-cont"><table class="tabla tabla-autos tabla-prov">
    <thead><tr><th></th><th>Vehículo</th>${conProveedor ? '<th>Proveedor</th>' : ''}<th>Pide</th><th>Nuestro precio</th><th>Ganancia</th><th class="col-int">Interesados</th><th></th></tr></thead>
    <tbody>${vs.map(v => {
      const e = estadoVehiculo(v);
      const foto = fotosDe(v.id)[0];
      const gan = gananciaDe(v);
      const nInt = e.clave === 'stock' ? interesadosPara(v).length : 0;
      const detalle = [fmtKm(v.km), v.color].filter(Boolean).map(esc).join(' · ');
      return `<tr data-href="#/vehiculo/${v.id}">
        <td class="col-foto"><div class="mini-foto">${foto ? `<img src="${esc(app.motor.urlPublica('fotos', foto.path))}" alt="" loading="lazy">` : icono('foto', 'ic-vacio')}</div></td>
        <td class="col-auto" data-e="Vehículo">
          <a href="#/vehiculo/${v.id}" class="auto-nombre">${esc(nombreVehiculo(v))}</a>
          <div class="auto-sub">${v.dominio ? dominioHTML(v.dominio) : ''} ${detalle ? `<span class="chico">${detalle}</span>` : ''}
            ${e.clave !== 'stock' ? insignia(e.clave === 'vendido' ? 'Vendido' : 'Ya no está', e.clave === 'vendido' ? 'vendido' : 'gris') : ''}</div>
        </td>
        ${conProveedor ? `<td data-e="Proveedor">${v.proveedor_id ? `<a href="#/proveedor/${esc(v.proveedor_id)}">${esc(proveedorDe(v)?.nombre || '—')}</a>` : '<span class="naranja">Sin proveedor</span>'}</td>` : ''}
        <td data-e="Pide">${v.precio_proveedor == null ? '<span class="chico">—</span>' : esc(fmtPlata(v.precio_proveedor, v.moneda))}</td>
        <td data-e="Nuestro precio" class="col-precio">${esc(precioDe(v))}</td>
        <td data-e="Ganancia" class="${gan != null && gan < 0 ? 'rojo' : ''}">${gan == null ? '<span class="chico">—</span>' : esc(fmtPlata(gan, v.moneda))}</td>
        <td data-e="Interesados" class="col-int">${nInt ? `<a href="#/vehiculo/${v.id}/interesados">${insignia(`${nInt} interesado${nInt > 1 ? 's' : ''}`, 'bueno')}</a>` : '<span class="chico">—</span>'}</td>
        <td class="col-acc"><div class="acc-fila">
          <a class="btn-icono btn-borde" href="#/vehiculo/${v.id}" title="Editar" aria-label="Editar ${esc(nombreVehiculo(v))}">${icono('editar')}</a>
          ${e.clave === 'stock' ? `<button class="btn btn-chico" data-ya-no="${v.id}" title="El proveedor ya lo vendió o no lo tiene más">Ya no está</button>`
            : e.clave === 'archivado' ? `<button class="btn btn-chico" data-volvio="${v.id}">Volvió</button>` : ''}
        </div></td>
      </tr>`;
    }).join('')}</tbody></table></div>`;
}

function enlazarTabla(el) {
  el.addEventListener('click', e => {
    const ya = e.target.closest('[data-ya-no]');
    if (ya) { guardar('vehiculos', { id: ya.dataset.yaNo, archivado: true }); aviso('Listo: se sacó de los disponibles'); return; }
    const volvio = e.target.closest('[data-volvio]');
    if (volvio) { guardar('vehiculos', { id: volvio.dataset.volvio, archivado: false }); return; }
    const tr = e.target.closest('tr[data-href]');
    if (tr && !e.target.closest('a, button')) location.hash = tr.dataset.href;
  });
}

// Oportunidades: compradores cargados en el CRM <-> autos de proveedores
function opsHTML(ops, vacio) {
  const lista = ops.filter(op => filtro.ops === 'todas' || OPORTUNIDAD_PENDIENTES.includes(op.estado))
    .sort((a, b) => ORDEN_OP[a.estado] - ORDEN_OP[b.estado] || b.ev.puntaje - a.ev.puntaje);
  const ocultas = ops.length - lista.length;
  return `<div class="filtros"><select data-filtro-ops aria-label="Mostrar">
      <option value="pendientes" ${filtro.ops === 'pendientes' ? 'selected' : ''}>Pendientes</option>
      <option value="todas" ${filtro.ops === 'todas' ? 'selected' : ''}>Todas</option></select></div>
    ${lista.length ? lista.map(op => tarjetaOportunidad(op)).join('') : `<p class="vacio">${esc(vacio)}</p>`}
    ${ocultas ? `<p class="chico">Hay ${ocultas} más ya descartada${ocultas > 1 ? 's' : ''} o concretada${ocultas > 1 ? 's' : ''}: elegí "Todas" para verlas.</p>` : ''}`;
}

async function nuevoProveedor() {
  const r = await dialogo({
    titulo: 'Nuevo proveedor',
    aceptar: 'Crear proveedor',
    html: '<p class="chico">Una concesionaria que nos pasa sus autos para revenderlos.</p>',
    campos: [
      { nombre: 'nombre', etiqueta: 'Nombre de la concesionaria', requerido: true },
      { nombre: 'contacto', etiqueta: 'Persona de contacto (opcional)' },
      { nombre: 'telefono', etiqueta: 'Teléfono / WhatsApp (opcional)', tipo: 'tel' },
    ],
  });
  if (!r) return;
  const id = uuid();
  guardar('proveedores', { id, nombre: r.nombre, contacto: r.contacto, telefono: r.telefono, archivado: false });
  location.hash = `#/proveedor/${id}`;
}

// ------------------------------- Lista -------------------------------
export default function proveedores(cont, [pestana] = []) {
  const ops = pestana === 'oportunidades';
  cont.innerHTML = `
    <div class="cabecera">
      <h1>Proveedores</h1>
      <div class="acciones"><button class="btn btn-primario" id="nuevo">+ Nuevo proveedor</button></div>
    </div>
    <p class="chico">Autos de otras concesionarias que podemos revender. No se mezclan con <a href="#/vehiculos">Vehículos</a> (nuestro stock).</p>
    <section class="prov-grilla" id="provs"></section>
    <nav class="pestanas" aria-label="Secciones de proveedores">
      <a href="#/proveedores" class="${ops ? '' : 'activa'}" ${ops ? '' : 'aria-current="page"'}>Autos de proveedores</a>
      <a href="#/proveedores/oportunidades" class="${ops ? 'activa' : ''}" ${ops ? 'aria-current="page"' : ''}>Oportunidades con interesados <span class="contador" id="n-ops"></span></a>
    </nav>
    <div id="cuerpo"></div>`;
  const provsEl = cont.querySelector('#provs');
  const cuerpo = cont.querySelector('#cuerpo');

  const dibujarProvs = () => {
    const ps = activos();
    const autos = autosDeProveedores();
    provsEl.innerHTML = ps.length ? ps.map(p => {
      const suyos = autos.filter(v => v.proveedor_id === p.id && estadoVehiculo(v).clave === 'stock');
      return `<a class="prov-tarjeta" href="#/proveedor/${p.id}">
        <b>${esc(p.nombre || 'Sin nombre')}</b>
        <span class="chico">${[p.contacto, p.telefono].filter(Boolean).map(esc).join(' · ') || 'Sin contacto cargado'}</span>
        <span>${suyos.length} auto${suyos.length === 1 ? '' : 's'} disponible${suyos.length === 1 ? '' : 's'}</span>
      </a>`;
    }).join('') : '<p class="vacio">Todavía no hay proveedores. Tocá "+ Nuevo proveedor" y cargá las concesionarias.</p>';
    const nOps = oportunidades({ de: 'proveedores' }).filter(op => op.estado === 'nueva').length;
    cont.querySelector('#n-ops').textContent = nOps || '';
  };

  const dibujarAutos = () => {
    const t = normTexto(filtro.texto);
    const d = normDominio(filtro.texto);
    const vs = autosDeProveedores()
      .filter(v => !filtro.proveedor || v.proveedor_id === filtro.proveedor)
      .filter(ESTADOS[filtro.estado][1])
      .filter(v => !t || (d && normDominio(v.dominio).includes(d)) || normTexto(`${v.marca} ${v.modelo} ${v.version} ${v.anio || ''} ${v.color} ${proveedorDe(v)?.nombre || ''}`).includes(t))
      .sort((a, b) => (a.creado < b.creado ? 1 : -1));
    cuerpo.querySelector('#lista').innerHTML = tablaAutos(vs) || `<p class="vacio">${autosDeProveedores().length
      ? 'No hay autos con ese filtro.' : 'Todavía no hay autos de proveedores. Entrá a un proveedor y cargá sus autos.'}</p>`;
  };

  const dibujar = () => {
    dibujarProvs();
    if (ops) {
      cuerpo.innerHTML = `<p class="chico">Interesados cargados en el CRM que buscan algo que tiene un proveedor. Antes de ofrecerlo,
        confirmá con el proveedor que siga disponible (botón "WhatsApp al proveedor").</p>
        <div id="ops">${opsHTML(oportunidades({ de: 'proveedores' }), 'Por ahora ningún interesado activo busca algo que tengan los proveedores.')}</div>`;
      return;
    }
    if (!cuerpo.querySelector('#lista')) {
      cuerpo.innerHTML = `<div class="filtros">
          <input type="search" id="buscar" placeholder="Buscar marca, modelo, año o proveedor" value="${esc(filtro.texto)}" aria-label="Buscar">
          <select id="f-prov" aria-label="Proveedor"></select>
          <select id="f-estado" aria-label="Mostrar">${Object.entries(ESTADOS).map(([k, [txt]]) => `<option value="${k}">${txt}</option>`).join('')}</select>
        </div><div id="lista"></div>`;
      cuerpo.querySelector('#f-estado').value = filtro.estado;
      cuerpo.querySelector('#buscar').addEventListener('input', e => { filtro.texto = e.target.value; dibujarAutos(); });
      cuerpo.querySelector('#f-prov').addEventListener('change', e => { filtro.proveedor = e.target.value; dibujarAutos(); });
      cuerpo.querySelector('#f-estado').addEventListener('change', e => { filtro.estado = e.target.value; dibujarAutos(); });
      enlazarTabla(cuerpo.querySelector('#lista'));
    }
    const sel = cuerpo.querySelector('#f-prov');
    sel.innerHTML = `<option value="">Todos los proveedores</option>${filas('proveedores').map(p => `<option value="${p.id}">${esc(p.nombre || 'Sin nombre')}</option>`).join('')}`;
    sel.value = filas('proveedores').some(p => p.id === filtro.proveedor) ? filtro.proveedor : '';
    dibujarAutos();
  };

  cuerpo.addEventListener('change', e => {
    if (e.target.matches('[data-filtro-ops]')) { filtro.ops = e.target.value; dibujar(); }
  });
  enlazarOportunidades(cuerpo);
  cont.querySelector('#nuevo').onclick = nuevoProveedor;
  dibujar();
  return { actualizar: () => { dibujarProvs(); redibujarSiLibre(cuerpo, dibujar); } };
}

// ------------------------ Ficha de un proveedor ------------------------
const CAMPOS = [
  { c: 'nombre', e: 'Nombre de la concesionaria' },
  { c: 'contacto', e: 'Persona de contacto' },
  { c: 'telefono', e: 'Teléfono / WhatsApp', tipo: 'tel' },
  { c: 'email', e: 'Email', tipo: 'email' },
  { c: 'direccion', e: 'Dirección' },
  { c: 'notas', e: 'Notas (condiciones, comisión, cómo se paga…)', tipo: 'textarea', ancho: 'full' },
];

export function proveedor(cont, [id] = []) {
  const p0 = porId('proveedores', id);
  if (!p0) {
    cont.innerHTML = '<p class="vacio">Este proveedor no existe o fue borrado. <a href="#/proveedores">Volver a proveedores</a></p>';
    return null;
  }
  cont.innerHTML = `
    <a class="volver" href="#/proveedores">${icono('atras')} Proveedores</a>
    <div class="cabecera"><div><h1 id="titulo"></h1><div class="subtitulo" id="sub"></div></div><div class="acciones" id="acc"></div></div>
    <section class="tarjeta">
      <h2>Cargar un auto de este proveedor</h2>
      <p class="chico">Completá y tocá <b>Agregar</b>: el formulario queda listo para el siguiente. Fotos, papeles y más datos se cargan después tocando el auto.</p>
      <form id="rapido" class="prov-rapido">
        <div class="campo"><label for="r-marca">Marca</label><input id="r-marca" name="marca" autocomplete="off" placeholder="Ej: Toyota"></div>
        <div class="campo"><label for="r-modelo">Modelo y versión</label><input id="r-modelo" name="modelo" autocomplete="off" placeholder="Ej: Corolla XEI 2.0" required></div>
        <div class="campo"><label for="r-anio">Año</label><input id="r-anio" name="anio" inputmode="numeric" maxlength="4"></div>
        <div class="campo"><label for="r-km">Km</label><input id="r-km" name="km" inputmode="numeric"></div>
        <div class="campo"><label for="r-dominio">Dominio (opcional)</label><input id="r-dominio" name="dominio" autocapitalize="characters"></div>
        <div class="campo"><label for="r-moneda">Moneda</label><select id="r-moneda" name="moneda">
          <option value="USD">Dólares (${MONEDAS.USD})</option><option value="ARS">Pesos (${MONEDAS.ARS})</option></select></div>
        <div class="campo"><label for="r-pide">Lo que pide</label><input id="r-pide" name="precio_proveedor" inputmode="numeric"></div>
        <div class="campo"><label for="r-precio">Nuestro precio</label><input id="r-precio" name="precio" inputmode="numeric"></div>
        <div class="campo campo-boton"><button class="btn btn-primario">${icono('mas')} Agregar</button></div>
      </form>
    </section>
    <section class="tarjeta"><div class="tarjeta-cabecera"><h2>Sus autos</h2><span class="chico" id="n-autos"></span></div><div id="autos"></div></section>
    <section class="tarjeta"><h2>Oportunidades con interesados</h2><div id="ops"></div></section>
    <section class="tarjeta"><h2>Datos del proveedor</h2><div id="f-datos">${camposHTML(p0, CAMPOS)}</div></section>
    <section class="tarjeta peligro">
      <h2>Otras acciones</h2>
      <div id="f-arch">${camposHTML(p0, [{ c: 'archivado', e: 'Archivado (ya no trabajamos con este proveedor)', tipo: 'checkbox', ancho: 'full' }])}</div>
      <button class="btn btn-peligro" id="borrar">Borrar proveedor</button>
    </section>`;
  const fDatos = cont.querySelector('#f-datos');
  enlazar(fDatos, 'proveedores', { id }, () => cab());
  enlazar(cont.querySelector('#f-arch'), 'proveedores', { id });
  enlazarTabla(cont.querySelector('#autos'));
  enlazarOportunidades(cont.querySelector('#ops'));
  const form = cont.querySelector('#rapido');
  autocompletarMarcaModelo(form, { marca: '[name=marca]', modelo: '[name=modelo]' });

  const suyos = () => autosDeProveedores().filter(v => v.proveedor_id === id);
  const cab = () => {
    const p = porId('proveedores', id);
    cont.querySelector('#titulo').textContent = p.nombre || 'Proveedor sin nombre';
    cont.querySelector('#sub').textContent = [p.contacto, p.telefono, p.archivado ? 'Archivado' : ''].filter(Boolean).join(' · ');
    cont.querySelector('#acc').innerHTML = p.telefono
      ? `<a class="btn btn-wa" target="_blank" rel="noopener" href="${esc(linkWhatsApp(p.telefono))}">WhatsApp</a>` : '';
  };
  const autos = () => {
    const vs = suyos().sort((a, b) => Number(estadoVehiculo(a).clave !== 'stock') - Number(estadoVehiculo(b).clave !== 'stock') || (a.creado < b.creado ? 1 : -1));
    const disp = vs.filter(v => estadoVehiculo(v).clave === 'stock').length;
    cont.querySelector('#n-autos').textContent = vs.length ? `${disp} disponible${disp === 1 ? '' : 's'}${vs.length > disp ? ` · ${vs.length - disp} más` : ''}` : '';
    cont.querySelector('#autos').innerHTML = tablaAutos(vs, { conProveedor: false }) || '<p class="vacio">Todavía no hay autos de este proveedor. Cargalos arriba.</p>';
  };
  const ops = () => {
    const lista = oportunidades({ de: 'proveedores' }).filter(op => op.vehiculo.proveedor_id === id);
    cont.querySelector('#ops').innerHTML = opsHTML(lista, 'Por ahora ningún interesado activo busca algo que tenga este proveedor.');
  };
  cont.querySelector('#ops').addEventListener('change', e => {
    if (e.target.matches('[data-filtro-ops]')) { filtro.ops = e.target.value; ops(); }
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const dominio = normDominio(f.dominio);
    if (dominio && vehiculoPorDominio(dominio)) {
      aviso('Ya hay un vehículo cargado con ese dominio.', 'error', 6000);
      return;
    }
    const mm = ordenarMarcaModelo(f);
    const anio = leerNum(f.anio);
    guardar('vehiculos', {
      id: uuid(), dominio, tipo: tipoPorModelo(mm.marca, mm.modelo) || 'auto', ...mm,
      anio: anio && anio > 1950 && anio < 2100 ? anio : null, km: leerNum(f.km),
      tenencia: 'proveedor', proveedor_id: id, moneda: f.moneda, precio_proveedor: leerNum(f.precio_proveedor), precio: leerNum(f.precio),
      creado: new Date().toISOString(), publicado: false, archivado: false, ml_estado: 'no', mp_estado: 'no', precio_consultar: false,
    });
    aviso(`Agregado: ${[mm.marca, mm.modelo, mm.version, anio].filter(Boolean).join(' ')}`);
    const moneda = f.moneda;
    form.reset();
    form.elements.moneda.value = moneda;
    form.elements.marca.focus();
  });

  cont.querySelector('#borrar').onclick = async () => {
    const n = suyos().length;
    if (n) {
      aviso(`No se puede borrar: tiene ${n} auto${n > 1 ? 's' : ''} cargado${n > 1 ? 's' : ''}. Si ya no trabajan juntos, marcá "Archivado".`, 'error', 8000);
      return;
    }
    const p = porId('proveedores', id);
    if (!(await confirmar(`¿Borrar el proveedor ${p.nombre || ''}?`, 'Borrar'))) return;
    borrar('proveedores', p);
    location.hash = '#/proveedores';
  };

  cab(); autos(); ops();
  return {
    actualizar(tabla) {
      const p = porId('proveedores', id);
      if (!p) { cont.innerHTML = '<p class="vacio">Este proveedor fue borrado. <a href="#/proveedores">Volver</a></p>'; return; }
      if (tabla === 'proveedores') { refrescarCampos(cont, p); cab(); }
      redibujarSiLibre(cont.querySelector('#autos'), autos);
      redibujarSiLibre(cont.querySelector('#ops'), ops);
    },
  };
}
