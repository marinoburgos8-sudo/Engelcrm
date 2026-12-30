// Las dos ventanas del seguimiento de un cliente:
// - verCliente: sus datos, la ultima charla y con que autos coincide (el que lo tiene a cargo puede
//   escribirle; los demas lo ven solo para mirar).
// - comoQuedo: despues de hablarle, en que termino la charla, con que autos se sigue y cuando volver a hablarle.
import { filas, guardar, borrar, porId } from './datos.js';
import {
  oportunidades, guardarOportunidad, autoDeOportunidad, etiquetaHTML, textoBusqueda, textoParaInteresado, textoSigueBuscando,
  esOferente, nombreVehiculo,
} from './negocio.js';
import { coincidenciasDe, queBusca, situacion, sobreDe, yaHablaron, cuandoContactar } from './agenda.js';
import { registrarContacto, descartarInteresado, ultimoContacto, contactosDe, opsDe, unirTemas, temasDe, yaContactadoPor, MEDIOS, NO_CONTESTO } from './contactos.js';
import { mensajesDe, responsableHTML, rolDelAuto, datosDelAuto } from './oportunidad-ui.js';
import { campoHTML, camposHTML, leerValor } from './componentes.js';
import { marcaCanonica, marcasSugeridas } from './marcas.js';
import { INTERESADO_ACTIVOS, ORIGENES } from './constantes.js';
import { esc, aviso, hoy, sumarDias, fechaLarga, fmtFecha, diaLocal, linkWhatsApp, $$ } from './util.js';
import { app } from './estado-app.js';

const temaBusqueda = i => (esOferente(i) ? 'Si sigue vendiendo' : 'Si sigue buscando');
const mayuscula = t => t.charAt(0).toUpperCase() + t.slice(1);
const nombreDe = i => i.nombre || 'este cliente';

// Ventana del centro. Se cierra con la X, con Escape o al ir a otra pantalla.
function ventana(titulo, bajada, cuerpo, clase = '') {
  const d = document.createElement('dialog');
  d.className = `dialogo flot ${clase}`;
  d.setAttribute('aria-label', titulo);
  d.innerHTML = `<div class="flot-cab"><div><h2>${esc(titulo)}</h2><p class="flot-bajada">${esc(bajada)}</p></div>
    <button type="button" class="flot-x" data-cerrar aria-label="Cerrar">×</button></div><div class="flot-cuerpo">${cuerpo}</div>`;
  const cerrar = () => d.close();
  d.addEventListener('click', e => { if (e.target.closest('[data-cerrar], a[href^="#"]')) cerrar(); });
  window.addEventListener('hashchange', cerrar);
  d.addEventListener('close', () => { window.removeEventListener('hashchange', cerrar); d.remove(); });
  document.body.appendChild(d);
  d.showModal();
  return d;
}

function ultimaCharlaHTML(i) {
  const u = ultimoContacto(i.id);
  return `<p class="flot-ultima"><b>Última charla:</b> ${u
    ? `${esc(fmtFecha(u.fecha).slice(0, 5))} por ${esc(MEDIOS[u.medio] || u.medio)}. ${u.nota ? `“${esc(u.nota)}”` : 'Falta anotar en qué terminó.'}`
    : 'todavía no le habló nadie.'}</p>`;
}

const enlaceWA = (tel, texto, etiqueta, { contacto = null, clave = '', clase = 'btn-wa' } = {}) => `<a class="btn btn-chico ${clase}" target="_blank" rel="noopener"
  ${contacto ? `data-contacto="${esc(contacto.id)}" data-sobre="${esc(contacto.sobre)}"${clave ? ` data-op-clave="${esc(clave)}"` : ''}` : ''}
  href="${esc(linkWhatsApp(tel, texto))}">${esc(etiqueta)}</a>`;

// Que auto es (para quien compra) o que comprador es (para quien vende)
function coincidenciaHTML(op, i) {
  if (op.oferente?.id === i.id) {
    return `<span class="op-rol">Quiere comprar</span><div class="flot-auto"><strong>${esc(op.comprador.nombre || 'Sin nombre')}</strong></div>
      <p>Busca: ${esc(textoBusqueda(op.comprador))}</p>`;
  }
  const auto = autoDeOportunidad(op);
  const datos = datosDelAuto(auto);
  return `<span class="op-rol">${esc(rolDelAuto(op))}</span><div class="flot-auto"><strong>${op.vehiculo ? etiquetaHTML(op.vehiculo) : esc(nombreVehiculo(auto))}</strong></div>
    ${datos ? `<p>${esc(datos)}</p>` : ''}`;
}

// Un solo WhatsApp por todas sus coincidencias (se nombran hasta 3 autos; si ya se le escribio por esos, es un seguimiento)
function mensajeUnico(i, ops) {
  const etiqueta = 'Contactar por WhatsApp';
  if (!ops.length) return [textoSigueBuscando(i), etiqueta, { contacto: { id: i.id, sobre: temaBusqueda(i) } }];
  const autos = esOferente(i) ? [] : ops.filter(op => op.vehiculo && !yaContactadoPor(i.id, nombreVehiculo(op.vehiculo))).map(op => op.vehiculo).slice(0, 3);
  if (autos.length) return [textoParaInteresado(i, autos), etiqueta, { contacto: { id: i.id, sobre: unirTemas(autos.map(nombreVehiculo)) } }];
  const { comprador, otra } = mensajesDe(ops[0]);
  const suyo = esOferente(i) ? otra : comprador;
  return [suyo.texto, etiqueta, { contacto: suyo.contacto }];
}

const A_LA_VISTA = 3; // coincidencias que se ven sin tocar nada
const opcionesHTML = opciones => `<div class="cq-opciones n${Object.keys(opciones).length}" role="group" aria-label="Cómo quedó">${Object.entries(opciones).map(([k, [t, s]]) =>
  `<button type="button" data-que="${k}" class="${k}">${esc(t)}<small>${esc(s)}</small></button>`).join('')}</div>`;

export function verCliente(id, { soloMirar = false } = {}) {
  const i = porId('interesados', id);
  if (!i) return;
  const vende = esOferente(i);
  const ops = coincidenciasDe(id);
  const tarjeta = op => {
    const { comprador, otra } = mensajesDe(op);
    const otro = vende ? comprador : otra; // el consignante, quien vende o el comprador
    const estado = situacion(op, i);
    return `<li class="flot-item" data-clave="${esc(op.clave)}"><div class="flot-datos">${coincidenciaHTML(op, i)}
        ${soloMirar ? responsableHTML(op).replace(/<a [^>]*>.*?<\/a>/g, '') : responsableHTML(op)}
        ${op.notas ? `<p>Nota: “${esc(op.notas)}”</p>` : ''}
        ${estado.clave === 'futuro' && !soloMirar && op.fila?.proximo_contacto ? `<p>${esc(estado.texto)}</p>` : ''}</div>
      ${soloMirar ? `<p class="flot-estado ${estado.clave}">${esc(estado.texto)}</p>` : otro?.telefono ? enlaceWA(otro.telefono, otro.texto, otro.etiqueta, { contacto: otro.contacto, clase: 'btn-wa-suave' }) : ''}</li>`;
  };
  const datos = [['Busca', vende ? '' : textoBusqueda(i)], ['Vende', vende ? queBusca(i).replace(/^Vende: /, '') : ''],
    ['Cómo llegó', `${ORIGENES[i.origen] || i.origen || 'Sin dato'}${i.creado ? `, el ${fmtFecha(diaLocal(i.creado)).slice(0, 5)}` : ''}`], ['Notas', i.notas]].filter(([, v]) => v);
  const dueno = filas('miembros').find(m => m.user_id === i.vendedor_id);
  const d = ventana(nombreDe(i), [i.telefono || 'Sin teléfono', queBusca(i)].join(' · '), `
    ${soloMirar ? `<p class="flot-solo">${dueno ? `Cliente de ${esc(dueno.nombre || dueno.email)} · ` : ''}Vista previa</p>` : ''}
    ${ultimaCharlaHTML(i)}
    ${ops.length ? `<ul class="flot-lista">${ops.slice(0, A_LA_VISTA).map(tarjeta).join('')}</ul>
      ${ops.length > A_LA_VISTA ? `<details class="flot-otras"><summary>Ver ${ops.length - A_LA_VISTA} más</summary><ul class="flot-lista">${ops.slice(A_LA_VISTA).map(tarjeta).join('')}</ul></details>` : ''}`
      : `<div class="flot-sin">
        <strong>${vende ? 'No hay compradores que coincidan por ahora' : 'No hay autos que coincidan por ahora'}</strong>
        <p>${soloMirar ? `Toca preguntarle si sigue ${vende ? 'vendiendo' : 'buscando'}.` : vende ? 'Escribile para saber si lo sigue vendiendo.' : 'Escribile para saber si sigue buscando o si cambió lo que quiere.'}</p></div>
      <dl class="flot-dl">${datos.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`}
    ${soloMirar ? '' : `<section class="flot-contactar">
      ${i.telefono ? enlaceWA(i.telefono, ...mensajeUnico(i, ops)) : '<p class="chico">No tiene teléfono cargado: agregalo en la ficha para escribirle desde acá.</p>'}
      <p class="nota bueno flot-anotado" hidden>WhatsApp anotado en el historial. Cuando te conteste, elegí acá abajo qué surgió.</p>
      <p class="cq-titulo">Después de hablar, ¿qué surgió de la charla?</p>
      ${opcionesHTML(opcionesDe(i, ops.length))}</section>`}
    <div class="flot-pie">${soloMirar ? '<button type="button" class="btn" data-cerrar>Cerrar</button>'
      : `<a class="btn btn-chico" href="#/interesado/${esc(id)}">Ver ficha completa</a>`}</div>`, 'flot-cliente');
  d.addEventListener('click', e => {
    const wa = e.target.closest('[data-contacto]');
    if (wa?.dataset.contacto === id) d.querySelector('.flot-anotado').hidden = false;
    const que = e.target.closest('[data-que]');
    if (que) { d.close(); comoQuedo(id, { que: que.dataset.que }); }
  });
}

// ---------------------------------------------------------------------
// ¿Como quedo la charla?
// ---------------------------------------------------------------------
const PLAZOS_CON = { 1: 'Mañana', 2: 'En 2 días', 7: 'En 1 semana' };
const PLAZOS_SIN = { 7: 'En 1 semana', 15: 'En 15 días', 30: 'En 1 mes' };

function opcionesDe(i, hay) {
  const vende = esOferente(i);
  const fin = [vende ? 'Ya no vende' : 'Ya no busca', vende ? 'Vendió o no quiere más' : 'Compró o no quiere más'];
  if (!hay) return { busco: [vende ? 'Sigue vendiendo' : 'Sigue buscando', 'Le avisamos cuando entre algo'], nada: ['No contestó', 'Probás otro día'], fin };
  return {
    sigue: [vende ? 'Seguimos con compradores' : 'Seguimos con autos', 'Elegís uno o varios'],
    busco: ['Le sigo buscando', vende ? 'Con ninguno de estos seguimos' : 'Ninguno de estos le sirve'], nada: ['No contestó', 'No se elimina nada'], fin,
  };
}

// Lo que se puede corregir de su busqueda (o de su precio, si vende)
const camposBusqueda = i => {
  const moneda = pre => ({ c: `${pre}_moneda`, e: 'Moneda', tipo: 'select', opciones: { ARS: 'Pesos', USD: 'Dólares' } });
  return esOferente(i) ? [{ c: 'v_precio', e: 'Precio que pide', tipo: 'plata' }, moneda('v')]
    : [{ c: 'b_marca', e: 'Marca', lista: marcasSugeridas(i.b_tipo) }, { c: 'b_modelo', e: 'Modelo' }, { c: 'b_anio_desde', e: 'Año desde', tipo: 'anio' },
      { c: 'b_km_max', e: 'Km hasta', tipo: 'num' }, { c: 'b_precio_max', e: 'Precio hasta', tipo: 'plata' }, moneda('b')];
};

// claves: combinaciones por las que se hablo (quedan tildadas); sin eso, todas. que: la opcion que ya eligio. alGuardar: al terminar.
// Desde el menu Proveedores se trata solo ese auto: no se mezcla con las coincidencias propias.
export function comoQuedo(id, { claves = null, que = '', alGuardar = null } = {}) {
  const i = porId('interesados', id);
  if (!i || document.querySelector('dialog.flot-quedo')) return;
  const vende = esOferente(i);
  const deProveedor = claves ? oportunidades({ de: 'proveedores' }).filter(op => claves.includes(op.clave) && op.comprador.id === id) : [];
  const ops = deProveedor.length ? deProveedor : coincidenciasDe(id);
  const elegidas = new Set(ops.filter(op => !claves || claves.includes(op.clave)).map(op => op.clave));
  const opciones = opcionesDe(i, ops.length);
  const previa = sinNota(id);
  const plazo = q => (ops.length ? (q === 'busco' ? '7' : '2') : q === 'nada' ? '7' : '15');
  const inicial = opciones[que] ? que : Object.keys(opciones)[0];
  const est = { que: inicial, dias: plazo(inicial), medio: previa?.medio || 'whatsapp' };
  const d = ventana(`¿Cómo quedó con ${nombreDe(i)}?`, `${queBusca(i)}${ops.length ? '' : vende ? ' · sin compradores por ahora' : ' · sin autos por ahora'}`, `
    ${opcionesHTML(opciones)}
    <div data-solo="sigue"><p class="cq-titulo">${vende ? '¿Con qué compradores seguimos?' : '¿Con qué autos seguimos?'}</p>
      ${ops.map(op => `<label class="cq-auto"><input type="checkbox" value="${esc(op.clave)}" ${elegidas.has(op.clave) ? 'checked' : ''}>
        <span class="cq-auto-datos">${coincidenciaHTML(op, i)}</span><span class="cq-marca"></span></label>`).join('')}</div>
    <p class="cq-nota" data-explica></p>
    <div class="campo"><label for="cq-nota">¿En qué terminó la charla?</label>
      <textarea id="cq-nota" rows="2" placeholder="${ops.length ? 'Ej: le gustó, viene a verlo el sábado' : vende ? 'Ej: lo sigue vendiendo, bajó el precio' : 'Ej: sigue buscando, pero cobra a fin de mes'}"></textarea></div>
    <details class="cq-medio"><summary></summary><div class="grilla">
      <div class="campo"><label for="cq-medio">¿Por dónde hablaron?</label><select id="cq-medio">${Object.entries(MEDIOS).filter(([k]) => k !== 'descarte')
        .map(([k, t]) => `<option value="${k}" ${k === est.medio ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
      ${campoHTML({ dia: hoy() }, { c: 'dia', e: '¿Qué día?', tipo: 'date' })}</div></details>
    <div data-solo="sigue busco nada"><p class="cq-titulo">¿Cuándo lo volvemos a contactar?</p>
      <div class="cq-plazos" role="group" aria-label="Cuándo volver a contactarlo">${Object.entries(ops.length ? PLAZOS_CON : PLAZOS_SIN).map(([k, t]) =>
        `<button type="button" data-dias="${k}">${t}</button>`).join('')}<button type="button" data-dias="otra">Elegir fecha</button><button type="button" data-dias="">Sin fecha</button></div>
      <div data-otra hidden>${campoHTML({ volver: null }, { c: 'volver', e: 'Fecha para volver a contactarlo', tipo: 'date' })}</div>
      <p class="cq-cuando"></p></div>
    <div data-solo="busco" class="cq-busca"><p class="cq-titulo">${vende ? '¿Cambió lo que pide?' : '¿Cambió lo que busca?'} <span>(opcional)</span></p>
      ${camposHTML(i, camposBusqueda(i))}</div>
    <div class="flot-pie"><button type="button" class="btn" data-cerrar>Ahora no</button><button type="button" class="btn btn-primario" data-guardar>Guardar</button></div>`, 'flot-quedo');
  const $d = s => d.querySelector(s);
  const volver = () => {
    if (est.que === 'fin' || !est.dias) return null;
    return est.dias === 'otra' ? $d('[data-c=volver]').value || null : sumarDias(hoy(), Number(est.dias));
  };
  const pintar = () => {
    for (const b of $$('[data-que]', d)) b.setAttribute('aria-pressed', String(b.dataset.que === est.que));
    for (const b of $$('[data-dias]', d)) b.setAttribute('aria-pressed', String(b.dataset.dias === est.dias));
    for (const el of $$('[data-solo]', d)) el.hidden = !el.dataset.solo.split(' ').includes(est.que);
    for (const l of $$('.cq-auto', d)) {
      const si = l.querySelector('input').checked;
      l.classList.toggle('si', si);
      l.querySelector('.cq-marca').textContent = si ? 'Seguimos' : 'Se elimina';
    }
    const n = ops.length;
    const cosas = vende ? ['El comprador', 'compradores'] : ['El auto', 'autos'];
    const explica = $d('[data-explica]');
    explica.innerHTML = est.que === 'busco' && n ? `${n === 1 ? `${cosas[0]} se elimina` : `Los ${n} ${cosas[1]} se eliminan`} de este cliente. <b>${esc(nombreDe(i))} sigue en Interesados</b> y, cuando aparezca otra coincidencia, te avisa.`
      : est.que === 'fin' ? `${esc(mayuscula(nombreDe(i)))} sale de Interesados y del Panel. Sus datos y su historial quedan guardados, y vuelve solo si más adelante aparece una coincidencia nueva.` : '';
    explica.hidden = !explica.innerHTML;
    $d('[data-otra]').hidden = est.dias !== 'otra';
    const f = volver();
    const otro = i.vendedor_id && i.vendedor_id !== app.usuario?.userId ? filas('miembros').find(m => m.user_id === i.vendedor_id) : null;
    $d('.cq-cuando').textContent = !f ? (est.dias === 'otra' ? 'Elegí el día.' : `No te va a aparecer en el Panel, salvo que entre ${vende ? 'un comprador nuevo' : 'un auto nuevo que le sirva'}.`)
      : `${mayuscula(fechaLarga(f, false))}. ${otro ? `Le va a aparecer ese día a ${otro.nombre || otro.email}` : 'Te va a aparecer ese día en el Panel'}.`;
    const dia = $d('[data-c=dia]').value || hoy();
    $d('.cq-medio summary').innerHTML = `<b>${esc(MEDIOS[$d('#cq-medio').value])}</b>, ${dia === hoy() ? 'hoy' : `el ${esc(fmtFecha(dia))}`} · <span>Cambiar</span>`;
  };
  d.addEventListener('click', e => {
    const elegida = e.target.closest('[data-que]');
    if (elegida) {
      est.que = elegida.dataset.que;
      est.dias = plazo(est.que);
      pintar();
    }
    const dias = e.target.closest('[data-dias]');
    if (dias) { est.dias = est.dias === dias.dataset.dias ? '' : dias.dataset.dias; pintar(); }
    if (e.target.closest('[data-guardar]')) terminar();
  });
  d.addEventListener('change', pintar);
  const terminar = () => {
    const seguimos = ops.filter(op => $$('.cq-auto input', d).some(x => x.checked && x.value === op.clave));
    if (est.que === 'sigue' && !seguimos.length) {
      aviso2(d, vende ? 'Tildá con qué comprador seguimos, o elegí “Le sigo buscando”.' : 'Tildá con qué auto seguimos, o elegí “Le sigo buscando”.');
      return;
    }
    if (est.dias === 'otra' && est.que !== 'fin' && !volver()) { aviso2(d, 'Falta elegir el día para volver a contactarlo.'); return; }
    if (volver() && volver() < hoy()) { aviso2(d, 'La fecha para volver a contactarlo ya pasó.'); return; }
    if (($d('[data-c=dia]').value || hoy()) > hoy()) { aviso2(d, 'El día de la charla todavía no llegó.'); return; }
    const cambios = {};
    if (est.que === 'busco') {
      for (const el of $$('.cq-busca [data-c]', d)) {
        const v = el.dataset.c === 'b_marca' ? marcaCanonica(leerValor(el)) : leerValor(el);
        if ((v ?? '') !== (i[el.dataset.c] ?? '')) cambios[el.dataset.c] = v;
      }
    }
    d.close();
    guardarComoQuedo(i, { deProveedor: deProveedor.length > 0, que: est.que, ops, seguimos, cambios, volver: volver(), previa,
      nota: $d('#cq-nota').value.trim(), medio: $d('#cq-medio').value, dia: $d('[data-c=dia]').value || hoy() });
    alGuardar?.();
  };
  pintar();
}

// Mensaje de error dentro de la ventana (los avisos comunes quedan tapados por ella)
function aviso2(d, texto) {
  let el = d.querySelector('.cq-error');
  if (!el) {
    el = Object.assign(document.createElement('p'), { className: 'nota alerta cq-error' });
    el.setAttribute('role', 'alert');
    d.querySelector('.flot-pie').before(el);
  }
  el.textContent = texto;
  el.scrollIntoView({ block: 'nearest' });
}

// El WhatsApp de hoy que se anoto solo y todavia no dice en que termino: se completa ese, no se anota otro
function sinNota(id) {
  return contactosDe(id).find(c => c.fecha === hoy() && c.medio !== 'descarte' && !c.nota && c.creado_por === app.usuario?.userId) || null;
}

function guardarComoQuedo(i, { deProveedor, que, ops, seguimos, cambios, volver, previa, nota, medio, dia }) {
  const { id } = i;
  const conocidas = new Set(coincidenciasDe(id).map(op => op.clave));
  // Como estaba todo, por si se deshace
  const antes = {
    cliente: Object.fromEntries(['estado', 'descartado', 'proximo_contacto', ...Object.keys(cambios)].map(k => [k, i[k] ?? null])),
    ops: (que === 'fin' ? opsDe(id) : ops).map(op => [op.clave, { estado: op.estado, proximo_contacto: op.fila?.proximo_contacto || null }]),
    contacto: previa && { id: previa.id, nota: previa.nota, sobre: previa.sobre, medio: previa.medio, fecha: previa.fecha },
  };
  let nuevo = null;
  if (que === 'fin') nuevo = descartarInteresado(id, nota);
  else {
    const hablado = que === 'sigue' ? seguimos : que === 'nada' ? ops : [];
    const temas = hablado.length ? hablado.map(op => sobreDe(op, op.oferente?.id === id)) : [temaBusqueda(i)];
    // "No contestó" queda siempre escrito: asi se distingue de una charla en la que se eligio con que auto seguir
    const texto = que === 'nada' && !nota.toLowerCase().startsWith(NO_CONTESTO.toLowerCase()) ? [NO_CONTESTO, nota].filter(Boolean).join('. ') : nota;
    if (previa) guardar('contactos', { id: previa.id, nota: texto, medio, fecha: dia, sobre: unirTemas([...temasDe(previa), ...temas]) });
    else nuevo = registrarContacto({ interesadoId: id, medio, nota: texto, fecha: dia, sobre: unirTemas(temas) });
    // Un auto de un particular: si con la otra persona todavia no se hablo, la combinacion sigue nueva para ella
    const falta = hablado.filter(op => op.oferente && !yaHablaron(op, op.oferente.id === id ? op.comprador : op.oferente));
    for (const op of hablado) {
      const estado = op.estado === 'nueva' && !falta.includes(op) ? 'contactado' : op.estado;
      guardarOportunidad(op.clave, { estado, proximo_contacto: falta.includes(op) ? null : volver });
    }
    if (que !== 'nada') for (const op of ops) if (!hablado.includes(op)) guardarOportunidad(op.clave, { estado: 'descartada', proximo_contacto: null });
    guardar('interesados', { id, ...cambios, descartado: null, ...(INTERESADO_ACTIVOS.includes(i.estado) ? {} : { estado: 'seguimiento' }),
      // El Panel no mira los autos de proveedores: ahi la fecha queda en el cliente (sin pisar otra que ya tenga)
      proximo_contacto: deProveedor ? volver || (i.proximo_contacto > hoy() ? i.proximo_contacto : null) : !hablado.length || falta.length ? volver : null });
  }
  const aparecieron = Object.keys(cambios).length ? coincidenciasDe(id).filter(op => !conocidas.has(op.clave)).length : 0;
  const deshacer = () => {
    guardar('interesados', { id, ...antes.cliente });
    const guardadas = new Set(filas('oportunidades').map(o => o.clave));
    for (const [clave, c] of antes.ops) if (guardadas.has(clave)) guardarOportunidad(clave, c);
    if (nuevo) borrar('contactos', { id: nuevo });
    if (antes.contacto && que !== 'fin') guardar('contactos', antes.contacto);
    aviso('Listo, quedó como estaba');
  };
  const eliminadas = que === 'busco' ? ops.length : que === 'sigue' ? ops.length - seguimos.length : 0;
  const partes = [que === 'fin' ? `${nombreDe(i)} salió de Interesados.` : volver ? `Guardado. Volver a contactar: ${cuandoContactar(volver).texto.toLowerCase()}.` : 'Guardado.',
    eliminadas ? `${eliminadas === 1 ? 'Se eliminó 1 coincidencia' : `Se eliminaron ${eliminadas} coincidencias`}.` : ''];
  aviso(partes.filter(Boolean).join(' '), 'ok', 10000, { texto: 'Deshacer', hacer: deshacer });
  if (aparecieron) {
    aviso(`Con ese cambio ${aparecieron === 1 ? 'apareció 1 coincidencia' : `aparecieron ${aparecieron} coincidencias`} para ${nombreDe(i)}.`, 'info', 12000, { texto: 'Ver', hacer: () => verCliente(id) });
  }
}

