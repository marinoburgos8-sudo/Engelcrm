// Tarjeta de una oportunidad (comprador <-> auto) y sus acciones.
import { buscar, filas } from './datos.js';
import { etiquetaHTML } from './negocio.js';
import { icono } from './iconos.js';
import { esc, linkWhatsApp, debounce, fmtKm, fmtNum, fmtPlata, fmtFecha, diasHasta, aviso, $$ } from './util.js';
import { ultimoContacto, yaContactadoPor, contactosDe, MEDIOS } from './contactos.js';
import { OPORTUNIDAD_ESTADOS } from './constantes.js';
import { app } from './estado-app.js';
import {
  contraparte, autoDeOportunidad, responsableDelAuto, llevaResponsable, textoBusqueda, textoParaInteresado, textoCompradorOferta,
  textoParaQuienVende, nombreVehiculo, esDeProveedor, proveedorDe, textoParaProveedor, guardarOportunidad,
  textoSeguimiento, textoSeguimientoQuienVende,
} from './negocio.js';
import { insignia, campoHTML } from './componentes.js';
import { comoQuedo } from './seguimiento.js';

const nombreMiembro = id => {
  const m = buscar('miembros', x => x.user_id === id);
  return m ? m.nombre || m.email : '';
};

// "contacto": interesado al que se le anota el WhatsApp en su historial
function botonWA(tel, texto, etiqueta, contacto = null) {
  if (!tel) return '<small class="naranja">sin teléfono cargado</small>';
  const anotar = contacto ? ` data-contacto="${esc(contacto.id)}" data-sobre="${esc(contacto.sobre)}"` : '';
  return `<a class="btn btn-wa btn-chico" data-wa${anotar} target="_blank" rel="noopener" href="${esc(linkWhatsApp(tel, texto))}">${esc(etiqueta)}</a>`;
}

// A quien del equipo preguntarle por el auto
export function responsableHTML(op) {
  if (op.vehiculo && !llevaResponsable(op.vehiculo)) return '';
  const r = responsableDelAuto(op);
  const ficha = op.vehiculo ? `#/vehiculo/${op.vehiculo.id}` : `#/interesado/${op.oferente.id}`;
  if (!r) return `<div class="op-responsable sin">${icono('usuarios')}<span>Auto sin responsable <a href="${ficha}">Asignar</a></span></div>`;
  const yo = r.id === app.usuario?.userId;
  return `<div class="op-responsable">${icono('usuarios')}<span>Responsable del auto: <b>${esc(r.nombre)}</b>${yo ? ' (vos)' : ''}</span></div>`;
}

// Cuando hay que volver a contactar por esta combinacion (se ve sin entrar a ninguna ficha)
function chipProximo(fecha) {
  if (!fecha) return '';
  const d = diasHasta(fecha);
  const texto = d < 0 ? `Contactar: atrasado desde el ${fmtFecha(fecha)}` : d === 0 ? 'Contactar: hoy' : `Contactar el ${fmtFecha(fecha)}`;
  return insignia(texto, d < 0 ? 'impaga' : d === 0 ? 'pendiente' : 'contactado');
}

// Historial de las dos personas al pasar el cursor por la combinacion
function historialTitulo(op) {
  const linea = c => `${fmtFecha(c.fecha)} · ${MEDIOS[c.medio] || c.medio}${c.nota ? `: ${c.nota}` : ''}`;
  const partes = [];
  for (const p of [op.comprador, op.oferente].filter(Boolean)) {
    const cs = contactosDe(p.id).slice(0, 5);
    if (cs.length) partes.push(`${p.nombre || 'Sin nombre'}\n${cs.map(linea).join('\n')}`);
  }
  if (op.notas) partes.push(`Notas: ${op.notas}`);
  return partes.length ? partes.join('\n\n') : 'Sin contactos anotados todavía';
}

// Ultima charla con esa persona, para retomar desde ahi
function ultimaCharla(id) {
  const u = ultimoContacto(id);
  if (!u) return '';
  return `<small class="op-ultimo">Último contacto: ${esc(fmtFecha(u.fecha))} (${esc(MEDIOS[u.medio] || u.medio)})${u.nota ? ` · ${esc(u.nota)}` : ' · sin nota'}</small>`;
}

// "5 de 6 coinciden" + detalle de lo que coincide y lo que no
function resumenCoincidencia(ev) {
  if (!ev?.total) return '';
  const de = e => ev.detalles.filter(d => d.estado === e);
  const partes = [];
  if (de('si').length) partes.push(`<span>Coincide: ${de('si').map(d => esc(d.criterio.toLowerCase())).join(', ')}</span>`);
  if (de('no').length) partes.push(`<span class="naranja">No coincide: ${de('no').map(d => esc(`${d.criterio.toLowerCase()}${d.texto ? ` (${d.texto})` : ''}`)).join(', ')}</span>`);
  if (de('sin dato').length) partes.push(`<span>Sin dato: ${de('sin dato').map(d => esc(d.criterio.toLowerCase())).join(', ')}</span>`);
  return `${insignia(`${ev.si} de ${ev.total} coinciden`, ev.no ? 'pendiente' : 'ok')}<small class="op-coincide">${partes.join(' · ')}</small>`;
}

// Los WhatsApp listos de una combinacion: al comprador y a la otra parte (consignante, proveedor o quien vende).
// Si ya se le escribio por este auto, sale como seguimiento y no repite el primer mensaje.
export function mensajesDe(op) {
  const c = op.comprador;
  const auto = autoDeOportunidad(op);
  const sobre = nombreVehiculo(auto);
  const comprador = { telefono: c.telefono, etiqueta: 'WhatsApp al comprador', contacto: { id: c.id, sobre },
    texto: yaContactadoPor(c.id, sobre) ? textoSeguimiento(c, auto)
      : op.vehiculo ? textoParaInteresado(c, [op.vehiculo]) : textoCompradorOferta(c, op.oferente) };
  const otra = contraparte(op);
  if (!otra) return { comprador, otra: null };
  if (op.oferente) {
    const suTema = `Comprador para su ${sobre}`;
    return { comprador, otra: { telefono: otra.telefono, etiqueta: 'WhatsApp a quien vende', contacto: { id: op.oferente.id, sobre: suTema },
      texto: yaContactadoPor(op.oferente.id, suTema) ? textoSeguimientoQuienVende(op.oferente.nombre, auto) : textoParaQuienVende(op.oferente.nombre, auto) } };
  }
  return { comprador, otra: otra.tipo === 'Proveedor'
    ? { telefono: otra.telefono, etiqueta: 'WhatsApp al proveedor', texto: textoParaProveedor(proveedorDe(op.vehiculo), auto) }
    : { telefono: otra.telefono, etiqueta: 'WhatsApp al consignante', texto: textoParaQuienVende(otra.nombre, auto) } };
}
export const rolDelAuto = op => (!op.vehiculo ? 'Quiere vender (todavía no está en stock)' : esDeProveedor(op.vehiculo) ? 'De proveedor · reventa'
  : op.vehiculo.tenencia === 'consigna' ? 'En stock · consigna' : 'En stock · propio');
export const datosDelAuto = auto => [fmtKm(auto.km), auto.color, auto.precio != null && !auto.precio_consultar ? fmtPlata(auto.precio, auto.moneda) : '']
  .filter(Boolean).join(' · ');

// Puede haber miles: dibujarlas todas juntas traba el celular, asi que van de a tandas (ya vienen ordenadas, las mejores arriba)
export const TANDA = 50;
export const listaDeTarjetas = (ops, cuantas) => ops.slice(0, cuantas).map(op => tarjetaOportunidad(op)).join('') + (ops.length > cuantas
  ? `<div class="acciones"><span class="chico">Se ven ${fmtNum(cuantas)} de ${fmtNum(ops.length)}.</span>
      <button type="button" class="btn btn-chico" data-mas-ops>Ver ${fmtNum(Math.min(TANDA, ops.length - cuantas))} más</button></div>` : '');

export function tarjetaOportunidad(op) {
  const c = op.comprador;
  const auto = autoDeOportunidad(op);
  const otra = contraparte(op);
  const wa = mensajesDe(op);
  const boton = m => botonWA(m.telefono, m.texto, m.etiqueta, m.contacto);
  const vendedor = c.vendedor_id && nombreMiembro(c.vendedor_id);
  const datosAuto = datosDelAuto(auto);

  const ladoComprador = `<div class="op-lado">
      <div class="op-rol">Quiere comprar</div>
      <a href="#/interesado/${c.id}"><strong>${esc(c.nombre || 'Sin nombre')}</strong></a>
      <small>Busca: ${esc(textoBusqueda(c))}</small>
      ${boton(wa.comprador)}
      ${ultimaCharla(c.id)}
    </div>`;

  let ladoAuto;
  if (op.vehiculo) {
    ladoAuto = `<div class="op-lado">
      <div class="op-rol">${rolDelAuto(op)}</div>
      <a href="#/vehiculo/${op.vehiculo.id}"><strong>${etiquetaHTML(op.vehiculo)}</strong></a>
      ${datosAuto ? `<small>${esc(datosAuto)}</small>` : ''}
      ${responsableHTML(op)}
      ${!otra ? '<small>Auto propio: solo hay que contactar al comprador.</small>'
        : otra.tipo === 'Proveedor' ? `<small>Lo tiene <a href="#/proveedor/${esc(otra.proveedorId || '')}">${esc(otra.nombre)}</a>: confirmá que siga disponible.</small>
          ${boton(wa.otra)}`
        : `<small>Consignante: ${esc(otra.nombre)}</small>${boton(wa.otra)}`}
    </div>`;
  } else {
    ladoAuto = `<div class="op-lado">
      <div class="op-rol">${rolDelAuto(op)}</div>
      <a href="#/interesado/${op.oferente.id}"><strong>${esc(op.oferente.nombre || 'Sin nombre')}</strong></a>
      <small>Ofrece: ${esc(nombreVehiculo(auto))}${datosAuto ? ` · ${esc(datosAuto)}` : ''}</small>
      ${responsableHTML(op)}
      ${boton(wa.otra)}
      ${ultimaCharla(op.oferente.id)}
    </div>`;
  }

  return `<article class="tarjeta oportunidad op-${op.estado}" data-clave="${esc(op.clave)}" data-comprador="${esc(c.id)}">
    <div class="op-cab">
      <div class="op-cab-izq">
        ${insignia(op.estado === 'nueva' ? 'Nueva' : OPORTUNIDAD_ESTADOS[op.estado], `op-e-${op.estado}`)}
        ${resumenCoincidencia(op.ev)}
      </div>
      <div class="op-cab-der">${chipProximo(op.fila?.proximo_contacto)}
        ${vendedor ? `<small>Vendedor del cliente: ${esc(vendedor)}</small>` : '<small>Cliente sin vendedor asignado</small>'}</div>
    </div>
    <div class="op-cuerpo" title="${esc(historialTitulo(op))}">
      ${ladoComprador}
      <div class="op-flecha">${icono('intercambio')}</div>
      ${ladoAuto}
    </div>
    <div class="op-pie">
      <div class="campo"><label>Estado</label><select data-op="estado">${Object.entries(OPORTUNIDAD_ESTADOS).map(([k, t]) =>
        `<option value="${k}" ${k === op.estado ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      ${campoHTML({ proximo_contacto: op.fila?.proximo_contacto || null }, { c: 'proximo_contacto', e: 'Volver a contactar por esta combinación', tipo: 'date' })}
      <div class="campo crece"><label>Notas</label><input data-op="notas" value="${esc(op.notas)}" placeholder="Ej: el comprador lo viene a ver el sábado"></div>
    </div>
  </article>`;
}

// Escucha los cambios de estado/notas de todas las tarjetas dentro de "cont"
// persona: con quien se habla en esa pantalla (si no se dice, el comprador)
export function enlazarOportunidades(cont, { persona = null } = {}) {
  cont.addEventListener('change', e => {
    // Fecha de volver a contactar: es de esta combinacion (cada auto con su fecha)
    const prox = e.target.closest('[data-c=proximo_contacto]');
    if (prox && prox.closest('.oportunidad')) {
      guardarOportunidad(prox.closest('[data-clave]').dataset.clave, { proximo_contacto: prox.value || null });
      aviso(prox.value ? 'Fecha para volver a contactar guardada' : 'Fecha borrada');
      return;
    }
    const sel = e.target.closest('[data-op=estado]');
    if (!sel) return;
    const card = sel.closest('[data-clave]');
    // Descartada: se va enseguida y no se vuelve a ver; por si fue sin querer, se puede deshacer en el momento
    if (sel.value === 'descartada') {
      const { clave } = card.dataset;
      const antes = filas('oportunidades').find(o => o.clave === clave)?.estado || 'nueva';
      card.remove();
      guardarOportunidad(clave, { estado: 'descartada' });
      aviso('Coincidencia eliminada', 'info', 8000, { texto: 'Deshacer', hacer: () => guardarOportunidad(clave, { estado: antes }) });
      return;
    }
    for (const k of Object.keys(OPORTUNIDAD_ESTADOS)) card.classList.remove(`op-${k}`);
    card.classList.add(`op-${sel.value}`);
    guardarOportunidad(card.dataset.clave, { estado: sel.value });
    // Se contacto y se sigue: contar en que termino y cuando volver a hablarle
    if (['contactado', 'negociando'].includes(sel.value)) comoQuedo(persona || card.dataset.comprador, { claves: [card.dataset.clave] });
  });
  const demoras = new Map();
  cont.addEventListener('input', e => {
    const el = e.target.closest('[data-op=notas]');
    if (!el) return;
    const clave = el.closest('[data-clave]').dataset.clave;
    if (!demoras.has(clave)) demoras.set(clave, debounce(v => guardarOportunidad(clave, { notas: v }), 700));
    demoras.get(clave)(el.value);
  });
  // Cuando se escribio a todos los de una oportunidad nueva, pasa sola a "Contactado"
  // (se recuerda fuera de la pantalla: la lista se puede redibujar entre un WhatsApp y el otro)
  const usados = new Map();
  cont.addEventListener('click', e => {
    const wa = e.target.closest('[data-wa]');
    if (!wa) return;
    const card = wa.closest('[data-clave]');
    if (!usados.has(card.dataset.clave)) usados.set(card.dataset.clave, new Set());
    const hechos = usados.get(card.dataset.clave);
    hechos.add(wa.textContent.trim());
    const sel = card.querySelector('[data-op=estado]');
    if (sel.value === 'nueva' && $$('[data-wa]', card).every(b => hechos.has(b.textContent.trim()))) {
      sel.value = 'contactado';
      guardarOportunidad(card.dataset.clave, { estado: 'contactado' });
      aviso('Marcada como "Contactado"');
    }
  });
}
