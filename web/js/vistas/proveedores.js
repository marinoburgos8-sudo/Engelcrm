// Proveedores: otras concesionarias que nos pasan sus autos para revenderlos.
// Sus autos NO se mezclan con "Vehículos": se ven solo acá, con las oportunidades
// que tienen con los interesados cargados en el CRM.
import { filas, guardar, porId, borrar } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, fmtKm, fmtPlata, leerNum, leerAnio, errorAnio, encuentra, normDominio, dialogo, uuid, aviso, confirmar, linkWhatsApp, copiar } from '../util.js';
import { DIAS_AVISO } from '../pedido-avisos.js';
import { leerListaML, pedidoClaude, superaTope, TOPE_USD } from '../aviso-ml.js';
import { compararLista } from '../lista-proveedor.js';
import { MONEDAS, OPORTUNIDAD_ESTADOS, OPORTUNIDAD_PENDIENTES } from '../constantes.js';
import { estadoVehiculo, nombreVehiculo, dominioHTML, esDeProveedor, proveedorDe, oportunidades } from '../negocio.js';
import { camposHTML, enlazar, refrescarCampos, redibujarSiLibre, insignia, fotosDe, ordenarMarcaModelo, autocompletarMarcaModelo, borrarAuto } from '../componentes.js';
import { listaDeTarjetas, enlazarOportunidades, TANDA } from '../oportunidad-ui.js';
import { tipoPorModelo } from '../marcas.js';
import { app } from '../estado-app.js';
import { borrarVehiculo } from './vehiculo.js';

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

// Coincidencias de cada auto disponible con los interesados, sin contar las concretadas
function coincidenciasPorAuto() {
  const m = new Map();
  for (const op of oportunidades({ de: 'proveedores' })) {
    if (!OPORTUNIDAD_PENDIENTES.includes(op.estado)) continue;
    const c = m.get(op.vehiculo.id) || { n: 0, puntaje: 0 };
    m.set(op.vehiculo.id, { n: c.n + 1, puntaje: Math.max(c.puntaje, op.ev.puntaje) });
  }
  return m;
}
// Primero los disponibles que más interesados tienen; a igual cantidad, el que mejor coincide y después el más nuevo
function porCoincidencias(vs) {
  const m = coincidenciasPorAuto();
  const c = v => m.get(v.id) || { n: 0, puntaje: 0 };
  const fuera = v => Number(estadoVehiculo(v).clave !== 'stock');
  return [...vs].sort((a, b) => fuera(a) - fuera(b) || c(b).n - c(a).n || c(b).puntaje - c(a).puntaje
    || String(b.creado || '').localeCompare(String(a.creado || '')));
}

// Tabla de autos de proveedores (la usan la lista general y la ficha de cada proveedor)
function tablaAutos(vs, { conProveedor = true } = {}) {
  if (!vs.length) return '';
  const coinciden = coincidenciasPorAuto();
  return `<div class="tabla-cont"><table class="tabla tabla-autos tabla-prov">
    <thead><tr><th></th><th>Vehículo</th>${conProveedor ? '<th>Proveedor</th>' : ''}<th>Precio</th><th></th></tr></thead>
    <tbody>${porCoincidencias(vs).map(v => {
      const e = estadoVehiculo(v);
      const foto = fotosDe(v.id)[0];
      const nInt = coinciden.get(v.id)?.n || 0;
      const detalle = [fmtKm(v.km), v.color].filter(Boolean).map(esc).join(' · ');
      return `<tr data-href="#/vehiculo/${v.id}">
        <td class="col-foto"><div class="mini-foto">${foto ? `<img src="${esc(app.motor.urlPublica('fotos', foto.path))}" alt="" loading="lazy">` : icono('foto', 'ic-vacio')}</div></td>
        <td class="col-auto" data-e="Vehículo">
          <a href="#/vehiculo/${v.id}" class="auto-nombre">${esc(nombreVehiculo(v))}</a>
          <div class="auto-sub">${v.dominio ? dominioHTML(v.dominio) : ''} ${detalle ? `<span class="chico">${detalle}</span>` : ''}
            ${nInt ? `<a href="#/vehiculo/${v.id}/interesados" title="Ver quiénes lo buscan">${insignia(`${nInt} interesado${nInt > 1 ? 's' : ''}`, 'bueno')}</a>` : ''}
            ${e.clave !== 'stock' ? insignia(e.clave === 'vendido' ? 'Vendido' : 'Ya no está', e.clave === 'vendido' ? 'vendido' : 'gris') : ''}</div>
        </td>
        ${conProveedor ? `<td data-e="Proveedor">${v.proveedor_id ? `<a href="#/proveedor/${esc(v.proveedor_id)}">${esc(proveedorDe(v)?.nombre || '—')}</a>` : '<span class="naranja">Sin proveedor</span>'}</td>` : ''}
        <td data-e="Precio" class="col-precio">${esc(precioDe(v))}</td>
        <td class="col-acc"><div class="acc-fila">
          <a class="btn-icono btn-borde" href="#/vehiculo/${v.id}" title="Editar" aria-label="Editar ${esc(nombreVehiculo(v))}">${icono('editar')}</a>
          <button class="btn-icono btn-borde" data-borrar="${v.id}" title="Borrar" aria-label="Borrar ${esc(nombreVehiculo(v))}">${icono('basura')}</button>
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
    const bor = e.target.closest('[data-borrar]');
    if (bor) { borrarVehiculo(bor.dataset.borrar); return; }
    const volvio = e.target.closest('[data-volvio]');
    if (volvio) { guardar('vehiculos', { id: volvio.dataset.volvio, archivado: false }); return; }
    const tr = e.target.closest('tr[data-href]');
    if (tr && !e.target.closest('a, button')) location.hash = tr.dataset.href;
  });
}

// Oportunidades: compradores cargados en el CRM <-> autos de proveedores
function opsHTML(ops, vacio, cuantas) {
  const lista = ops.filter(op => filtro.ops === 'todas' || OPORTUNIDAD_PENDIENTES.includes(op.estado))
    .sort((a, b) => ORDEN_OP[a.estado] - ORDEN_OP[b.estado] || b.ev.puntaje - a.ev.puntaje);
  const ocultas = ops.length - lista.length;
  return `<div class="filtros"><select data-filtro-ops aria-label="Mostrar">
      <option value="pendientes" ${filtro.ops === 'pendientes' ? 'selected' : ''}>Pendientes</option>
      <option value="todas" ${filtro.ops === 'todas' ? 'selected' : ''}>Todas</option></select></div>
    ${lista.length ? listaDeTarjetas(lista, cuantas) : `<p class="vacio">${esc(vacio)}</p>`}
    ${ocultas ? `<p class="chico">Hay ${ocultas} más ya concretada${ocultas > 1 ? 's' : ''}: elegí "Todas" para verlas.</p>` : ''}`;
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
    const d = normDominio(filtro.texto);
    const vs = autosDeProveedores()
      .filter(v => !filtro.proveedor || v.proveedor_id === filtro.proveedor)
      .filter(ESTADOS[filtro.estado][1])
      .filter(v => (d && normDominio(v.dominio).includes(d)) || encuentra(filtro.texto, `${v.marca} ${v.modelo} ${v.version} ${v.anio || ''} ${v.color} ${proveedorDe(v)?.nombre || ''}`));
    cuerpo.querySelector('#lista').innerHTML = tablaAutos(vs) || `<p class="vacio">${autosDeProveedores().length
      ? 'No hay autos con ese filtro.' : 'Todavía no hay autos de proveedores. Entrá a un proveedor y cargá sus autos.'}</p>`;
  };

  let cuantas = TANDA;
  const dibujar = () => {
    dibujarProvs();
    if (ops) {
      cuerpo.innerHTML = `<p class="chico">Interesados cargados en el CRM que buscan algo que tiene un proveedor. Antes de ofrecerlo,
        confirmá con el proveedor que siga disponible (botón "WhatsApp al proveedor").</p>
        <div id="ops">${opsHTML(oportunidades({ de: 'proveedores' }), 'Por ahora ningún interesado activo busca algo que tengan los proveedores.', cuantas)}</div>`;
      return;
    }
    if (!cuerpo.querySelector('#lista')) {
      cuerpo.innerHTML = `<div class="filtros">
          <input type="search" id="buscar" placeholder="Buscar marca, modelo, año o proveedor" value="${esc(filtro.texto)}" aria-label="Buscar">
          <select id="f-prov" aria-label="Proveedor"></select>
          <select id="f-estado" aria-label="Mostrar">${Object.entries(ESTADOS).map(([k, [txt]]) => `<option value="${k}">${txt}</option>`).join('')}</select>
        </div>
        <p class="chico">Arriba, los autos que más interesados tienen: son los que conviene pedirle al proveedor.</p>
        <div id="lista"></div>`;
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
    if (e.target.matches('[data-filtro-ops]')) { filtro.ops = e.target.value; cuantas = TANDA; dibujar(); }
  });
  cuerpo.addEventListener('click', e => { if (e.target.closest('[data-mas-ops]')) { cuantas += TANDA; dibujar(); } });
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
      <h2>Cargar sus autos desde MercadoLibre</h2>
      <ol class="pasos-ml">
        <li>Tocá <b>Copiar pedido para Claude</b> y pegalo en la conversación de Claude que saca los datos de MercadoLibre, con los links de los avisos del proveedor.</li>
        <li>Tocá <b>Elegir archivo</b> y buscá el CSV que te dio, o pegá la tabla acá abajo y tocá <b>Ver autos</b>.</li>
        <li>Revisá la lista. <b>Reemplazar</b> deja al proveedor solo con esos autos; <b>Solo agregar</b> suma los nuevos.</li>
      </ol>
      <p class="chico">El pedido trae solo publicaciones de los últimos <b>${DIAS_AVISO} días</b>. Los avisos repetidos y los de US$ 35.000 o más no se cargan. El dominio queda vacío (no lo sabemos).</p>
      <div class="acciones acciones-ml">
        <button type="button" class="btn" id="copiar-pedido">${icono('adjunto')} Copiar pedido para Claude</button>
        <label class="btn">${icono('subir')} Elegir archivo<input type="file" id="archivo-ml" accept=".csv,.tsv,.txt,text/csv" hidden></label>
      </div>
      <div class="campo"><label for="pegar-ml">Tabla de autos</label>
        <textarea id="pegar-ml" rows="5" placeholder="Marca | Modelo | Versión | Año | Km | Precio | Moneda | …"></textarea></div>
      <div class="fila-ml">
        <button type="button" class="btn btn-primario" id="ver-ml">Ver autos</button>
      </div>
      <div id="vista-ml"></div>
    </section>
    <section class="tarjeta">
      <h2>Cargar un auto a mano</h2>
      <p class="chico">Completá y tocá <b>Agregar</b>: el formulario queda listo para el siguiente. Fotos, papeles y más datos se cargan después tocando el auto.</p>
      <form id="rapido" class="prov-rapido">
        <div class="campo"><label for="r-marca">Marca</label><input id="r-marca" name="marca" autocomplete="off" placeholder="Ej: Toyota"></div>
        <div class="campo"><label for="r-modelo">Modelo y versión</label><input id="r-modelo" name="modelo" autocomplete="off" placeholder="Ej: Corolla XEI 2.0" required></div>
        <div class="campo"><label for="r-anio">Año</label><input id="r-anio" name="anio" inputmode="numeric" maxlength="4"></div>
        <div class="campo"><label for="r-km">Km</label><input id="r-km" name="km" inputmode="numeric"></div>
        <div class="campo"><label for="r-moneda">Moneda</label><select id="r-moneda" name="moneda">
          <option value="USD">Dólares (${MONEDAS.USD})</option><option value="ARS">Pesos (${MONEDAS.ARS})</option></select></div>
        <div class="campo"><label for="r-precio">Precio publicado</label><input id="r-precio" name="precio" inputmode="numeric"></div>
        <div class="campo campo-boton"><button class="btn btn-primario">${icono('mas')} Agregar</button></div>
      </form>
    </section>
    <section class="tarjeta"><div class="tarjeta-cabecera"><h2>Sus autos</h2><span class="chico" id="n-autos"></span></div><div id="autos"></div></section>
    <section class="tarjeta"><h2>Oportunidades con interesados</h2><div id="ops"></div></section>
    <section class="tarjeta"><h2>Datos del proveedor</h2><div id="f-datos">${camposHTML(p0, CAMPOS)}</div></section>
    <section class="tarjeta peligro" id="peligro">
      <h2>Otras acciones</h2>
      <div id="f-arch">${camposHTML(p0, [{ c: 'archivado', e: 'Archivado (ya no trabajamos con este proveedor)', tipo: 'checkbox', ancho: 'full' }])}</div>
      <div class="acciones">
        <button class="btn btn-peligro" data-borrar-prov="autos">${icono('basura')} Borrar todos sus autos</button>
        <button class="btn btn-peligro" data-borrar-prov="todo">${icono('basura')} Borrar el proveedor y sus autos</button>
      </div>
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
    cont.querySelector('#acc').innerHTML = `${p.telefono
      ? `<a class="btn btn-wa" target="_blank" rel="noopener" href="${esc(linkWhatsApp(p.telefono))}">WhatsApp</a>` : ''}
      <button class="btn btn-peligro" id="borrar-menu">${icono('basura')} Borrar</button>`;
  };
  const autos = () => {
    const vs = suyos();
    const disp = vs.filter(v => estadoVehiculo(v).clave === 'stock').length;
    cont.querySelector('#n-autos').textContent = vs.length ? `${disp} disponible${disp === 1 ? '' : 's'}${vs.length > disp ? ` · ${vs.length - disp} más` : ''}` : '';
    cont.querySelector('#autos').innerHTML = tablaAutos(vs, { conProveedor: false }) || '<p class="vacio">Todavía no hay autos de este proveedor. Cargalos arriba.</p>';
  };
  let cuantas = TANDA;
  const ops = () => {
    const lista = oportunidades({ de: 'proveedores' }).filter(op => op.vehiculo.proveedor_id === id);
    cont.querySelector('#ops').innerHTML = opsHTML(lista, 'Por ahora ningún interesado activo busca algo que tenga este proveedor.', cuantas);
  };
  cont.querySelector('#ops').addEventListener('change', e => {
    if (e.target.matches('[data-filtro-ops]')) { filtro.ops = e.target.value; cuantas = TANDA; ops(); }
  });
  cont.querySelector('#ops').addEventListener('click', e => { if (e.target.closest('[data-mas-ops]')) { cuantas += TANDA; ops(); } });

  form.addEventListener('submit', e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const precio = leerNum(f.precio, { escribiendo: true });
    if (errorAnio(f.anio)) { aviso(errorAnio(f.anio), 'error', 6000); form.elements.anio.focus(); return; }
    if (superaTope({ precio, moneda: f.moneda })) {
      aviso(`Solo se cargan autos de menos de ${fmtPlata(TOPE_USD, 'USD')}.`, 'error', 6000);
      return;
    }
    const mm = ordenarMarcaModelo(f);
    const anio = leerAnio(f.anio);
    guardar('vehiculos', {
      id: uuid(), dominio: '', tipo: tipoPorModelo(mm.marca, mm.modelo) || 'auto', ...mm,
      anio, km: leerNum(f.km, { escribiendo: true }),
      tenencia: 'proveedor', proveedor_id: id, moneda: f.moneda, precio_proveedor: precio, precio,
      creado: new Date().toISOString(), publicado: false, archivado: false, ml_estado: 'no', mp_estado: 'no', precio_consultar: false,
    });
    aviso(`Agregado: ${[mm.marca, mm.modelo, mm.version, anio].filter(Boolean).join(' ')}`);
    const moneda = f.moneda;
    form.reset();
    form.elements.moneda.value = moneda;
    form.elements.marca.focus();
  });

  const enVenta = v => filas('ventas').some(x => x.vehiculo_id === v.id) || filas('permutas').some(x => x.vehiculo_id === v.id);
  const borrarAutos = vs => { for (const v of vs) borrarAuto(v); };

  // ---- Carga desde MercadoLibre (archivo CSV o tabla que arma Claude) ----
  let leidos = [];
  const vistaMl = cont.querySelector('#vista-ml');
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  // Primero los que ya tienen seguimiento con clientes: si uno estaba cargado dos veces, queda ese
  const comparar = () => {
    const seguidos = new Set(filas('oportunidades').map(o => o.vehiculo_id));
    const cargados = suyos().sort((a, b) => seguidos.has(b.id) - seguidos.has(a.id));
    return compararLista(leidos.filter(a => !superaTope(a)), cargados, enVenta);
  };
  const crearAuto = campos => guardar('vehiculos', {
    id: uuid(), dominio: '', tipo: 'auto', anio: null, km: null, color: '', combustible: '', transmision: '', moneda: 'USD', precio: null, precio_proveedor: null,
    notas: '', ...campos, tenencia: 'proveedor', proveedor_id: id,
    creado: new Date().toISOString(), publicado: false, archivado: false, ml_estado: 'no', mp_estado: 'no', precio_consultar: false,
  });
  const terminarMl = texto => {
    aviso(texto, 'ok', 8000);
    cont.querySelector('#pegar-ml').value = '';
    vistaMl.innerHTML = '';
    leidos = [];
  };
  const reemplazar = async () => {
    const p = comparar();
    const nombre = porId('proveedores', id).nombre || 'este proveedor';
    const partes = [
      p.crear.length && `Se agregan: ${p.crear.length}.`,
      p.actualizar.length && `Ya estaban y se actualizan: ${p.actualizar.length}.`,
      p.borrar.length && `No están en la lista y se borran, con sus fotos y seguimiento: ${p.borrar.length}.`,
    ].filter(Boolean).join(' ');
    if (!(await confirmar(`¿Dejar a ${nombre} solo con los autos de esta lista? ${partes} No se puede deshacer.`, 'Sí, reemplazar'))) return;
    borrarAutos(p.borrar);
    for (const u of p.actualizar) {
      const cambios = Object.entries({ ...u.campos, archivado: false }).filter(([c, v]) => u.actual[c] !== v);
      if (cambios.length) guardar('vehiculos', { id: u.actual.id, ...Object.fromEntries(cambios) });
    }
    for (const u of p.crear) crearAuto(u.campos);
    terminarMl(`Listo: ${nombre} quedó con ${plural(p.crear.length + p.actualizar.length, 'auto', 'autos')}. Esperá a que arriba diga "Guardado".`);
  };
  const verMl = texto => {
    leidos = leerListaML(texto);
    if (!leidos.length) {
      vistaMl.innerHTML = '<p class="error">No encontré autos. Tiene que ser una tabla con al menos las columnas Marca y Modelo (usá "Copiar pedido para Claude").</p>';
      return;
    }
    const p = comparar();
    const entran = leidos.filter(a => !superaTope(a));
    const caros = leidos.length - entran.length;
    const repetidos = entran.length - p.unicos.length;
    const marca = a => {
      if (superaTope(a)) return insignia(`${fmtPlata(TOPE_USD, 'USD')} o más: no se carga`, 'impaga');
      const i = entran.indexOf(a);
      const u = p.unicos.find(x => x.indices.includes(i));
      if (u.elegido !== i) return insignia('Repetido: no se carga', 'gris');
      if (!u.actual) return insignia('Nuevo', 'bueno');
      return enVenta(u.actual) ? insignia('Vendido: no se toca', 'vendido') : insignia('Ya cargado', 'gris');
    };
    const hayAutos = suyos().length > 0;
    const resumen = [
      plural(p.crear.length, 'nuevo', 'nuevos'),
      p.actualizar.length && `${p.actualizar.length} ya cargado${p.actualizar.length > 1 ? 's' : ''}`,
      repetidos && plural(repetidos, 'aviso repetido que no se carga', 'avisos repetidos que no se cargan'),
      caros && `${caros} de ${fmtPlata(TOPE_USD, 'USD')} o más`,
      hayAutos && p.borrar.length && plural(p.borrar.length, 'cargado que no está en la lista', 'cargados que no están en la lista'),
    ].filter(Boolean).join(' · ');
    const nuevos = p.crear.length;
    vistaMl.innerHTML = `<p class="nota"><b>${plural(leidos.length, 'aviso leído', 'avisos leídos')}:</b> ${esc(resumen)}.</p>
      <div class="acciones acciones-ml">
        ${hayAutos && p.unicos.length > p.vendidos.length ? `<button type="button" class="btn btn-primario" id="reemplazar-ml">Reemplazar por esta lista (${p.unicos.length - p.vendidos.length})</button>` : ''}
        ${nuevos ? `<button type="button" class="btn${hayAutos ? '' : ' btn-primario'}" id="cargar-ml">${hayAutos ? 'Solo agregar' : 'Cargar'} ${plural(nuevos, `auto${hayAutos ? ' nuevo' : ''}`, `autos${hayAutos ? ' nuevos' : ''}`)}</button>` : ''}
      </div>
      ${p.unicos.length ? '' : `<p class="chico">No hay autos de menos de ${esc(fmtPlata(TOPE_USD, 'USD'))}.</p>`}
      <div class="tabla-cont"><table class="tabla tabla-ml">
        <thead><tr><th>Vehículo</th><th>Año</th><th>Km</th><th>Precio</th><th></th></tr></thead>
        <tbody>${leidos.map(a => `<tr>
          <td data-e="Vehículo"><div><b>${esc([a.marca, a.modelo].filter(Boolean).join(' ') || 'Sin datos')}</b>
            <small class="chico">${esc([a.combustible, a.transmision, a.color].filter(Boolean).join(' · '))}</small></div></td>
          <td data-e="Año">${esc(a.anio || '—')}</td>
          <td data-e="Km">${esc(a.km != null ? fmtKm(a.km) : '—')}</td>
          <td data-e="Precio">${a.precio ? esc(fmtPlata(a.precio, a.moneda || 'USD')) : '<span class="naranja">Sin precio</span>'}</td>
          <td>${marca(a)}</td>
        </tr>`).join('')}</tbody></table></div>`;
    vistaMl.querySelector('#reemplazar-ml')?.addEventListener('click', reemplazar);
    vistaMl.querySelector('#cargar-ml')?.addEventListener('click', () => {
      const { crear } = comparar();
      for (const u of crear) crearAuto(u.campos);
      terminarMl(`Listo: ${crear.length === 1 ? 'se cargó 1 auto' : `se cargaron ${crear.length} autos`}`);
    });
  };
  cont.querySelector('#archivo-ml').addEventListener('change', async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let texto = await f.text();
    // Archivos de Excel en español a veces vienen en Latin-1
    if (texto.includes('\ufffd')) texto = new TextDecoder('windows-1252').decode(await f.arrayBuffer());
    cont.querySelector('#pegar-ml').value = '';
    verMl(texto.replace(/^\ufeff/, ''));
    vistaMl.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  cont.querySelector('#ver-ml').onclick = () => verMl(cont.querySelector('#pegar-ml').value);
  cont.querySelector('#copiar-pedido').onclick = async () => {
    if (await copiar(pedidoClaude())) aviso('Pedido copiado: pegalo en Claude y agregá los links de los avisos');
  };

  // Borrar: solo sus autos, o el proveedor con sus autos. Los que estan en una venta o permuta quedan.
  const borrarTodo = async (queBorrar) => {
    const p = porId('proveedores', id);
    const todos = suyos();
    const sePueden = todos.filter(v => !enVenta(v));
    const quedan = todos.length - sePueden.length;
    if (queBorrar === 'autos' && !sePueden.length) {
      aviso(todos.length ? 'Sus autos están en ventas: no se pueden borrar.' : 'Este proveedor no tiene autos cargados.', 'info', 6000);
      return;
    }
    const nombre = p.nombre || 'este proveedor';
    const autosTxt = `${sePueden.length} auto${sePueden.length === 1 ? '' : 's'}`;
    const pregunta = queBorrar === 'autos'
      ? `¿Borrar los ${autosTxt} de ${nombre}, con sus fotos y papeles? No se puede deshacer.`
      : `¿Borrar ${nombre}${sePueden.length ? ` y sus ${autosTxt}, con fotos y papeles` : ''}? No se puede deshacer.`;
    if (!(await confirmar(pregunta, 'Sí, borrar'))) return;
    borrarAutos(sePueden);
    const avisoQuedan = quedan ? ` Quedaron ${quedan} que están en una venta.` : '';
    if (queBorrar === 'todo') {
      borrar('proveedores', p);
      aviso(`Listo: se borró ${nombre}${sePueden.length ? ` y ${autosTxt}` : ''}.${avisoQuedan}`, 'ok', 6000);
      location.hash = '#/proveedores';
    } else {
      aviso(`Listo: se borraron ${autosTxt}.${avisoQuedan}`, 'ok', 6000);
    }
  };
  // Escuchar en elementos de esta pantalla (no en "cont", que se reutiliza entre pantallas)
  const alBorrar = async e => {
    const b = e.target.closest('[data-borrar-prov]');
    if (b) { borrarTodo(b.dataset.borrarProv); return; }
    if (!e.target.closest('#borrar-menu')) return;
    const n = suyos().length;
    const r = await dialogo({
      titulo: 'Borrar',
      aceptar: 'Seguir',
      campos: [{ nombre: 'que', etiqueta: '¿Qué querés borrar?', tipo: 'select', valor: n ? 'autos' : 'todo',
        opciones: { ...(n ? { autos: `Solo sus autos (${n})` } : {}), todo: n ? 'El proveedor y todos sus autos' : 'El proveedor' } }],
    });
    if (r) borrarTodo(r.que);
  };
  cont.querySelector('#acc').addEventListener('click', alBorrar);
  cont.querySelector('#peligro').addEventListener('click', alBorrar);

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
