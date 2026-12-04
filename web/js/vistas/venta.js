import { filas, porId, guardar, borrar } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, hoy, normDominio, uuid, fmtPlata, aviso, confirmar, dialogo, linkWhatsApp, $$, debounce } from '../util.js';
import { VENTA_ESTADOS, opcionesTipo, COMBUSTIBLES, TRANSMISIONES } from '../constantes.js';
import { etiquetaHTML, etiquetaVehiculo, vehiculoPorDominio, ventaActivaDe, estadoVehiculo, resumenDocs, interesadoActivo, textoBusqueda, esComprador } from '../negocio.js';
import {
  camposHTML, enlazar, refrescarCampos, documentacionHTML, enlazarDocumentacion, buscadorDominio, redibujarSiLibre, insignia, autocompletarMarcaModelo, ordenarMarcaModelo,
} from '../componentes.js';
import { camposVehiculo } from './vehiculo.js';
import { nuevoVehiculo } from './vehiculos.js';
import { app } from '../estado-app.js';

const BORRADOR = 'engel-borrador-venta';

const opcionesVendedor = () => ({
  '': '— Sin asignar —',
  ...Object.fromEntries(filas('miembros').filter(m => m.activo).map(m => [m.user_id, m.nombre || m.email])),
});
const opcionesInteresado = actual => ({
  '': '— Ninguno —',
  ...Object.fromEntries(filas('interesados').filter(i => (esComprador(i) && interesadoActivo(i)) || i.id === actual)
    .map(i => [i.id, `${i.nombre || 'Sin nombre'} (busca: ${textoBusqueda(i)})`])),
});

export default function venta(cont, [id, vehiculoId]) {
  if (id === 'nueva') return nueva(cont, vehiculoId);
  return detalle(cont, id);
}

// ------------------------------------------------------------------
// Venta nueva: se elige un auto que ya esta en stock (no se vuelve a
// cargar) y, si hay permuta, se cargan los autos que entrega el cliente.
// El borrador se guarda solo en el navegador.
// ------------------------------------------------------------------
const camposPermuta = () => [
  { c: 'dominio', e: 'Dominio (patente)', placeholder: 'AB123CD o ABC123' },
  ...camposVehiculo({}).filter(f => f.c !== 'dominio'),
];
const enStockLibre = v => estadoVehiculo(v).clave === 'stock';

function nueva(cont, vehiculoInicial) {
  let b;
  try { b = JSON.parse(localStorage.getItem(BORRADOR)) || {}; } catch { b = {}; }
  if (vehiculoInicial && b.vehiculo_id && b.vehiculo_id !== vehiculoInicial) b = {};
  const ini = { estado: 'en_proceso', fecha_venta: hoy(), vendedor_id: app.usuario.userId, permutas: [], ...b };
  if (vehiculoInicial) ini.vehiculo_id = vehiculoInicial;
  const hayBorrador = Object.keys(b).length > 0;
  let elegido = ini.vehiculo_id ? porId('vehiculos', ini.vehiculo_id) : null;
  if (elegido && !enStockLibre(elegido)) elegido = null;
  let perms = Array.isArray(ini.permutas) ? ini.permutas : [];

  const volver = vehiculoInicial ? `#/vehiculo/${vehiculoInicial}` : '#/ventas';
  cont.innerHTML = `
    <a class="volver" href="${volver}">${icono('atras')} ${vehiculoInicial ? 'Vehículo' : 'Ventas'}</a>
    <h1>Nueva venta</h1>
    ${hayBorrador ? '<p class="nota">Se recuperó un borrador sin terminar. <button class="btn btn-chico" id="descartar">Descartar borrador</button></p>' : ''}
    <form id="form" class="pila" novalidate>
      <section class="tarjeta"><h2>Vehículo que se vende</h2><div id="auto-venta"></div></section>
      <section class="tarjeta">
        <h2>Cliente</h2>
        ${camposHTML(ini, [
          { c: 'interesado_id', e: '¿Era un interesado cargado?', tipo: 'select', opciones: opcionesInteresado(), ancho: 'full' },
          { c: 'cliente_nombre', e: 'Nombre del cliente' },
          { c: 'cliente_contacto', e: 'Teléfono / contacto', tipo: 'tel' },
        ])}
      </section>
      <section class="tarjeta">
        <h2>Venta</h2>
        ${camposHTML(ini, [
          { c: 'vendedor_id', e: 'Vendedor', tipo: 'select', opciones: opcionesVendedor() },
          { c: 'estado', e: 'Estado', tipo: 'select', opciones: VENTA_ESTADOS },
          { c: 'fecha_venta', e: 'Fecha de venta', tipo: 'date' },
          { c: 'fecha_entrega', e: 'Fecha estimada de entrega', tipo: 'date' },
          { c: 'notas', e: 'Notas', tipo: 'textarea', ancho: 'full' },
        ])}
      </section>
      <section class="tarjeta">
        <h2>Permuta</h2>
        <p class="chico">Si el cliente entrega un auto en parte de pago, cargalo acá. Al guardar la venta entra al stock con sus papeles.</p>
        <div id="perms"></div>
        <button type="button" class="btn" id="mas-perm">${icono('mas')} Agregar auto en permuta</button>
      </section>
      <p id="error" class="error" role="alert" hidden></p>
      <div class="acciones"><a class="btn" href="${volver}">Cancelar</a><button class="btn btn-primario" type="submit">Guardar venta</button></div>
    </form>`;

  const form = cont.querySelector('#form');
  const autoVenta = cont.querySelector('#auto-venta');
  const permsCont = cont.querySelector('#perms');

  const leerPerms = () => $$('.permuta-nueva', permsCont).map(div => {
    const o = {};
    for (const el of $$('[data-c]', div)) o[el.dataset.c] = el.value;
    return o;
  });
  const valores = () => {
    const o = { vehiculo_id: elegido?.id || '', permutas: leerPerms() };
    for (const el of $$('[data-c]', form)) if (!el.closest('.permuta-nueva')) o[el.dataset.c] = el.value;
    return o;
  };
  const guardarBorrador = debounce(() => {
    try { localStorage.setItem(BORRADOR, JSON.stringify(valores())); } catch { /* sin espacio */ }
  }, 400);

  const dibujarAuto = () => {
    if (elegido) {
      const r = resumenDocs(elegido.id);
      autoVenta.innerHTML = `<div class="auto-elegido">
          <div><b>${etiquetaHTML(elegido)}</b>
            <div class="chico">${elegido.tenencia === 'consigna' ? `Consigna${elegido.titular ? ` de ${esc(elegido.titular)}` : ''}` : 'Propio'}
              · Papeles ${r.ok}/${r.total} · ${esc(fmtPlata(elegido.precio, elegido.moneda) || 'Sin precio')}</div></div>
          ${vehiculoInicial ? '' : '<button type="button" class="btn btn-chico" id="cambiar">Cambiar</button>'}
        </div>
        <p class="chico">La venta usa los datos y los papeles que ya tiene el vehículo.</p>`;
      cont.querySelector('#cambiar')?.addEventListener('click', () => { elegido = null; dibujarAuto(); guardarBorrador(); cont.querySelector('#buscar-auto')?.focus(); });
      return;
    }
    autoVenta.innerHTML = `<div class="campo"><label for="buscar-auto">Buscá el auto en stock</label>
        <input id="buscar-auto" placeholder="Dominio, marca o modelo"></div>
      <p class="chico">¿Todavía no está cargado? <button type="button" class="btn btn-chico" id="cargar-auto">${icono('mas')} Cargar vehículo</button></p>`;
    const inp = cont.querySelector('#buscar-auto');
    buscadorDominio(inp, { filtro: enStockLibre, alElegir: v => { elegido = v; dibujarAuto(); guardarBorrador(); } });
    cont.querySelector('#cargar-auto').onclick = async () => {
      const v = await nuevoVehiculo({ dominio: normDominio(inp.value) }, { ir: false });
      if (!v) return;
      if (!enStockLibre(v)) { aviso('Ese vehículo ya tiene una venta activa.', 'error'); return; }
      elegido = v; dibujarAuto(); guardarBorrador();
    };
  };

  const dibujarPerms = () => {
    permsCont.innerHTML = perms.map((p, i) => `<div class="permuta-nueva" data-i="${i}">
        <div class="permuta-cab"><h3>Auto en permuta${perms.length > 1 ? ` ${i + 1}` : ''}</h3>
          <button type="button" class="btn btn-chico" data-quitar-perm="${i}">Quitar</button></div>
        ${camposHTML({ tipo: 'auto', ...p }, camposPermuta())}
      </div>`).join('');
    for (const div of $$('.permuta-nueva', permsCont)) {
      autocompletarMarcaModelo(div, { marca: '[data-c=marca]', modelo: '[data-c=modelo]', version: '[data-c=version]', tipo: '[data-c=tipo]' });
      const dom = div.querySelector('[data-c=dominio]');
      const revisar = () => {
        const ex = normDominio(dom.value) ? vehiculoPorDominio(normDominio(dom.value)) : null;
        let nota = div.querySelector('.nota-perm');
        if (!nota) { nota = document.createElement('p'); nota.className = 'nota bueno nota-perm'; div.querySelector('.permuta-cab').after(nota); }
        nota.hidden = !ex;
        div.classList.toggle('usa-existente', !!ex);
        if (ex) nota.innerHTML = `${etiquetaHTML(ex)} ya está cargado: se usa ese vehículo con sus datos y papeles.`;
      };
      dom.addEventListener('input', revisar);
      if (dom.value) revisar();
    }
  };
  permsCont.addEventListener('click', e => {
    const q = e.target.closest('[data-quitar-perm]');
    if (!q) return;
    perms = leerPerms();
    perms.splice(Number(q.dataset.quitarPerm), 1);
    dibujarPerms(); guardarBorrador();
  });
  cont.querySelector('#mas-perm').onclick = () => {
    perms = [...leerPerms(), { tipo: 'auto' }];
    dibujarPerms(); guardarBorrador();
    $$('.permuta-nueva', permsCont).at(-1).querySelector('[data-c=dominio]').focus();
  };

  dibujarAuto();
  dibujarPerms();
  form.addEventListener('input', guardarBorrador);
  form.addEventListener('change', e => {
    guardarBorrador();
    if (e.target.dataset.c === 'interesado_id' && e.target.value) {
      const i = porId('interesados', e.target.value);
      const nom = form.querySelector('[data-c=cliente_nombre]');
      const tel = form.querySelector('[data-c=cliente_contacto]');
      if (!nom.value) nom.value = i.nombre;
      if (!tel.value) tel.value = i.telefono;
    }
  });
  cont.querySelector('#descartar')?.addEventListener('click', () => {
    localStorage.removeItem(BORRADOR);
    location.hash = '#/ventas';
    setTimeout(() => { location.hash = vehiculoInicial ? `#/venta/nueva/${vehiculoInicial}` : '#/venta/nueva'; }, 0);
  });

  form.onsubmit = e => {
    e.preventDefault();
    const err = cont.querySelector('#error');
    const falla = t => { err.textContent = t; err.hidden = false; };
    const v = valores();
    if (!elegido) return falla('Elegí el vehículo que se vende.');
    if (ventaActivaDe(elegido.id)) return falla('Ese vehículo ya tiene una venta activa.');
    const permsValidas = v.permutas.filter(p => p.dominio || p.marca || p.modelo);
    const num = x => (x === '' || x == null ? null : Number(String(x).replace(/\D/g, '')) || null);
    const ventaId = uuid();
    guardar('ventas', {
      id: ventaId, vehiculo_id: elegido.id, vendedor_id: v.vendedor_id || null, interesado_id: v.interesado_id || null,
      cliente_nombre: v.cliente_nombre || '', cliente_contacto: v.cliente_contacto || '',
      fecha_venta: v.fecha_venta || hoy(), fecha_entrega: v.fecha_entrega || null, estado: v.estado || 'en_proceso',
      notas: v.notas || '',
    });
    for (const p of permsValidas) {
      const dom = normDominio(p.dominio);
      let auto = dom ? vehiculoPorDominio(dom) : null;
      if (auto && auto.id === elegido.id) continue;
      if (!auto) {
        auto = {
          id: uuid(), dominio: dom, tipo: p.tipo || 'auto', ...ordenarMarcaModelo(p), anio: num(p.anio), km: num(p.km),
          color: p.color || '', combustible: p.combustible || '', transmision: p.transmision || '', tenencia: 'propio',
          titular: v.cliente_nombre || '', moneda: 'ARS', publicado: false, archivado: false, ml_estado: 'no', mp_estado: 'no',
          precio_consultar: false, creado: new Date().toISOString(),
        };
        guardar('vehiculos', auto);
      }
      guardar('permutas', { id: uuid(), venta_id: ventaId, vehiculo_id: auto.id });
    }
    if (v.interesado_id) marcarCompra(v.interesado_id, elegido.id);
    localStorage.removeItem(BORRADOR);
    aviso(permsValidas.length ? 'Venta guardada. La permuta quedó en stock.' : 'Venta guardada');
    location.hash = `#/venta/${ventaId}`;
  };
  return null;
}

// ------------------------------------------------------------------
// Detalle de una venta (todo se guarda solo)
// ------------------------------------------------------------------
function detalle(cont, id) {
  const s0 = porId('ventas', id);
  if (!s0) {
    cont.innerHTML = '<p class="vacio">Esta venta no existe o fue borrada. <a href="#/ventas">Volver a ventas</a></p>';
    return null;
  }
  cont.innerHTML = `
    <a class="volver" href="#/ventas">${icono('atras')} Ventas</a>
    <div class="cabecera"><div><h1 id="titulo"></h1><div id="sub" class="subtitulo"></div></div></div>
    <section class="tarjeta"><h2>Datos de la venta</h2><div id="f-venta"></div></section>
    <section class="tarjeta"><h2>Vehículo vendido</h2><div id="auto"></div></section>
    <section class="tarjeta"><h2>Permutas (autos recibidos en parte de pago)</h2><div id="permutas"></div>
      <div class="agregar-permuta">
        <div class="campo"><label for="dom-perm">Agregar auto en permuta: dominio</label><input id="dom-perm" placeholder="Dominio del auto que entrega el cliente"></div>
        <button class="btn" id="agregar-perm">+ Agregar</button>
      </div>
    </section>
    <section class="tarjeta peligro"><h2>Borrar venta</h2>
      <p class="chico">El vehículo y sus papeles vuelven al stock. Los autos de las permutas quedan en stock.</p>
      <button class="btn btn-peligro" id="borrar">Borrar venta</button></section>`;

  const cab = () => {
    const s = porId('ventas', id);
    const v = porId('vehiculos', s.vehiculo_id);
    cont.querySelector('#titulo').textContent = `Venta: ${etiquetaVehiculo(v)}`;
    cont.querySelector('#sub').innerHTML = `${insignia(VENTA_ESTADOS[s.estado], s.estado)} ${s.cliente_contacto
      ? `<a class="btn btn-wa btn-chico" target="_blank" rel="noopener" href="${esc(linkWhatsApp(s.cliente_contacto))}">WhatsApp al cliente</a>` : ''}`;
  };

  const fVenta = cont.querySelector('#f-venta');
  const dibujarForm = () => {
    const s = porId('ventas', id);
    fVenta.innerHTML = camposHTML(s, [
      { c: 'cliente_nombre', e: 'Cliente' },
      { c: 'cliente_contacto', e: 'Teléfono / contacto', tipo: 'tel' },
      { c: 'vendedor_id', e: 'Vendedor', tipo: 'select', opciones: opcionesVendedor() },
      { c: 'estado', e: 'Estado', tipo: 'select', opciones: VENTA_ESTADOS },
      { c: 'fecha_venta', e: 'Fecha de venta', tipo: 'date' },
      { c: 'fecha_entrega', e: 'Fecha estimada de entrega', tipo: 'date' },
      { c: 'interesado_id', e: 'Interesado vinculado', tipo: 'select', opciones: opcionesInteresado(s.interesado_id) },
      { c: 'notas', e: 'Notas', tipo: 'textarea', ancho: 'full' },
    ]);
    enlazar(fVenta, 'ventas', { id }, (c, valor) => {
      if (c === 'estado') cab();
      if (c === 'interesado_id' && valor) marcarCompra(valor, porId('ventas', id).vehiculo_id);
    });
  };

  const autoCont = cont.querySelector('#auto');
  const dibujarAuto = () => {
    const s = porId('ventas', id);
    const v = porId('vehiculos', s.vehiculo_id);
    autoCont.innerHTML = `<p><a href="#/vehiculo/${v.id}"><b>${etiquetaHTML(v)}</b></a>
      · ${v.tenencia === 'consigna' ? `Consigna${v.titular ? ` de ${esc(v.titular)}` : ''}` : 'Propio'}
      · <a href="#/vehiculo/${v.id}">Editar datos del auto</a></p>
      <h3>Papeles</h3><div class="docs-cont">${documentacionHTML(v.id)}</div>`;
    enlazarDocumentacion(autoCont.querySelector('.docs-cont'), v.id);
  };

  const permCont = cont.querySelector('#permutas');
  const dibujarPermutas = () => {
    const ps = filas('permutas').filter(p => p.venta_id === id);
    permCont.innerHTML = ps.length ? ps.map(p => {
      const v = porId('vehiculos', p.vehiculo_id);
      const r = resumenDocs(p.vehiculo_id);
      return `<details class="permuta" data-perm="${p.id}">
        <summary><b>${etiquetaHTML(v)}</b> ${insignia(`Papeles ${r.ok}/${r.total}`, r.completo ? 'ok' : 'pendiente')}</summary>
        <p><a href="#/vehiculo/${p.vehiculo_id}">Ver / editar el auto</a> · <button class="btn btn-chico" data-quitar="${p.id}">Quitar permuta</button></p>
        <div class="docs-cont" data-veh="${p.vehiculo_id}">${documentacionHTML(p.vehiculo_id)}</div>
      </details>`;
    }).join('') : '<p class="chico">Sin permutas.</p>';
    for (const dc of $$('.docs-cont[data-veh]', permCont)) enlazarDocumentacion(dc, dc.dataset.veh);
  };

  cab();
  dibujarForm();
  dibujarAuto();
  dibujarPermutas();

  const domPerm = cont.querySelector('#dom-perm');
  const s0Veh = s0.vehiculo_id;
  buscadorDominio(domPerm, { filtro: v => v.id !== s0Veh && !filas('permutas').some(p => p.venta_id === id && p.vehiculo_id === v.id) });
  cont.querySelector('#agregar-perm').onclick = async () => {
    const d = normDominio(domPerm.value);
    let v = d ? vehiculoPorDominio(d) : null;
    if (v && (v.id === s0Veh || filas('permutas').some(p => p.venta_id === id && p.vehiculo_id === v.id))) {
      aviso('Ese vehículo ya está en esta venta', 'error');
      return;
    }
    if (!v) {
      const r = await dialogo({
        titulo: 'Auto recibido en permuta',
        aceptar: 'Agregar',
        alAbrir: f => autocompletarMarcaModelo(f, { marca: '[name=marca]', modelo: '[name=modelo]', version: '[name=version]', tipo: '[name=tipo]' }),
        campos: [
          { nombre: 'dominio', etiqueta: 'Dominio', valor: d },
          { nombre: 'tipo', etiqueta: 'Tipo', tipo: 'select', opciones: opcionesTipo(), valor: 'auto' },
          { nombre: 'marca', etiqueta: 'Marca', valor: '', placeholder: 'Ej: Toyota', autocomplete: 'off' },
          { nombre: 'modelo', etiqueta: 'Modelo', valor: '', placeholder: 'Ej: Corolla', autocomplete: 'off' },
          { nombre: 'version', etiqueta: 'Versión (opcional)', valor: '', placeholder: 'Ej: XEI 2.0 CVT', ayuda: 'Si escribís todo junto en Modelo, se separa solo.' },
          { nombre: 'anio', etiqueta: 'Año', tipo: 'number' },
          { nombre: 'km', etiqueta: 'Kilómetros', tipo: 'number' },
          { nombre: 'color', etiqueta: 'Color' },
          { nombre: 'combustible', etiqueta: 'Combustible', tipo: 'select', opciones: { '': '—', ...Object.fromEntries(COMBUSTIBLES.map(x => [x, x])) } },
          { nombre: 'transmision', etiqueta: 'Transmisión', tipo: 'select', opciones: { '': '—', ...Object.fromEntries(TRANSMISIONES.map(x => [x, x])) } },
        ],
      });
      if (!r) return;
      const dom = normDominio(r.dominio);
      v = dom ? vehiculoPorDominio(dom) : null;
      if (!v) {
        v = {
          id: uuid(), dominio: dom, tipo: r.tipo, ...ordenarMarcaModelo(r),
          anio: r.anio ? Number(r.anio) : null, km: r.km ? Number(r.km) : null, color: r.color, combustible: r.combustible,
          transmision: r.transmision, tenencia: 'propio', titular: porId('ventas', id).cliente_nombre || '', moneda: 'ARS', publicado: false,
          archivado: false, ml_estado: 'no', mp_estado: 'no', precio_consultar: false, creado: new Date().toISOString(),
        };
        guardar('vehiculos', v);
      }
    }
    guardar('permutas', { id: uuid(), venta_id: id, vehiculo_id: v.id });
    domPerm.value = '';
    aviso('Permuta agregada: el auto queda en stock con sus papeles');
  };

  permCont.addEventListener('click', async e => {
    const q = e.target.closest('[data-quitar]');
    if (!q) return;
    const p = porId('permutas', q.dataset.quitar);
    if (!(await confirmar(`¿Quitar ${etiquetaVehiculo(porId('vehiculos', p.vehiculo_id))} de esta venta? El auto y sus papeles quedan en stock.`, 'Quitar'))) return;
    borrar('permutas', p);
  });

  cont.querySelector('#borrar').onclick = async () => {
    if (!(await confirmar('¿Borrar esta venta? El vehículo y sus papeles vuelven al stock.', 'Borrar venta'))) return;
    const s = porId('ventas', id);
    for (const p of filas('permutas').filter(x => x.venta_id === id)) borrar('permutas', p);
    borrar('ventas', s);
    location.hash = '#/ventas';
  };

  return {
    actualizar(tabla) {
      const s = porId('ventas', id);
      if (!s) { cont.innerHTML = '<p class="vacio">Esta venta fue borrada. <a href="#/ventas">Volver</a></p>'; return; }
      cab();
      if (tabla === 'ventas') refrescarCampos(fVenta, s);
      if (tabla === 'miembros' || tabla === 'interesados') redibujarSiLibre(fVenta, dibujarForm);
      if (['documentos', 'archivos', 'vehiculos'].includes(tabla)) {
        redibujarSiLibre(autoCont, dibujarAuto);
        redibujarSiLibre(permCont, dibujarPermutas);
      }
      if (tabla === 'permutas') redibujarSiLibre(permCont, dibujarPermutas);
    },
  };
}

// El interesado compro: se cierra y, si habia una oportunidad con este auto, queda concretada
function marcarCompra(interesadoId, vehiculoId) {
  guardar('interesados', { id: interesadoId, estado: 'compro' });
  const clave = `${interesadoId}:v:${vehiculoId}`;
  guardar('oportunidades', { clave, comprador_id: interesadoId, vehiculo_id: vehiculoId, oferente_id: null, estado: 'concretada' });
}
