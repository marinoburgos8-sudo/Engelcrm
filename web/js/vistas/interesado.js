import { porId, borrar, guardar, config, filas } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, linkWhatsApp, confirmar, sumarDias, hoy, copiar, aviso, uuid, dialogo, fechaLarga, fmtFecha, debounce } from '../util.js';
import {
  INTERESADO_ESTADOS, INTERESADO_TIPOS, ORIGENES, opcionesTipo, COMBUSTIBLES, TRANSMISIONES, estadoInteresado,
} from '../constantes.js';
import { etiquetaHTML,
  autosPara, autosDeProveedoresPara, oferentesPara, compradoresPara, tieneBusqueda, linkCatalogo, interesadoActivo, esOferente,
  armarOportunidad,
} from '../negocio.js';
import { camposHTML, enlazar, refrescarCampos, redibujarSiLibre, autocompletarMarcaModelo } from '../componentes.js';
import { tarjetaOportunidad, enlazarOportunidades } from '../oportunidad-ui.js';
import { app } from '../estado-app.js';
import { contactosDe, registrarContacto, descartarInteresado, reactivarInteresado, filtroVisibles, MEDIOS } from '../contactos.js';

const opc = arr => ({ '': 'Cualquiera', ...Object.fromEntries(arr.map(x => [x, x])) });
const opcVacia = arr => ({ '': '—', ...Object.fromEntries(arr.map(x => [x, x])) });
const responsables = () => ({
  '': '— Sin asignar (lo ven todos) —',
  ...Object.fromEntries(filas('miembros').filter(m => m.activo).map(m => [m.user_id, m.nombre || m.email])),
});

export default function interesado(cont, [id]) {
  const i0 = porId('interesados', id);
  if (!i0) {
    cont.innerHTML = '<p class="vacio">Este interesado no existe o fue borrado. <a href="#/interesados">Volver</a></p>';
    return null;
  }
  const vende = esOferente(i0);
  cont.innerHTML = `
    <a class="volver" href="#/interesados">${icono('atras')} Interesados</a>
    <div class="cabecera"><div><h1 id="titulo"></h1><div class="subtitulo" id="sub"></div></div><div class="acciones" id="acc"></div></div>
    <div id="descarte"></div>
    <nav class="ir-a" aria-label="Ir a una parte de la ficha"><span>Ir a:</span>
      <button class="btn btn-chico" data-ir="historial">Historial</button>
      <button class="btn btn-chico" data-ir="contacto">Datos del cliente</button>
      <button class="btn btn-chico" data-ir="pedido">${vende ? 'Auto que ofrece' : 'Qué busca'}</button></nav>
    <section class="tarjeta" id="coinciden"></section>
    <section class="tarjeta" id="historial">
      <div class="cabecera-seccion"><h2>Historial de contactos</h2>
        <div class="acciones"><button class="btn btn-primario btn-chico" id="nuevo-contacto">+ Registrar contacto</button></div></div>
      <p class="chico">Cada vez que hablás con esta persona, anotá en qué terminó la charla. Los WhatsApp que mandes desde el CRM se anotan solos.</p>
      <div id="contactos"></div>
    </section>
    <section class="tarjeta" id="contacto"><h2>Datos del cliente</h2><div id="f-contacto"></div>
    <p class="chico" data-recordatorio id="recordatorio-texto"></p>
    <div class="acciones" data-recordatorio>
      <span class="chico">Recordarme:</span>
      <button class="btn btn-chico" data-dias="2">En 2 días</button>
      <button class="btn btn-chico" data-dias="7">En 1 semana</button>
      <button class="btn btn-chico" data-dias="30">En 1 mes</button>
      <button class="btn btn-chico" data-dias="" id="quitar-fecha">Quitar fecha</button>
    </div></section>
    ${vende ? `
      <section class="tarjeta" id="pedido"><h2>Auto que ofrece</h2>
        <p class="nota bueno" id="hay-coincidencias" hidden></p>
        <p class="chico">Cargá lo que sepas: con marca y modelo ya se puede cruzar con los compradores.</p>
        <div id="f-auto">${camposHTML(i0, [
          { c: 'v_tipo', e: 'Tipo', tipo: 'select', opciones: opcionesTipo() },
          { c: 'v_marca', e: 'Marca', placeholder: 'Ej: Toyota' },
          { c: 'v_modelo', e: 'Modelo', placeholder: 'Ej: Corolla' },
          { c: 'v_version', e: 'Versión (opcional)', placeholder: 'Ej: XEI 2.0' },
          { c: 'v_anio', e: 'Año', tipo: 'anio' },
          { c: 'v_km', e: 'Kilómetros', tipo: 'num' },
          { c: 'v_color', e: 'Color' },
          { c: 'v_combustible', e: 'Combustible', tipo: 'select', opciones: opcVacia(COMBUSTIBLES) },
          { c: 'v_transmision', e: 'Transmisión', tipo: 'select', opciones: opcVacia(TRANSMISIONES) },
          { c: 'v_moneda', e: 'Moneda', tipo: 'select', opciones: { ARS: 'Pesos', USD: 'Dólares' } },
          { c: 'v_precio', e: 'Precio que pide', tipo: 'plata' },
        ])}</div>
        <div id="ingreso" class="acciones"></div>
      </section>`
    : `
      <section class="tarjeta" id="pedido"><h2>¿Qué busca?</h2>
        <p class="nota bueno" id="hay-coincidencias" hidden></p>
        <p class="chico">Todo es opcional: completá solo lo que le importa. Se cruza solo con el stock y con la gente que quiere vender.</p>
        <div id="f-busca">${camposHTML(i0, [
          { c: 'b_tipo', e: 'Tipo', tipo: 'select', opciones: opcionesTipo(true) },
          { c: 'b_marca', e: 'Marca', placeholder: 'Ej: Toyota' },
          { c: 'b_modelo', e: 'Modelo', placeholder: 'Ej: Hilux (la versión no hace falta)' },
          { c: 'b_anio_desde', e: 'Año desde', tipo: 'anio' },
          { c: 'b_anio_hasta', e: 'Año hasta', tipo: 'anio' },
          { c: 'b_km_max', e: 'Kilómetros hasta', tipo: 'num' },
          { c: 'b_moneda', e: 'Moneda del precio', tipo: 'select', opciones: { ARS: 'Pesos', USD: 'Dólares' } },
          { c: 'b_precio_max', e: 'Precio hasta', tipo: 'plata' },
          { c: 'b_color', e: 'Color' },
          { c: 'b_combustible', e: 'Combustible', tipo: 'select', opciones: opc(COMBUSTIBLES) },
          { c: 'b_transmision', e: 'Transmisión', tipo: 'select', opciones: opc(TRANSMISIONES) },
          { c: 'b_otros', e: 'Otros detalles (no se usan para buscar)', ancho: 'full', placeholder: 'Ej: que tenga techo, que entregue su usado…' },
        ])}</div>
      </section>`}
    <section class="tarjeta peligro">
      <button class="btn" id="descartar">Descartar cliente</button>
      <button class="btn btn-peligro" id="borrar">Borrar interesado</button>
    </section>`;

  const fContacto = cont.querySelector('#f-contacto');
  const fDatos = cont.querySelector(vende ? '#f-auto' : '#f-busca');
  const coincidenCont = cont.querySelector('#coinciden');

  const dibujarContacto = () => {
    fContacto.innerHTML = camposHTML(porId('interesados', id), [
      { c: 'tipo', e: '¿Qué quiere hacer?', tipo: 'select', opciones: INTERESADO_TIPOS },
      { c: 'nombre', e: 'Nombre' },
      { c: 'telefono', e: 'Teléfono / WhatsApp', tipo: 'tel' },
      { c: 'email', e: 'Email', tipo: 'email' },
      { c: 'origen', e: '¿De dónde vino?', tipo: 'select', opciones: ORIGENES },
      { c: 'estado', e: 'Estado', tipo: 'select', opciones: { ...INTERESADO_ESTADOS, compro: vende ? 'Vendió / consignó' : 'Compró' } },
      { c: 'vendedor_id', e: 'Vendedor responsable (recibe los avisos)', tipo: 'select', opciones: responsables() },
      { c: 'proximo_contacto', e: 'Recordatorio general: volver a contactar el', tipo: 'date' },
      { c: 'notas', e: 'Notas generales (lo de cada charla va en el historial)', tipo: 'textarea', ancho: 'full', filas: 3 },
    ]);
    enlazar(fContacto, 'interesados', { id }, c => {
      // Cambiar entre "compra" y "vende" cambia los campos de la pantalla
      if (c === 'tipo') setTimeout(() => window.dispatchEvent(new HashChangeEvent('hashchange')), 0);
      cab();
      coinciden();
    });
    recordatorio();
  };

  // El recordatorio general se ofrece cuando no hay coincidencias en curso (si hay, la fecha va en cada una).
  // Si ya tiene una fecha se sigue viendo: esta en el Panel y hay que poder cambiarla o quitarla.
  let enCurso = 0;
  const recordatorio = () => {
    const fecha = porId('interesados', id).proximo_contacto;
    const escribiendo = document.activeElement?.closest('#f-contacto .fecha-campo'); // no esconder el campo mientras se usa
    const ver = !enCurso || Boolean(fecha) || Boolean(escribiendo);
    for (const el of [fContacto.querySelector('[data-c=proximo_contacto]').closest('.campo'), ...cont.querySelectorAll('[data-recordatorio]')]) el.hidden = !ver;
    cont.querySelector('#quitar-fecha').hidden = !fecha;
    cont.querySelector('#recordatorio-texto').innerHTML = enCurso
      ? `<b>Recordatorio general:</b> este cliente ya tiene ${vende ? 'compradores que coinciden' : 'autos que coinciden'}. Conviene poner la fecha en la coincidencia, arriba, y quitar esta.`
      : `<b>Recordatorio general:</b> no hay coincidencias pendientes. Poné una fecha y el Panel te avisa cuándo volver a hablarle.`;
  };

  const cab = () => {
    const i = porId('interesados', id);
    cont.querySelector('#titulo').textContent = i.nombre || 'Interesado';
    cont.querySelector('#sub').textContent = `${INTERESADO_TIPOS[i.tipo || 'compra']} · ${estadoInteresado(i)}`;
    cont.querySelector('#acc').innerHTML = i.telefono
      ? `<a class="btn btn-wa" data-contacto="${esc(i.id)}" href="${esc(linkWhatsApp(i.telefono))}" target="_blank" rel="noopener">WhatsApp</a>` : '';
    dibujarDescarte();
  };

  // Aviso si el cliente esta descartado (o si volvio por una coincidencia nueva)
  const dibujarDescarte = () => {
    const i = porId('interesados', id);
    const el = cont.querySelector('#descarte');
    cont.querySelector('#descartar').hidden = Boolean(i.descartado);
    if (!i.descartado) { el.innerHTML = ''; return; }
    const volvio = filtroVisibles().volvio(i);
    el.innerHTML = `<p class="nota ${volvio ? '' : 'alerta'}">${volvio
      ? `Lo habías descartado el ${esc(fmtFecha(i.descartado.slice(0, 10)))}, pero <b>apareció una coincidencia nueva</b> con lo que ${vende ? 'ofrece' : 'busca'}.`
      : `Descartado el ${esc(fmtFecha(i.descartado.slice(0, 10)))}: no aparece en Interesados hasta que haya una coincidencia nueva.`}
      <button class="btn btn-chico" id="reactivar">Volver a activarlo</button></p>`;
    el.querySelector('#reactivar').onclick = () => { reactivarInteresado(id); aviso('Vuelve a estar en la lista de interesados'); };
  };

  // Historial: del mas nuevo al mas viejo, con la nota editable de cada charla
  const contactosEl = cont.querySelector('#contactos');
  const dibujarContactos = () => {
    const cs = contactosDe(id);
    contactosEl.innerHTML = cs.length ? `<ul class="historial-contactos">${cs.map(c => `
      <li class="${c.medio === 'descarte' ? 'contacto-descarte' : ''}" data-id="${esc(c.id)}">
        <div class="contacto-cab"><strong>${esc(fechaLarga(c.fecha, false))}</strong>
          <span class="insignia ${c.medio === 'descarte' ? 'cancelado' : 'contactado'}">${esc(MEDIOS[c.medio] || c.medio)}</span>
          ${c.sobre ? `<small>${esc(c.sobre)}</small>` : ''}
          ${c.creado_por ? `<small>· ${esc(quien(c.creado_por))}</small>` : ''}</div>
        <textarea data-nota rows="2" aria-label="En qué terminó" placeholder="${c.medio === 'descarte' ? 'Motivo del descarte' : '¿En qué terminó? Ej: lo viene a ver el sábado, le pareció caro…'}">${esc(c.nota)}</textarea>
      </li>`).join('')}</ul>` : '<p class="vacio">Todavía no hay contactos anotados.</p>';
  };
  const quien = uid => { const m = filas('miembros').find(x => x.user_id === uid); return m ? m.nombre || m.email : ''; };
  const demoras = new Map();
  contactosEl.addEventListener('input', e => {
    const t = e.target.closest('[data-nota]');
    if (!t) return;
    const cid = t.closest('[data-id]').dataset.id;
    if (!demoras.has(cid)) demoras.set(cid, debounce(v => guardar('contactos', { id: cid, nota: v }), 700));
    demoras.get(cid)(t.value);
  });
  cont.querySelector('#nuevo-contacto').onclick = async () => {
    const r = await dialogo({
      titulo: 'Registrar contacto',
      aceptar: 'Guardar',
      campos: [
        { nombre: 'fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoy(), requerido: true },
        { nombre: 'medio', etiqueta: '¿Por dónde?', tipo: 'select', opciones: Object.fromEntries(Object.entries(MEDIOS).filter(([k]) => k !== 'descarte')), valor: 'llamada' },
        { nombre: 'nota', etiqueta: '¿En qué terminó la charla?', tipo: 'textarea' },
        { nombre: 'proximo', etiqueta: '¿Cuándo volver a contactarlo?', tipo: 'select', valor: '',
          opciones: { '': 'Sin fecha', 2: 'En 2 días', 7: 'En 1 semana', 30: 'En 1 mes' } },
      ],
    });
    if (!r) return;
    registrarContacto({ interesadoId: id, medio: r.medio, nota: r.nota, fecha: r.fecha || hoy() });
    if (r.proximo) {
      const fecha = sumarDias(hoy(), Number(r.proximo));
      guardar('interesados', { id, proximo_contacto: fecha });
      refrescarCampos(fContacto, porId('interesados', id));
      coinciden();
    }
    aviso('Contacto anotado');
  };

  let verDescartadas = false;
  let descartadas = 0;
  const coinciden = () => {
    const i = porId('interesados', id);
    let html;
    enCurso = 0;
    const contar = ops => { enCurso = ops.filter(op => ['nueva', 'contactado', 'negociando'].includes(op.estado)).length; };
    if (vende) {
      const compradores = i.vehiculo_id ? [] : compradoresPara(i);
      html = '<h2>Compradores que buscan algo así</h2>';
      if (i.vehiculo_id) html += '<p class="chico">Este auto ya ingresó al stock: las coincidencias se ven en la ficha del vehículo.</p>';
      else if (!interesadoActivo(i)) html += '<p class="chico">Este interesado no está activo.</p>';
      else if (!compradores.length) html += '<p class="chico">Por ahora ningún comprador activo busca algo así. Cuando se cargue uno, se le avisa al vendedor.</p>';
      else {
        const todas = compradores.map(c => armarOportunidad(c, { oferente: i }));
        contar(todas);
        descartadas = todas.filter(op => op.estado === 'descartada').length;
        html += todas.filter(op => verDescartadas || op.estado !== 'descartada').map(op => tarjetaOportunidad(op)).join('');
        if (descartadas) html += `<p class="chico"><button class="btn btn-chico" id="ver-descartadas">${verDescartadas ? 'Ocultar' : 'Ver'} ${descartadas === 1 ? 'la combinación descartada' : `las ${descartadas} combinaciones descartadas`}</button></p>`;
      }
    } else {
      const todas = [
        ...autosPara(i).map(v => armarOportunidad(i, { vehiculo: v })),
        ...oferentesPara(i).map(o => armarOportunidad(i, { oferente: o })),
      ];
      if (tieneBusqueda(i) && interesadoActivo(i)) contar(todas);
      // Las combinaciones descartadas no se muestran (se pueden ver con un toque)
      const ops = verDescartadas ? todas : todas.filter(op => op.estado !== 'descartada');
      descartadas = todas.length - todas.filter(op => op.estado !== 'descartada').length;
      html = '<h2>Autos que coinciden</h2>';
      if (!tieneBusqueda(i)) html += '<p class="chico">Cargá qué busca para ver coincidencias.</p>';
      else if (!interesadoActivo(i)) html += '<p class="chico">Este interesado no está activo, no se buscan coincidencias.</p>';
      else if (!ops.length) html += '<p class="chico">Por ahora no hay nada que coincida, ni en stock ni de gente que quiera vender. Cuando aparezca, se le avisa al vendedor.</p>';
      else html += ops.map(op => tarjetaOportunidad(op)).join('');
      if (descartadas) html += `<p class="chico"><button class="btn btn-chico" id="ver-descartadas">${verDescartadas ? 'Ocultar' : 'Ver'} ${descartadas === 1 ? 'la combinación descartada' : `las ${descartadas} combinaciones descartadas`}</button></p>`;
      const deProv = tieneBusqueda(i) && interesadoActivo(i) ? autosDeProveedoresPara(i).length : 0;
      if (deProv) html += `<p class="nota">Además, ${deProv === 1 ? 'hay 1 auto' : `hay ${deProv} autos`} de proveedores que coincide${deProv === 1 ? '' : 'n'}.
        <a href="#/proveedores/oportunidades">Ver en Proveedores</a></p>`;
      html += `<div class="acciones">
        <button class="btn" id="copiar-cat">Copiar link del catálogo</button>
        ${i.telefono ? `<a class="btn btn-wa" data-contacto="${esc(i.id)}" data-sobre="Catálogo" target="_blank" rel="noopener" href="${esc(linkWhatsApp(i.telefono,
          `Hola ${(i.nombre || '').split(' ')[0]}! Te paso los autos que tenemos en ${config('nombre') || 'la concesionaria'}: ${linkCatalogo()}`))}">Enviar catálogo por WhatsApp</a>` : ''}
      </div>`;
    }
    // Las coincidencias estan arriba de todo: si se esta mirando o escribiendo mas abajo, la pantalla no se mueve
    const conFoco = [fContacto, fDatos].find(x => x.contains(document.activeElement)) && document.activeElement;
    const ancla = conFoco || [...cont.querySelectorAll(':scope > .tarjeta')].find(x => x.getBoundingClientRect().bottom > 80);
    const antes = ancla?.getBoundingClientRect().top;
    coincidenCont.innerHTML = html;
    recordatorio();
    const corrio = ancla && ancla !== coincidenCont ? ancla.getBoundingClientRect().top - antes : 0;
    if (corrio) window.scrollBy({ top: corrio, behavior: 'instant' });
    const n = coincidenCont.querySelectorAll('.oportunidad').length;
    const hay = cont.querySelector('#hay-coincidencias');
    hay.hidden = !n;
    hay.innerHTML = `${n === 1 ? 'Hay 1 coincidencia' : `Hay ${n} coincidencias`} <button type="button" class="btn btn-chico" data-ir="coinciden">Ver arriba</button>`;
    coincidenCont.querySelector('#ver-descartadas')?.addEventListener('click', () => { verDescartadas = !verDescartadas; coinciden(); });
    coincidenCont.querySelector('#copiar-cat')?.addEventListener('click', async () => { if (await copiar(linkCatalogo())) aviso('Link copiado'); });
    if (vende) ingreso();
  };

  const ingreso = () => {
    const i = porId('interesados', id);
    const el = cont.querySelector('#ingreso');
    const v = i.vehiculo_id && porId('vehiculos', i.vehiculo_id);
    el.innerHTML = v
      ? `<p class="nota bueno">Ya ingresó al stock: <a href="#/vehiculo/${v.id}">${etiquetaHTML(v)}</a></p>`
      : '<button class="btn btn-primario" id="ingresar">Ingresar al stock (consigna o compra)</button>';
    el.querySelector('#ingresar')?.addEventListener('click', () => ingresarAlStock(id));
  };

  dibujarContacto();
  cab();
  coinciden();
  dibujarContactos();
  enlazar(fDatos, 'interesados', { id }, () => coinciden());
  if (vende) autocompletarMarcaModelo(fDatos, { marca: '[data-c=v_marca]', modelo: '[data-c=v_modelo]', version: '[data-c=v_version]', tipo: '[data-c=v_tipo]', tabla: 'interesados', clave: { id } });
  else autocompletarMarcaModelo(fDatos, { marca: '[data-c=b_marca]', modelo: '[data-c=b_modelo]', tipo: '[data-c=b_tipo]', tabla: 'interesados', clave: { id } });
  enlazarOportunidades(coincidenCont);
  // Ir a una parte de la ficha (en los hijos de la pantalla: "cont" se reutiliza entre pantallas)
  for (const el of cont.children) {
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-ir]');
      if (b) cont.querySelector(`#${b.dataset.ir}`).scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }
  fContacto.parentElement.addEventListener('click', e => {
    const b = e.target.closest('[data-dias]');
    if (!b) return;
    const fecha = b.dataset.dias ? sumarDias(hoy(), Number(b.dataset.dias)) : null;
    guardar('interesados', { id, proximo_contacto: fecha });
    refrescarCampos(fContacto, porId('interesados', id));
    coinciden();
    aviso(fecha ? `Volver a contactar: ${fechaLarga(fecha)}` : 'Recordatorio quitado', 'ok', 5000);
  });
  cont.querySelector('#descartar').onclick = async () => {
    const i = porId('interesados', id);
    const r = await dialogo({
      titulo: `¿Descartar a ${i.nombre || 'este cliente'}?`,
      aceptar: 'Descartar',
      html: `<p class="chico">Se descartan también las combinaciones de autos que tiene ahora. Deja de aparecer en Interesados y
        <b>vuelve solo si aparece una coincidencia nueva</b> con lo que ${vende ? 'ofrece' : 'busca'}.</p>`,
      campos: [{ nombre: 'motivo', etiqueta: 'Motivo (opcional)', tipo: 'textarea' }],
    });
    if (!r) return;
    descartarInteresado(id, r.motivo);
    aviso('Cliente descartado');
  };
  cont.querySelector('#borrar').onclick = async () => {
    const i = porId('interesados', id);
    if (!(await confirmar(`¿Borrar a ${i.nombre || 'este interesado'}?`, 'Borrar'))) return;
    borrar('interesados', i);
    location.hash = '#/interesados';
  };

  return {
    actualizar(tabla) {
      const i = porId('interesados', id);
      if (!i) { cont.innerHTML = '<p class="vacio">Este interesado fue borrado. <a href="#/interesados">Volver</a></p>'; return; }
      if (esOferente(i) !== vende) return;
      if (tabla === 'interesados') { refrescarCampos(fContacto, i); refrescarCampos(fDatos, i); cab(); }
      if (tabla === 'contactos' || tabla === 'miembros') redibujarSiLibre(contactosEl, dibujarContactos);
      dibujarDescarte();
      if (tabla === 'miembros') redibujarSiLibre(fContacto, dibujarContacto);
      redibujarSiLibre(coincidenCont, coinciden);
    },
  };
}

// Pasa el auto ofrecido al stock (copiando los datos) y mantiene lo hecho en las oportunidades
async function ingresarAlStock(id) {
  const o = porId('interesados', id);
  const r = await dialogo({
    titulo: 'Ingresar el auto al stock',
    aceptar: 'Ingresar',
    campos: [
      { nombre: 'tenencia', etiqueta: '¿Cómo entra?', tipo: 'select', opciones: { consigna: 'En consigna', propio: 'Lo compramos (propio)' }, valor: 'consigna' },
      { nombre: 'dominio', etiqueta: 'Dominio (patente)', placeholder: 'AB123CD' },
    ],
  });
  if (!r) return;
  const vid = uuid();
  guardar('vehiculos', {
    id: vid, dominio: r.dominio.toUpperCase().replace(/[^A-Z0-9]/g, ''), tipo: o.v_tipo || 'auto', marca: o.v_marca, modelo: o.v_modelo,
    version: o.v_version, anio: o.v_anio, km: o.v_km, color: o.v_color, combustible: o.v_combustible, transmision: o.v_transmision,
    tenencia: r.tenencia, titular: o.nombre, consignante_contacto: r.tenencia === 'consigna' ? o.telefono : '',
    precio: o.v_precio, moneda: o.v_moneda || 'ARS', notas: o.notas ? `Ingresó desde interesado: ${o.notas}` : '',
    responsable_id: o.vendedor_id || app.usuario.userId, creado: new Date().toISOString(),
  });
  for (const op of filas('oportunidades').filter(x => x.oferente_id === id)) {
    guardar('oportunidades', {
      clave: `${op.comprador_id}:v:${vid}`, comprador_id: op.comprador_id, vehiculo_id: vid, oferente_id: null,
      estado: op.estado, notas: op.notas,
    });
  }
  guardar('interesados', { id, vehiculo_id: vid, estado: 'compro' });
  aviso('El auto quedó en stock. Completá papeles, fotos y precio.');
  location.hash = `#/vehiculo/${vid}`;
}
