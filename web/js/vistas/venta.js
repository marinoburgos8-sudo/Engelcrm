import { filas, porId, guardar, borrar } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, hoy, normDominio, dominioValido, uuid, aviso, confirmar, dialogo, linkWhatsApp, $$, debounce } from '../util.js';
import { VENTA_ESTADOS, TIPOS } from '../constantes.js';
import { etiquetaHTML, etiquetaVehiculo, vehiculoPorDominio, ventaActivaDe, resumenDocs, interesadoActivo, textoBusqueda, esComprador } from '../negocio.js';
import {
  camposHTML, enlazar, refrescarCampos, documentacionHTML, enlazarDocumentacion, buscadorDominio, redibujarSiLibre, insignia, autocompletarMarcaModelo, ordenarMarcaModelo,
} from '../componentes.js';
import { camposVehiculo } from './vehiculo.js';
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

export default function venta(cont, [id]) {
  if (id === 'nueva') return nueva(cont);
  return detalle(cont, id);
}

// ------------------------------------------------------------------
// Venta nueva (con borrador que se guarda solo en el navegador)
// ------------------------------------------------------------------
function nueva(cont) {
  let b;
  try { b = JSON.parse(localStorage.getItem(BORRADOR)) || {}; } catch { b = {}; }
  const ini = {
    dominio: '', tipo: 'auto', tenencia: 'propio', estado: 'en_proceso', fecha_venta: hoy(),
    vendedor_id: app.usuario.userId, ...b,
  };
  const hayBorrador = Object.keys(b).length > 0;

  cont.innerHTML = `
    <a class="volver" href="#/ventas">${icono('atras')} Ventas</a>
    <h1>Nueva venta</h1>
    ${hayBorrador ? '<p class="nota">Se recuperó un borrador sin terminar. <button class="btn btn-chico" id="descartar">Descartar borrador</button></p>' : ''}
    <form id="form" class="pila" novalidate>
      <section class="tarjeta">
        <h2>Vehículo vendido</h2>
        <div class="campo"><label for="dominio">Dominio (patente)</label>
          <input id="dominio" name="dominio" value="${esc(ini.dominio)}" placeholder="Escribí el dominio o la marca" autocomplete="off"></div>
        <div id="info-auto"></div>
        <div id="campos-auto"></div>
      </section>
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
      <p id="error" class="error" role="alert" hidden></p>
      <div class="acciones"><a class="btn" href="#/ventas">Cancelar</a><button class="btn btn-primario" type="submit">Guardar venta</button></div>
    </form>`;

  const form = cont.querySelector('#form');
  const inputDom = cont.querySelector('#dominio');
  const valores = () => {
    const o = { dominio: normDominio(inputDom.value) };
    for (const el of $$('[data-c]', form)) o[el.dataset.c] = el.dataset.t === 'checkbox' ? el.checked : el.value;
    return o;
  };
  const guardarBorrador = debounce(() => {
    const o = valores();
    try { localStorage.setItem(BORRADOR, JSON.stringify(o)); } catch { /* sin espacio */ }
  }, 400);

  let autoExistente = null;
  const revisarAuto = () => {
    const d = normDominio(inputDom.value);
    autoExistente = d ? vehiculoPorDominio(d) : null;
    const info = cont.querySelector('#info-auto');
    const camposAuto = cont.querySelector('#campos-auto');
    if (autoExistente) {
      const otra = ventaActivaDe(autoExistente.id);
      const r = resumenDocs(autoExistente.id);
      info.innerHTML = otra
        ? `<p class="error">Este vehículo ya tiene una venta activa. <a href="#/venta/${otra.id}">Ver esa venta</a></p>`
        : `<p class="nota bueno"><b>${etiquetaHTML(autoExistente)}</b> ya está cargado: la venta usa sus datos y sus papeles (${r.ok}/${r.total} listos).</p>`;
      camposAuto.innerHTML = '';
    } else {
      info.innerHTML = d && !dominioValido(d) ? '<p class="nota">Ojo: no parece una patente argentina (ABC123 o AB123CD).</p>' : '';
      if (!camposAuto.innerHTML) {
        const v = valores();
        camposAuto.innerHTML = camposHTML({ ...ini, ...v }, [
          ...camposVehiculo({}).filter(f => f.c !== 'dominio'),
          { c: 'tenencia', e: 'Tenencia', tipo: 'select', opciones: { propio: 'Propio', consigna: 'Consigna' } },
          { c: 'titular', e: 'Titular / consignante (opcional)' },
          { c: 'consignante_contacto', e: 'Contacto del consignante (si es consigna)', tipo: 'tel' },
        ]);
        autocompletarMarcaModelo(camposAuto, { marca: '[data-c=marca]', modelo: '[data-c=modelo]', version: '[data-c=version]', tipo: '[data-c=tipo]' });
      }
    }
  };
  revisarAuto();
  buscadorDominio(inputDom, { alElegir: () => { revisarAuto(); guardarBorrador(); } });
  inputDom.addEventListener('input', () => { revisarAuto(); guardarBorrador(); });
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
    setTimeout(() => { location.hash = '#/venta/nueva'; }, 0);
  });

  form.onsubmit = e => {
    e.preventDefault();
    const err = cont.querySelector('#error');
    const v = valores();
    const num = x => (x === '' || x == null ? null : Number(String(x).replace(/\D/g, '')) || null);
    let vehiculoId;
    if (autoExistente) {
      if (ventaActivaDe(autoExistente.id)) { err.textContent = 'Ese vehículo ya tiene una venta activa.'; err.hidden = false; return; }
      vehiculoId = autoExistente.id;
    } else {
      if (!v.dominio && !v.marca && !v.modelo) {
        err.textContent = 'Cargá al menos el dominio o la marca y modelo del vehículo.';
        err.hidden = false;
        return;
      }
      vehiculoId = uuid();
      guardar('vehiculos', {
        id: vehiculoId, dominio: v.dominio, tipo: v.tipo || 'auto', marca: v.marca || '', modelo: v.modelo || '',
        version: v.version || '', anio: num(v.anio), km: num(v.km), color: v.color || '', combustible: v.combustible || '',
        transmision: v.transmision || '', tenencia: v.tenencia || 'propio', titular: v.titular || '',
        consignante_contacto: v.tenencia === 'consigna' ? v.consignante_contacto || '' : '',
        creado: new Date().toISOString(),
      });
    }
    const ventaId = uuid();
    guardar('ventas', {
      id: ventaId, vehiculo_id: vehiculoId, vendedor_id: v.vendedor_id || null, interesado_id: v.interesado_id || null,
      cliente_nombre: v.cliente_nombre || '', cliente_contacto: v.cliente_contacto || '',
      fecha_venta: v.fecha_venta || hoy(), fecha_entrega: v.fecha_entrega || null, estado: v.estado || 'en_proceso',
      notas: v.notas || '',
    });
    if (v.interesado_id) marcarCompra(v.interesado_id, vehiculoId);
    localStorage.removeItem(BORRADOR);
    aviso('Venta guardada');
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
        <div class="campo"><label for="dom-perm">Agregar permuta: dominio</label><input id="dom-perm" placeholder="Dominio del auto que entrega el cliente"></div>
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
          { nombre: 'tipo', etiqueta: 'Tipo', tipo: 'select', opciones: TIPOS, valor: 'auto' },
          { nombre: 'marca', etiqueta: 'Marca', valor: '', placeholder: 'Ej: Toyota', autocomplete: 'off' },
          { nombre: 'modelo', etiqueta: 'Modelo', valor: '', placeholder: 'Ej: Corolla', autocomplete: 'off' },
          { nombre: 'version', etiqueta: 'Versión (opcional)', valor: '', placeholder: 'Ej: XEI 2.0 CVT', ayuda: 'Si escribís todo junto en Modelo, se separa solo.' },
          { nombre: 'anio', etiqueta: 'Año', tipo: 'number' },
          { nombre: 'km', etiqueta: 'Kilómetros', tipo: 'number' },
        ],
      });
      if (!r) return;
      const dom = normDominio(r.dominio);
      v = dom ? vehiculoPorDominio(dom) : null;
      if (!v) {
        v = {
          id: uuid(), dominio: dom, tipo: r.tipo, ...ordenarMarcaModelo(r),
          anio: r.anio ? Number(r.anio) : null, km: r.km ? Number(r.km) : null, tenencia: 'propio', creado: new Date().toISOString(),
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
