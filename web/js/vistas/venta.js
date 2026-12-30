import { filas, porId, guardar, borrar } from '../datos.js';
import { icono } from '../iconos.js';
import {
  esc, hoy, normDominio, uuid, fmtFecha, fmtPlata, aviso, confirmar, dialogo, linkWhatsApp, $$, debounce, leerNum, leerAnio, errorAnio, proximoHabil, diaSemana, DIAS_SEMANA,
} from '../util.js';
import { VENTA_ESTADOS, opcionesTipo, COMBUSTIBLES, TRANSMISIONES } from '../constantes.js';
import {
  etiquetaHTML, etiquetaVehiculo, vehiculoPorDominio, ventaActivaDe, ventaEnCurso, ventaAnteriorDe, reingresar, deshacerReingreso, estadoVehiculo, resumenDocs,
  interesadoActivo, textoBusqueda, esComprador, tenenciaTexto, interesadoPorTelefono,
} from '../negocio.js';
import {
  camposHTML, enlazar, refrescarCampos, documentacionHTML, enlazarDocumentacion, buscadorDominio, redibujarSiLibre, insignia, autocompletarMarcaModelo, ordenarMarcaModelo,
} from '../componentes.js';
import { camposVehiculo } from './vehiculo.js';
import { nuevoVehiculo } from './vehiculos.js';
import { app } from '../estado-app.js';

// La venta a medio cargar queda en el navegador, para el mismo usuario; al cerrar la sesion se borra
const BORRADOR = 'engel-borrador-venta';
const claveBorrador = () => `${BORRADOR}-${app.usuario.userId}`;
export const borrarBorrador = () => localStorage.removeItem(claveBorrador());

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
  ...camposVehiculo().filter(f => f.c !== 'dominio'),
];
const enStockLibre = v => estadoVehiculo(v).clave === 'stock';

// Auto ya cargado que entra en permuta: que se le avisa a la persona ('' si no hay nada raro)
const vendidoA = s => `a ${s.cliente_nombre || 'un cliente'} (${fmtFecha(s.fecha_venta)})`;
const trabaPermuta = auto => {
  const s = ventaEnCurso(auto.id);
  return s ? `${etiquetaVehiculo(auto)} tiene una venta en curso ${vendidoA(s)}. Revisá el dominio.` : '';
};
// Lo que se recibe en parte de pago es nuestro: entra al stock como propio, aunque antes estuviera vendido, archivado o en consigna
const recibir = (auto, cliente) => reingresar(auto.id, { tenencia: 'propio', proveedor_id: null, titular: cliente || auto.titular || '' });

function nueva(cont, vehiculoInicial) {
  let b;
  localStorage.removeItem(BORRADOR); // antes era uno solo, lo veia cualquiera que entrara en esta computadora
  try { b = JSON.parse(localStorage.getItem(claveBorrador())) || {}; } catch { b = {}; }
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
  let terminada = false;
  const guardarBorrador = debounce(() => {
    if (terminada) return; // se guardo la venta justo despues de escribir
    try { localStorage.setItem(claveBorrador(), JSON.stringify(valores())); } catch { /* sin espacio */ }
  }, 400);

  const dibujarAuto = () => {
    if (elegido) {
      const r = resumenDocs(elegido.id);
      autoVenta.innerHTML = `<div class="auto-elegido">
          <div><b>${etiquetaHTML(elegido)}</b>
            <div class="chico">${esc(tenenciaTexto(elegido))}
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
      if (!enStockLibre(v)) { aviso('Ese vehículo no está en stock.', 'error'); return; }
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
        if (!ex) return;
        const traba = trabaPermuta(ex);
        const antes = ventaActivaDe(ex.id);
        nota.classList.toggle('bueno', !traba);
        nota.innerHTML = traba ? esc(traba) : antes
          ? `${etiquetaHTML(ex)} ya se había vendido ${esc(vendidoA(antes))}. Al guardar vuelve a entrar al stock con sus datos y papeles.`
          : `${etiquetaHTML(ex)} ya está cargado: se usa ese vehículo con sus datos y papeles.`;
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
    terminada = true;
    borrarBorrador();
    location.hash = '#/ventas';
    setTimeout(() => { location.hash = vehiculoInicial ? `#/venta/nueva/${vehiculoInicial}` : '#/venta/nueva'; }, 0);
  });

  form.onsubmit = async e => {
    e.preventDefault();
    const err = cont.querySelector('#error');
    const falla = t => { err.textContent = t; err.hidden = false; };
    const v = valores();
    if (!elegido) return falla('Elegí el vehículo que se vende.');
    if (ventaActivaDe(elegido.id)) return falla('Ese vehículo ya tiene una venta activa.');
    const permsValidas = v.permutas.filter(p => p.dominio || p.marca || p.modelo);
    const anioMal = permsValidas.filter(p => !vehiculoPorDominio(normDominio(p.dominio))).map(p => errorAnio(p.anio)).find(Boolean);
    if (anioMal) return falla(`Auto en permuta: ${anioMal}`);
    const repetidos = permsValidas.map(p => normDominio(p.dominio)).filter(Boolean);
    if (new Set(repetidos).size < repetidos.length) return falla('Hay dos autos en permuta con el mismo dominio.');
    if (elegido.dominio && repetidos.includes(normDominio(elegido.dominio))) return falla('El auto en permuta no puede ser el mismo que se vende. Revisá el dominio.');
    const traba = permsValidas.map(p => vehiculoPorDominio(normDominio(p.dominio))).filter(Boolean).map(trabaPermuta).find(Boolean);
    if (traba) return falla(`Auto en permuta: ${traba}`);
    err.hidden = true;
    // Si no se dijo que era un interesado, seguiria apareciendo para contactar
    const ya = !v.interesado_id && interesadoPorTelefono(v.cliente_contacto, i => esComprador(i) && interesadoActivo(i));
    if (ya && await confirmar(`${ya.nombre || 'Un cliente'} está en Interesados con ese teléfono. ¿Es quien compró? Así deja de aparecer para contactar.`, 'Sí, es el mismo', 'No')) v.interesado_id = ya.id;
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
      if (auto) recibir(auto, v.cliente_nombre);
      else {
        auto = {
          id: uuid(), dominio: dom, tipo: p.tipo || 'auto', ...ordenarMarcaModelo(p), anio: leerAnio(p.anio), km: leerNum(p.km, { escribiendo: true }),
          color: p.color || '', combustible: p.combustible || '', transmision: p.transmision || '', tenencia: 'propio',
          titular: v.cliente_nombre || '', moneda: 'ARS', publicado: false, archivado: false, ml_estado: 'no', mp_estado: 'no',
          precio_consultar: false, responsable_id: v.vendedor_id || app.usuario.userId, creado: new Date().toISOString(),
        };
        guardar('vehiculos', auto);
      }
      guardar('permutas', { id: uuid(), venta_id: ventaId, vehiculo_id: auto.id });
    }
    if (v.interesado_id && v.estado !== 'cancelado') marcarCompra(v.interesado_id, elegido.id);
    terminada = true;
    borrarBorrador();
    aviso(permsValidas.length ? 'Venta guardada. La permuta quedó en stock.' : 'Venta guardada');
    location.hash = `#/venta/${ventaId}`;
    return undefined;
  };
  return null;
}

// ------------------------------------------------------------------
// Una venta que se cancela o se borra: el auto vuelve solo al stock, y se pregunta lo que solo sabe la persona
// ------------------------------------------------------------------
// El cliente, si figura como "Compró" solo por esta venta
const clienteDe = (interesadoId, ventaId) => {
  const i = interesadoId && porId('interesados', interesadoId);
  return i?.estado === 'compro' && !filas('ventas').some(s => s.id !== ventaId && s.interesado_id === i.id && s.estado !== 'cancelado') ? i : null;
};
// Que dia hablarle: el que ya tenia, si todavia no llego, o el proximo dia habil
const cuandoHablarle = i => (i.proximo_contacto > hoy() ? i.proximo_contacto : proximoHabil(hoy()));
function reabrirCliente(id, vehiculoId, cambios = {}) {
  guardar('interesados', { id, estado: 'seguimiento', descartado: null, ...cambios });
  const op = filas('oportunidades').find(o => o.clave === `${id}:v:${vehiculoId}`);
  if (op?.estado === 'concretada') guardar('oportunidades', { clave: op.clave, estado: 'negociando' });
}
const permutasDe = ventaId => filas('permutas').filter(p => p.venta_id === ventaId);
const permutasEnStock = ventaId => permutasDe(ventaId).map(p => porId('vehiculos', p.vehiculo_id)).filter(v => v && enStockLibre(v));
function preguntasAlCaer(s, { borrando = false } = {}) {
  const cliente = clienteDe(s.interesado_id, s.id);
  const entrego = permutasEnStock(s.id).filter(v => !(borrando && ventaAnteriorDe(v.id)));
  const dia = cliente && cuandoHablarle(cliente);
  return [
    ...(cliente ? [{ nombre: 'sigue', tipo: 'checkbox', valor: true,
      etiqueta: `${cliente.nombre || 'El cliente'} sigue buscando auto: vuelve a Interesados, para contactar el ${DIAS_SEMANA[diaSemana(dia)]} ${fmtFecha(dia).slice(0, 5)}` }] : []),
    ...(entrego.length ? [{ nombre: 'devuelto', tipo: 'checkbox', etiqueta: `Se le devolvió ${entrego.map(etiquetaVehiculo).join(' y ')}: ya no está en stock` }] : []),
  ];
}
function alCaer(s, r) {
  if (r.sigue) reabrirCliente(s.interesado_id, s.vehiculo_id, { proximo_contacto: cuandoHablarle(porId('interesados', s.interesado_id)) });
  if (r.devuelto) {
    for (const v of permutasEnStock(s.id)) {
      if (ventaAnteriorDe(v.id)) deshacerReingreso(v.id); // vuelve a figurar vendido, como estaba
      else guardar('vehiculos', { id: v.id, archivado: true });
    }
  }
}
// Una venta cancelada que sigue adelante: el cliente vuelve a figurar que compro, y entra de nuevo lo que se le habia devuelto
function alSeguir(s) {
  if (s.interesado_id) marcarCompra(s.interesado_id, s.vehiculo_id);
  for (const p of permutasDe(s.id)) {
    const auto = porId('vehiculos', p.vehiculo_id);
    const otraVenta = filas('ventas').some(x => x.vehiculo_id === p.vehiculo_id && x.estado !== 'cancelado' && x.fecha_venta >= s.fecha_venta);
    if (auto && !enStockLibre(auto) && !otraVenta) recibir(auto, s.cliente_nombre);
  }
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
      <p class="chico">Solo si se cargó por error. Si la venta se cayó, elegí el estado <b>Cancelado</b>: así queda anotada.</p>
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
      { c: 'fecha_venta', e: 'Fecha de venta', tipo: 'date', obligatorio: true },
      { c: 'fecha_entrega', e: 'Fecha estimada de entrega', tipo: 'date' },
      { c: 'interesado_id', e: 'Interesado vinculado', tipo: 'select', opciones: opcionesInteresado(s.interesado_id) },
      { c: 'notas', e: 'Notas', tipo: 'textarea', ancho: 'full' },
    ]);
    enlazar(fVenta, 'ventas', { id }, c => {
      const antes = previa;
      previa = { ...porId('ventas', id) };
      if (c === 'estado') {
        cab();
        if (previa.estado === 'cancelado') aviso(`Venta cancelada. ${vuelveAlStock(previa)}`.trim(), 'info', 6000);
        else if (antes.estado === 'cancelado') alSeguir(previa);
      }
      if (c === 'interesado_id') {
        const otro = clienteDe(antes.interesado_id, id);
        if (otro) { reabrirCliente(otro.id, previa.vehiculo_id); aviso(`${otro.nombre || 'El otro cliente'} vuelve a figurar en Interesados.`, 'info', 6000); }
        if (previa.interesado_id && previa.estado !== 'cancelado') marcarCompra(previa.interesado_id, previa.vehiculo_id);
      }
    });
  };
  let previa = { ...s0 }; // como estaba antes del ultimo cambio
  const vuelveAlStock = s => (ventaActivaDe(s.vehiculo_id) || s.auto_volvio ? '' : `${etiquetaVehiculo(porId('vehiculos', s.vehiculo_id))} volvió al stock.`);
  // Antes de guardar el estado
  fVenta.addEventListener('change', async e => {
    const sel = e.target.closest('[data-c=estado]');
    const s = porId('ventas', id);
    if (!sel || !s) return;
    const dejar = () => { fVenta.querySelector('[data-c=estado]').value = porId('ventas', id)?.estado || s.estado; };
    // Una venta cancelada no puede seguir si el auto ya se vendio en otra
    const otra = s.estado === 'cancelado' && sel.value !== 'cancelado' && !s.auto_volvio && ventaActivaDe(s.vehiculo_id);
    if (otra) {
      e.stopPropagation();
      dejar();
      aviso(`Ese auto ya se vendió ${vendidoA(otra)}: esta venta tiene que quedar cancelada.`, 'error', 7000);
      return;
    }
    const campos = sel.value === 'cancelado' && s.estado !== 'cancelado' ? preguntasAlCaer(s) : [];
    if (!campos.length) return;
    e.stopPropagation();
    const r = await dialogo({
      titulo: '¿Se cayó la venta?', aceptar: 'Sí, cancelar la venta', cancelar: 'No, volver', campos,
      html: s.auto_volvio ? '' : `<p class="chico">${esc(etiquetaVehiculo(porId('vehiculos', s.vehiculo_id)))} vuelve al stock con sus papeles.</p>`,
    });
    if (!r) { dejar(); return; }
    guardar('ventas', { id, estado: 'cancelado' });
    alCaer(s, r);
    dejar();
    cab();
    aviso('Venta cancelada', 'info');
  }, true);

  const autoCont = cont.querySelector('#auto');
  const dibujarAuto = () => {
    const s = porId('ventas', id);
    const v = porId('vehiculos', s.vehiculo_id);
    autoCont.innerHTML = `<p><a href="#/vehiculo/${v.id}"><b>${etiquetaHTML(v)}</b></a>
      · ${esc(tenenciaTexto(v))}
      · <a href="#/vehiculo/${v.id}">Editar datos del auto</a></p>
      ${s.auto_volvio ? '<p class="nota">Después de esta venta el auto volvió a entrar al stock.</p>' : ''}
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
    let nuevo = false;
    let v = d ? vehiculoPorDominio(d) : null;
    const noVa = x => (x.id === s0Veh || filas('permutas').some(p => p.venta_id === id && p.vehiculo_id === x.id) ? 'Ese vehículo ya está en esta venta' : trabaPermuta(x));
    if (v && noVa(v)) { aviso(noVa(v), 'error', 7000); return; }
    if (!v) {
      const r = await dialogo({
        titulo: 'Auto recibido en permuta',
        aceptar: 'Agregar',
        alAbrir: f => autocompletarMarcaModelo(f, { marca: '[name=marca]', modelo: '[name=modelo]', version: '[name=version]', tipo: '[name=tipo]' }),
        validar: x => { const ya = normDominio(x.dominio) && vehiculoPorDominio(normDominio(x.dominio)); return ya ? noVa(ya) : errorAnio(x.anio); },
        campos: [
          { nombre: 'dominio', etiqueta: 'Dominio', valor: d },
          { nombre: 'tipo', etiqueta: 'Tipo', tipo: 'select', opciones: opcionesTipo(), valor: 'auto' },
          { nombre: 'marca', etiqueta: 'Marca', valor: '', placeholder: 'Ej: Toyota', autocomplete: 'off' },
          { nombre: 'modelo', etiqueta: 'Modelo', valor: '', placeholder: 'Ej: Corolla', autocomplete: 'off' },
          { nombre: 'version', etiqueta: 'Versión (opcional)', valor: '', placeholder: 'Ej: XEI 2.0 CVT', ayuda: 'Si escribís todo junto en Modelo, se separa solo.' },
          { nombre: 'anio', etiqueta: 'Año', tipo: 'num' },
          { nombre: 'km', etiqueta: 'Kilómetros', tipo: 'num' },
          { nombre: 'color', etiqueta: 'Color' },
          { nombre: 'combustible', etiqueta: 'Combustible', tipo: 'select', opciones: { '': '—', ...Object.fromEntries(COMBUSTIBLES.map(x => [x, x])) } },
          { nombre: 'transmision', etiqueta: 'Transmisión', tipo: 'select', opciones: { '': '—', ...Object.fromEntries(TRANSMISIONES.map(x => [x, x])) } },
        ],
      });
      if (!r) return;
      const dom = normDominio(r.dominio);
      v = dom ? vehiculoPorDominio(dom) : null;
      if (!v) {
        nuevo = true;
        v = {
          id: uuid(), dominio: dom, tipo: r.tipo, ...ordenarMarcaModelo(r),
          anio: leerAnio(r.anio), km: leerNum(r.km, { escribiendo: true }), color: r.color, combustible: r.combustible,
          transmision: r.transmision, tenencia: 'propio', titular: porId('ventas', id).cliente_nombre || '', moneda: 'ARS', publicado: false,
          archivado: false, ml_estado: 'no', mp_estado: 'no', precio_consultar: false,
          responsable_id: porId('ventas', id).vendedor_id || app.usuario.userId, creado: new Date().toISOString(),
        };
        guardar('vehiculos', v);
      }
    }
    const volvio = !nuevo && ventaActivaDe(v.id);
    if (!nuevo) recibir(v, porId('ventas', id).cliente_nombre);
    guardar('permutas', { id: uuid(), venta_id: id, vehiculo_id: v.id });
    domPerm.value = '';
    aviso(volvio ? 'Permuta agregada: el auto volvió al stock. Revisá kilómetros, precio y papeles.' : 'Permuta agregada: el auto queda en stock con sus papeles', 'ok', volvio ? 7000 : 3500);
  };

  permCont.addEventListener('click', async e => {
    const q = e.target.closest('[data-quitar]');
    if (!q) return;
    const p = porId('permutas', q.dataset.quitar);
    const antes = ventaAnteriorDe(p.vehiculo_id);
    if (!(await confirmar(`¿Quitar ${etiquetaVehiculo(porId('vehiculos', p.vehiculo_id))} de esta venta? ${antes
      ? `Vuelve a figurar como vendido ${vendidoA(antes)}.` : 'El auto y sus papeles quedan en stock.'}`, 'Quitar'))) return;
    quitarPermuta(p);
  });

  cont.querySelector('#borrar').onclick = async () => {
    const s = porId('ventas', id);
    const vuelve = ventaActivaDe(s.vehiculo_id)?.id === id;
    const vendidos = permutasDe(id).filter(p => ventaAnteriorDe(p.vehiculo_id)).map(p => etiquetaVehiculo(porId('vehiculos', p.vehiculo_id)));
    const r = await dialogo({
      titulo: '¿Borrar esta venta?', aceptar: 'Borrar venta', campos: preguntasAlCaer(s, { borrando: true }),
      html: `<p class="chico">${vuelve ? 'El vehículo y sus papeles vuelven al stock.' : 'Se borra solo la venta: el auto queda como está.'}
        ${vendidos.length ? `${esc(vendidos.join(' y '))} vuelve a figurar vendido, como estaba antes de la permuta.` : ''}</p>`,
    });
    if (!r) return;
    alCaer(s, r);
    for (const p of permutasDe(id)) quitarPermuta(p);
    borrar('ventas', s);
    location.hash = '#/ventas';
  };

  return {
    actualizar(tabla) {
      const s = porId('ventas', id);
      if (!s) { cont.innerHTML = '<p class="vacio">Esta venta fue borrada. <a href="#/ventas">Volver</a></p>'; return; }
      cab();
      if (tabla === 'ventas') { previa = { ...s }; refrescarCampos(fVenta, s); }
      if (tabla === 'miembros' || tabla === 'interesados') redibujarSiLibre(fVenta, dibujarForm);
      if (['documentos', 'archivos', 'vehiculos'].includes(tabla)) {
        redibujarSiLibre(autoCont, dibujarAuto);
        redibujarSiLibre(permCont, dibujarPermutas);
      }
      if (tabla === 'permutas') redibujarSiLibre(permCont, dibujarPermutas);
    },
  };
}

function quitarPermuta(p) {
  borrar('permutas', p);
  deshacerReingreso(p.vehiculo_id);
}

// El interesado compro: se cierra y, si habia una oportunidad con este auto, queda concretada
function marcarCompra(interesadoId, vehiculoId) {
  guardar('interesados', { id: interesadoId, estado: 'compro' });
  const clave = `${interesadoId}:v:${vehiculoId}`;
  guardar('oportunidades', { clave, comprador_id: interesadoId, vehiculo_id: vehiculoId, oferente_id: null, estado: 'concretada' });
}
