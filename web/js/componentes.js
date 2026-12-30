// Piezas reutilizables de las pantallas.
import { filas, guardar, borrar, porId, buscar } from './datos.js';
import { icono } from './iconos.js';
import { DOC_ITEMS, DOC_ESTADOS } from './constantes.js';
import {
  esc, debounce, encuentra, fmtNum, leerNum, leerAnio, errorAnio, normDominio, fmtDominio, aviso, uuid, achicarImagen,
  nombreArchivoSeguro, cargarJSZip, descargarBlob, confirmar, $$, enParalelo,
  fmtFecha, fechaLarga, leerFecha, hoy, MESES,
} from './util.js';
import { etiquetaHTML } from './negocio.js';
import { explicarError } from './db.js';
import { app } from './estado-app.js';
import { marcasSugeridas, modelosDe, marcaCanonica, marcaConocida, marcaEnTexto, separarModelo, clave } from './marcas.js';

// ---------------------------------------------------------------------
// Formularios con guardado automatico
// campos: [{c, e (etiqueta), tipo, opciones, ancho, lista, ayuda, placeholder}]
// ---------------------------------------------------------------------
export function camposHTML(fila, campos) {
  return `<div class="grilla">${campos.map(f => campoHTML(fila, f)).join('')}</div>`;
}

// Un solo campo suelto (ej: la fecha de volver a contactar dentro de una tarjeta)
export function campoHTML(fila, f) {
  const id = `f-${f.c}-${Math.random().toString(36).slice(2, 7)}`;
  const v = fila[f.c];
  const clase = `campo ${f.ancho === 'full' ? 'ancho' : ''} ${f.oculto ? 'oculto' : ''}`;
  const comun = `id="${id}" data-c="${f.c}" data-t="${f.tipo || 'text'}" ${f.obligatorio ? 'data-obligatorio' : ''} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''}`;
  let input;
  switch (f.tipo) {
    case 'select':
      input = `<select ${comun}>${Object.entries(f.opciones).map(([k, t]) =>
        `<option value="${esc(k)}" ${String(v ?? '') === String(k) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
      break;
    case 'textarea':
      input = `<textarea ${comun} rows="${f.filas || 3}">${esc(v)}</textarea>`;
      break;
    case 'checkbox':
      return `<div class="${clase}"><label class="check"><input type="checkbox" ${comun} ${v ? 'checked' : ''}> ${esc(f.e)}</label>${f.ayuda ? `<small>${esc(f.ayuda)}</small>` : ''}</div>`;
    case 'num':
    case 'plata':
      input = `<input ${comun} inputmode="numeric" value="${esc(fmtNum(v))}">`;
      break;
    case 'anio':
      input = `<input ${comun} inputmode="numeric" maxlength="4" value="${esc(v ?? '')}">`;
      break;
    case 'date':
      // Fecha siempre en español (dd/mm/aaaa), sin depender del idioma del navegador.
      // El valor real (aaaa-mm-dd) va en un campo oculto con data-c.
      input = `<div class="fecha-campo">
        <input type="hidden" data-c="${f.c}" data-t="date" ${f.obligatorio ? 'data-obligatorio' : ''} value="${esc(v ?? '')}">
        <div class="fecha-fila">
          <input id="${id}" class="fecha-texto" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="dd/mm/aaaa" value="${esc(fmtFecha(v))}">
          <button type="button" class="btn btn-icono fecha-btn" aria-label="Elegir en el calendario" title="Elegir en el calendario">${icono('calendario')}</button>
        </div>
        <small class="fecha-larga">${esc(fechaLarga(v))}</small>
      </div>`;
      break;
    default: {
      const lista = f.lista ? `list="${id}-l"` : '';
      input = `<input ${comun} type="${f.tipo === 'tel' ? 'tel' : f.tipo === 'email' ? 'email' : 'text'}" value="${esc(v ?? '')}" ${lista}
        ${f.c === 'dominio' ? 'autocapitalize="characters"' : ''}>${f.lista ? `<datalist id="${id}-l">${f.lista.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}`;
    }
  }
  return `<div class="${clase}"><label for="${id}">${esc(f.e)}</label>${input}${f.ayuda ? `<small>${esc(f.ayuda)}</small>` : ''}</div>`;
}

export function leerValor(el) {
  const t = el.dataset.t;
  if (t === 'checkbox') return el.checked;
  if (t === 'num' || t === 'plata') return leerNum(el.value, { escribiendo: true });
  if (t === 'anio') return leerAnio(el.value); // undefined si no puede ser un año
  if (t === 'date') return el.value || null;
  if (el.dataset.c === 'dominio') return normDominio(el.value);
  if (t === 'select' && el.dataset.c.endsWith('_id') && !el.value) return null; // "ninguno" en un campo que apunta a otra tabla
  return el.value;
}

// Conecta los campos de "cont" para que se guarden solos en la tabla.
// clave: {id} o {vehiculo_id, item}. alGuardar(c, valor) opcional.
export function enlazar(cont, tabla, clave, alGuardar) {
  const demoras = {};
  const guardarCampo = el => {
    const c = el.dataset.c;
    // Un año a medio escribir ("20" de 2018) todavia no se guarda
    if (el.dataset.t === 'anio' && el === document.activeElement && el.value.trim() && el.value.trim().length < 4) return;
    const valor = leerValor(el);
    if (valor === undefined) return;
    if (valor === null && 'obligatorio' in el.dataset) { reponer(el); return; }
    guardar(tabla, { ...clave, [c]: valor });
    alGuardar?.(c, valor, el);
  };
  const guardado = c => buscar(tabla, f => Object.entries(clave).every(([k, v]) => f[k] === v))?.[c];
  // Un dato que la base no acepta vacio (la fecha de una venta): vuelve el que tenia
  const reponer = el => {
    if (el.dataset.t !== 'date') return; // en los demas, recien al salir del campo
    el.value = guardado(el.dataset.c) ?? '';
    mostrarFecha(el.closest('.fecha-campo'), el.value, true);
    aviso('Esa fecha no puede quedar vacía: quedó la que tenía.', 'info', 5000);
  };
  for (const el of $$('[data-c]', cont)) {
    const t = el.dataset.t;
    if (['select', 'checkbox', 'date'].includes(t)) {
      el.addEventListener('change', () => guardarCampo(el));
    } else {
      demoras[el.dataset.c] = debounce(() => guardarCampo(el), 700);
      el.addEventListener('input', () => { el.dataset.sucio = '1'; demoras[el.dataset.c](); });
      el.addEventListener('blur', () => {
        if (el.dataset.sucio) { demoras[el.dataset.c].ya(); delete el.dataset.sucio; }
        if (t === 'num' || t === 'plata') el.value = fmtNum(leerValor(el) ?? ('obligatorio' in el.dataset ? guardado(el.dataset.c) : null));
        if (t === 'anio') {
          const anio = leerValor(el);
          if (anio === undefined) aviso(errorAnio(el.value), 'error', 6000);
          el.value = (anio === undefined ? guardado(el.dataset.c) : anio) ?? '';
        }
        if (el.dataset.c === 'dominio') el.value = normDominio(el.value);
      });
    }
  }
}

// Actualiza los campos con datos nuevos sin tocar el que se esta escribiendo
export function refrescarCampos(cont, fila) {
  if (!fila) return;
  for (const el of $$('[data-c]', cont)) {
    if (el === document.activeElement || el.dataset.sucio) continue;
    const v = fila[el.dataset.c];
    const t = el.dataset.t;
    if (t === 'checkbox') el.checked = !!v;
    else if (t === 'num' || t === 'plata') el.value = fmtNum(v);
    else if (t === 'date') mostrarFecha(el.closest('.fecha-campo'), v ?? '', false);
    else el.value = v ?? '';
  }
}

// ---------------------------------------------------------------------
// Datos que parecen un error (revisar.js): se avisa en el lugar, con el boton para corregirlos
// ---------------------------------------------------------------------
export const revisarHTML = avisos => avisos.map((a, n) => `<p class="revisar"><span>${esc(a.texto)}</span>${a.boton
  ? `<button type="button" class="btn btn-chico" data-corregir="${a.n ?? n}">${esc(a.boton)}</button>` : ''}</p>`).join('');
function corregirDato(tabla, fila, a) {
  if (!fila || !a?.cambios) return;
  const antes = Object.fromEntries(Object.entries(a.cambios).map(([c, x]) => [c, fila[c] ?? (typeof x === 'string' ? '' : null)]));
  guardar(tabla, { id: fila.id, ...a.cambios });
  aviso('Corregido', 'ok', 8000, { texto: 'Deshacer', hacer: () => guardar(tabla, { id: fila.id, ...antes }) });
}
// En un listado: cada fila (data-id) lleva sus avisos y el boton corrige ese dato
export function enlazarRevisar(lista, tabla, obtener) {
  lista.addEventListener('click', e => {
    const b = e.target.closest('[data-corregir]');
    const fila = b && porId(tabla, b.closest('[data-id]').dataset.id);
    if (fila) corregirDato(tabla, fila, obtener(fila)[Number(b.dataset.corregir)]);
  });
}
// En una ficha: cada aviso va debajo de su campo. El campo que se esta escribiendo no se toca y la pantalla no se mueve.
// resto: los que no tienen su campo aca (el precio del auto esta en otra pestaña) van al final. Devuelve como volver a mirar.
export function revisarCampos(cont, tabla, id, obtener, { resto = false } = {}) {
  let avisos = [];
  let puesto = null;
  const dibujar = () => {
    const fila = porId(tabla, id);
    if (!fila || !cont.isConnected) return;
    if (cont.querySelector('.revisar .btn:active')) { setTimeout(dibujar, 200); return; } // lo estan tocando: que no se corra
    const foco = cont.contains(document.activeElement) ? document.activeElement : null;
    const enUso = foco?.matches('input:not([type=checkbox]), textarea') ? foco.closest('.campo') : null;
    const campoDe = a => (a.c && cont.querySelector(`[data-c="${a.c}"]`)?.closest('.campo')) || null;
    avisos = obtener(fila).map((a, n) => ({ ...a, n }));
    const van = avisos.filter(a => (campoDe(a) ? campoDe(a) !== enUso : resto && a.c));
    const firma = JSON.stringify(van);
    if (firma === puesto && $$('.revisar', cont).length === van.length) return;
    puesto = firma;
    const antes = foco?.getBoundingClientRect().top;
    for (const el of $$('.revisar', cont)) el.remove();
    for (const a of van) (campoDe(a) || cont).insertAdjacentHTML('beforeend', revisarHTML([a]));
    const corrio = foco?.isConnected ? foco.getBoundingClientRect().top - antes : 0;
    if (corrio) window.scrollBy({ top: corrio, behavior: 'instant' });
  };
  cont.addEventListener('focusout', () => setTimeout(dibujar, 200));
  cont.addEventListener('click', e => {
    const b = e.target.closest('[data-corregir]');
    if (b) corregirDato(tabla, porId(tabla, id), avisos[Number(b.dataset.corregir)]);
  });
  dibujar();
  return dibujar;
}

// ---------------------------------------------------------------------
// Campo de fecha en español con calendario propio
// ---------------------------------------------------------------------
function mostrarFecha(campo, iso, avisar) {
  if (!campo) return;
  const oculto = campo.querySelector('[data-c]');
  const texto = campo.querySelector('.fecha-texto');
  const cambio = oculto.value !== iso;
  oculto.value = iso;
  if (texto !== document.activeElement || avisar) texto.value = fmtFecha(iso);
  campo.querySelector('.fecha-larga').textContent = fechaLarga(iso);
  if (avisar && cambio) {
    oculto.dispatchEvent(new Event('input', { bubbles: true }));
    oculto.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

function cerrarCalendarios() {
  for (const c of $$('.fecha-calendario')) c.remove();
}

function dibujarCalendario(cal, campo) {
  const elegida = campo.querySelector('[data-c]').value;
  const [a, m] = cal.dataset.mes.split('-').map(Number);
  const vacios = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7; // la semana empieza el lunes
  const diasMes = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const hoyIso = hoy();
  const celdas = [];
  for (let i = 0; i < vacios; i++) celdas.push('<span></span>');
  for (let d = 1; d <= diasMes; d++) {
    const iso = `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    celdas.push(`<button type="button" data-dia="${iso}" class="${iso === elegida ? 'elegido' : ''} ${iso === hoyIso ? 'es-hoy' : ''}"
      aria-label="${esc(fechaLarga(iso, false))}">${d}</button>`);
  }
  cal.innerHTML = `
    <div class="cal-cabecera">
      <button type="button" class="btn btn-icono" data-mover="-1" aria-label="Mes anterior">${icono('izquierda')}</button>
      <b>${MESES[m - 1]} ${a}</b>
      <button type="button" class="btn btn-icono" data-mover="1" aria-label="Mes siguiente">${icono('derecha')}</button>
    </div>
    <div class="cal-dias">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<span>${x}</span>`).join('')}${celdas.join('')}</div>
    <div class="cal-pie">
      <button type="button" class="btn btn-chico" data-dia="${hoyIso}">Hoy</button>
      <button type="button" class="btn btn-chico" data-dia="">Borrar</button>
    </div>`;
}

function abrirCalendario(campo) {
  const yaAbierto = campo.querySelector('.fecha-calendario');
  cerrarCalendarios();
  if (yaAbierto) return;
  const cal = document.createElement('div');
  cal.className = 'fecha-calendario';
  cal.setAttribute('role', 'dialog');
  cal.setAttribute('aria-label', 'Calendario');
  cal.dataset.mes = (campo.querySelector('[data-c]').value || hoy()).slice(0, 7);
  campo.appendChild(cal);
  dibujarCalendario(cal, campo);
  (cal.querySelector('.elegido') || cal.querySelector('.es-hoy') || cal.querySelector('[data-dia]'))?.focus();
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const campo = e.target.closest('.fecha-campo');
    if (!campo) { cerrarCalendarios(); return; }
    if (e.target.closest('.fecha-btn')) { abrirCalendario(campo); return; }
    const cal = e.target.closest('.fecha-calendario');
    if (!cal) return;
    const mover = e.target.closest('[data-mover]');
    if (mover) {
      const [a, m] = cal.dataset.mes.split('-').map(Number);
      const f = new Date(Date.UTC(a, m - 1 + Number(mover.dataset.mover), 1));
      cal.dataset.mes = `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, '0')}`;
      dibujarCalendario(cal, campo);
      return;
    }
    const dia = e.target.closest('[data-dia]');
    if (dia) {
      mostrarFecha(campo, dia.dataset.dia, true);
      cerrarCalendarios();
      campo.querySelector('.fecha-btn').focus();
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && e.target.closest?.('.fecha-calendario')) {
      e.preventDefault(); e.stopPropagation();
      const campo = e.target.closest('.fecha-campo');
      cerrarCalendarios();
      campo.querySelector('.fecha-btn').focus();
    }
    // Enter en el texto de la fecha: la confirma (sin mandar el formulario)
    if (e.key === 'Enter' && e.target.classList?.contains('fecha-texto')) {
      e.preventDefault();
      e.target.blur();
    }
  }, true);
  document.addEventListener('change', e => {
    if (!e.target.classList?.contains('fecha-texto')) return;
    e.stopPropagation(); // el texto visible no se guarda: se guarda el campo oculto
    const campo = e.target.closest('.fecha-campo');
    const iso = leerFecha(e.target.value);
    if (iso === undefined) {
      aviso('No entendí la fecha. Escribila como día/mes/año, por ejemplo 3/1/2027, o elegila en el calendario.', 'error', 7000);
      mostrarFecha(campo, campo.querySelector('[data-c]').value, true);
      return;
    }
    mostrarFecha(campo, iso ?? '', true);
  }, true);
  document.addEventListener('input', e => {
    if (e.target.classList?.contains('fecha-texto')) e.stopPropagation();
  }, true);
}

// Vuelve a dibujar una seccion solo si el usuario no esta escribiendo en ella
export function redibujarSiLibre(el, fn) {
  if (!el) return;
  if (el.contains(document.activeElement) && document.activeElement !== document.body &&
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  fn();
}

// ---------------------------------------------------------------------
// Buscador de dominio con sugerencias mientras se escribe
// ---------------------------------------------------------------------
export function buscadorDominio(input, { alElegir, filtro = () => true } = {}) {
  const lista = document.createElement('ul');
  lista.className = 'sugerencias';
  lista.hidden = true;
  input.parentElement.style.position = 'relative';
  input.parentElement.appendChild(lista);
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('autocapitalize', 'characters');
  let opciones = [];
  let sel = -1;
  const mostrar = () => {
    const q = normDominio(input.value);
    if (!q) { lista.hidden = true; return; }
    opciones = filas('vehiculos').filter(filtro).filter(v => normDominio(v.dominio).includes(q)
      || (q.length > 1 && encuentra(input.value, `${v.dominio} ${v.marca} ${v.modelo} ${v.version} ${v.anio || ''}`))).slice(0, 8);
    sel = -1;
    lista.innerHTML = opciones.map((v, i) => `<li data-i="${i}">${etiquetaHTML(v)}</li>`).join('');
    lista.hidden = !opciones.length;
  };
  const elegir = i => {
    const v = opciones[i];
    if (!v) return;
    input.value = v.dominio;
    lista.hidden = true;
    alElegir?.(v);
  };
  input.addEventListener('input', mostrar);
  input.addEventListener('focus', mostrar);
  // Si en ese instante volvio al campo, la lista queda abierta
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) lista.hidden = true; }, 150));
  input.addEventListener('keydown', e => {
    if (lista.hidden) return;
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, opciones.length - 1); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); e.preventDefault(); }
    else if (e.key === 'Enter' && sel >= 0) { elegir(sel); e.preventDefault(); return; }
    else if (e.key === 'Escape') { lista.hidden = true; return; }
    $$('li', lista).forEach((li, i) => li.classList.toggle('activa', i === sel));
  });
  lista.addEventListener('mousedown', e => {
    const li = e.target.closest('li');
    if (li) { e.preventDefault(); elegir(Number(li.dataset.i)); }
  });
}

// ---------------------------------------------------------------------
// Documentacion de un vehiculo (checklist + archivos + ZIP)
// ---------------------------------------------------------------------

// Nombre automatico de un archivo: tipo de papel + dominio ("Título AB123CD.pdf", "Título AB123CD (2).pdf")
export function nombreDocumento(vehiculoId, item, original, { tipo = '', excluir = null } = {}) {
  const v = porId('vehiculos', vehiculoId);
  const ext = (String(original || '').match(/\.(pdf|jpe?g|png|webp|heic|heif|gif)$/i)?.[0] || '').toLowerCase();
  // Sin barras (en el ZIP o al descargar, "Multas / SUAT" se volveria una carpeta)
  const base = [String(tipo || DOC_ITEMS[item] || 'Documento').replace(/\s*[/\\]\s*/g, ' - '), normDominio(v?.dominio)].filter(Boolean).join(' ');
  const usados = new Set(filas('archivos').filter(a => a.vehiculo_id === vehiculoId && a.id !== excluir).map(a => String(a.nombre).toLowerCase()));
  for (let n = 1; ; n++) {
    const nombre = `${base}${n > 1 ? ` (${n})` : ''}${ext}`;
    if (!usados.has(nombre.toLowerCase())) return nombre;
  }
}

const adjuntosHTML = arch => arch.map(a => `<span class="adjunto"><a href="#" data-abrir="${a.id}">${icono('adjunto')} ${esc(a.nombre)}</a>
  <button class="btn-icono" data-borrar-arch="${a.id}" title="Borrar archivo" aria-label="Borrar ${esc(a.nombre)}">${icono('cerrar')}</button></span>`).join('');

export function documentacionHTML(vehiculoId) {
  const docs = filas('documentos').filter(d => d.vehiculo_id === vehiculoId);
  const archivos = filas('archivos').filter(a => a.vehiculo_id === vehiculoId);
  const items = Object.entries(DOC_ITEMS).map(([item, nombre]) => {
    const d = docs.find(x => x.item === item) || { estado: 'faltante', observaciones: '' };
    const arch = archivos.filter(a => a.item === item);
    return `<div class="doc doc-${d.estado}" data-item="${item}">
      <div class="doc-cab">
        <strong>${esc(nombre)}</strong>
        <select data-doc="estado" aria-label="Estado de ${esc(nombre)}">${Object.entries(DOC_ESTADOS).map(([k, t]) =>
          `<option value="${k}" ${d.estado === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
      </div>
      <input data-doc="observaciones" value="${esc(d.observaciones)}" placeholder="Observaciones" aria-label="Observaciones de ${esc(nombre)}">
      <div class="adjuntos">
        ${adjuntosHTML(arch)}
        <button type="button" class="btn btn-chico" data-escanear title="Sacar fotos con la cámara: se enderezan y se guardan como PDF">${icono('foto')} Escanear</button>
        <label class="btn btn-chico">${icono('adjunto')} Adjuntar<input type="file" multiple accept="image/*,application/pdf" data-subir hidden></label>
      </div>
    </div>`;
  }).join('');
  // Archivos que no se sabe a que papel van (ej. importados con un nombre que no se reconocio)
  const otros = archivos.filter(a => !DOC_ITEMS[a.item]);
  const otrosHTML = otros.length ? `<div class="doc doc-otros" data-item="otros">
      <div class="doc-cab"><strong>Otros</strong></div>
      <div class="adjuntos">${adjuntosHTML(otros)}</div>
    </div>` : '';
  return `<div class="docs" data-docs="${vehiculoId}">${items}${otrosHTML}</div>
    <div class="acciones"><button class="btn" data-zip>${icono('descargar')} Descargar todo (ZIP)</button></div>`;
}

export function enlazarDocumentacion(cont, vehiculoId) {
  const guardarDoc = (item, cambios) => guardar('documentos', { vehiculo_id: vehiculoId, item, ...cambios });
  for (const doc of $$('.doc', cont)) {
    const item = doc.dataset.item;
    const sel = doc.querySelector('[data-doc=estado]');
    if (!sel) continue; // "Otros": solo archivos
    sel.addEventListener('change', () => {
      doc.className = `doc doc-${sel.value}`;
      guardarDoc(item, { estado: sel.value });
    });
    const obs = doc.querySelector('[data-doc=observaciones]');
    const d = debounce(() => guardarDoc(item, { observaciones: obs.value }), 700);
    obs.addEventListener('input', () => { obs.dataset.sucio = '1'; d(); });
    obs.addEventListener('blur', () => { if (obs.dataset.sucio) { d.ya(); delete obs.dataset.sucio; } });
    doc.querySelector('[data-subir]').addEventListener('change', async e => {
      await subirDocumentos(vehiculoId, item, [...e.target.files]);
      e.target.value = '';
    });
  }
  cont.addEventListener('click', async e => {
    const abrir = e.target.closest('[data-abrir]');
    if (abrir) {
      e.preventDefault();
      const a = porId('archivos', abrir.dataset.abrir);
      try {
        const url = await app.motor.urlArchivo('documentos', a.path);
        const ventana = window.open(url, '_blank');
        if (ventana) ventana.opener = null;
        // iPhone no deja abrir otra ventana si paso un instante desde que se toco: hace falta otro toque
        else aviso(`${a.nombre}: listo para abrir`, 'info', 15000, { texto: 'Abrir', hacer: () => window.open(url, '_blank', 'noopener') });
      } catch (err) { aviso(explicarError(err), 'error'); }
    }
    const b = e.target.closest('[data-borrar-arch]');
    if (b) {
      const a = porId('archivos', b.dataset.borrarArch);
      if (!(await confirmar(`¿Borrar el archivo "${a.nombre}"?`, 'Borrar'))) return;
      borrarConArchivos('archivos', a, { documentos: [a.path] });
    }
    if (e.target.closest('[data-zip]')) zipDocumentos(vehiculoId);
    const btnEsc = e.target.closest('[data-escanear]');
    if (btnEsc) {
      const item = btnEsc.closest('.doc').dataset.item;
      const { escanear } = await import('./escaner.js');
      const pdf = await escanear(DOC_ITEMS[item] || 'Documento');
      if (pdf) await subirDocumentos(vehiculoId, item, [pdf], { escaneo: true });
    }
  });
}

async function subirDocumentos(vehiculoId, item, files, { escaneo = false } = {}) {
  for (const f of files) {
    const file = f.size > 1500000 ? await achicarImagen(f, 2200, 0.85) : f;
    const nombre = nombreDocumento(vehiculoId, item, file.name);
    const path = `${vehiculoId}/${item}/${uuid()}-${nombreArchivoSeguro(nombre)}`;
    aviso(`Subiendo ${nombre}…`, 'info', 2000);
    try {
      await app.motor.subir('documentos', path, file);
      guardar('archivos', { id: uuid(), vehiculo_id: vehiculoId, item, nombre, path, tamano: file.size, tipo_mime: file.type });
      aviso(`${nombre} subido`);
    } catch (e) {
      aviso(`No se pudo subir ${nombre}: ${explicarError(e)}`, 'error', 7000);
      continue;
    }
    // Informe de multas o aviso de deuda de ARBA en PDF: se lee y se ofrece cargarlo
    // (un escaneo es una imagen: no hay texto para leer)
    if (!escaneo && (item === 'multas' || item === 'patentes') && /\.pdf$/i.test(f.name)) {
      const { ofrecerMultasDelPapel } = await import('./multas-carga.js');
      await ofrecerMultasDelPapel(new File([f], nombre, { type: f.type }), vehiculoId);
    }
  }
}

// Borra algo con sus archivos. Los archivos se sacan recien cuando la base confirma: si no se pudo borrar, siguen estando
export async function borrarConArchivos(tabla, fila, archivos) {
  if (!await borrar(tabla, fila)) return;
  for (const [lugar, paths] of Object.entries(archivos)) {
    if (paths.length) app.motor.borrarArchivos(lugar, paths).catch(() => {});
  }
}
// Un vehiculo con todos sus papeles y fotos
export const borrarAuto = v => borrarConArchivos('vehiculos', v, {
  documentos: filas('archivos').filter(a => a.vehiculo_id === v.id).map(a => a.path), fotos: fotosDe(v.id).map(f => f.path),
});

export async function zipDocumentos(vehiculoId) {
  const v = porId('vehiculos', vehiculoId);
  const archivos = filas('archivos').filter(a => a.vehiculo_id === vehiculoId);
  if (!archivos.length) { aviso('Este vehículo no tiene archivos adjuntos', 'info'); return; }
  aviso('Armando el ZIP…', 'info');
  try {
    const JSZip = await cargarJSZip();
    const zip = new JSZip();
    for (const a of archivos) {
      const blob = await app.motor.bajarArchivo('documentos', a.path);
      const sinBarra = s => String(s).replace(/\s*[/\\]\s*/g, ' - ');
      zip.file(`${sinBarra(DOC_ITEMS[a.item] || 'Otros')}/${sinBarra(a.nombre)}`, blob);
    }
    descargarBlob(await zip.generateAsync({ type: 'blob' }), `papeles-${v.dominio || v.id.slice(0, 8)}.zip`);
  } catch (e) {
    aviso(explicarError(e), 'error');
  }
}

// ---------------------------------------------------------------------
// Fotos del catalogo
// ---------------------------------------------------------------------
export function fotosDe(vehiculoId) {
  return filas('fotos').filter(f => f.vehiculo_id === vehiculoId).sort((a, b) => a.orden - b.orden || (a.creado > b.creado ? 1 : -1));
}

// Fotos que se estan subiendo, por vehiculo (para mostrar el avance aunque la grilla se redibuje)
const subiendo = new Map();

export function fotosHTML(vehiculoId) {
  const fotos = fotosDe(vehiculoId);
  const sub = subiendo.get(vehiculoId);
  return `<div class="fotos">
    ${fotos.map((f, i) => `<figure class="foto" data-foto="${f.id}">
      <img src="${esc(app.motor.urlPublica('fotos', f.path))}" alt="Foto ${i + 1}" loading="lazy">
      ${i === 0 ? '<span class="portada">Portada</span>'
        : `<button type="button" class="hacer-portada" data-portada>${icono('estrella')} Hacer portada</button>`}
      <div class="foto-acc">
        <button class="btn-icono" data-mover="-1" ${i === 0 ? 'disabled' : ''} aria-label="Mover a la izquierda">${icono('izquierda')}</button>
        <button class="btn-icono" data-mover="1" ${i === fotos.length - 1 ? 'disabled' : ''} aria-label="Mover a la derecha">${icono('derecha')}</button>
        <button class="btn-icono" data-borrar-foto aria-label="Borrar foto">${icono('cerrar')}</button>
      </div>
    </figure>`).join('')}
    ${sub ? `<div class="foto foto-subiendo" role="status">${avanceFotos(sub)}</div>` : ''}
    <label class="foto foto-nueva">${icono('mas')}<span>Agregar fotos</span><small>Podés elegir muchas juntas</small><input type="file" accept="image/*" multiple data-fotos hidden></label>
  </div>`;
}

const avanceFotos = sub => `<span class="girando"></span><b>Subiendo ${sub.hechas} de ${sub.total}</b>
  <progress class="barra-avance" max="${sub.total}" value="${sub.hechas}"></progress>`;

// Achica una foto, la sube (reintenta si se corta) y la deja guardada en su lugar
export async function subirFoto(vehiculoId, archivo, orden) {
  // Solo fotos comunes (la base tambien lo controla): un archivo que no es foto no se sube
  const img = await achicarImagen(archivo, 1600, 0.82, { limpia: true }).catch(() => null);
  if (img?.type !== 'image/jpeg') throw new Error('no es una foto JPG o PNG (si es HEIC del iPhone, mandala por WhatsApp o guardala como JPG)');
  const path = `${vehiculoId}/${uuid()}.jpg`;
  for (let intento = 1; ; intento++) {
    try { await app.motor.subir('fotos', path, img); break; } catch (err) {
      if (intento >= 3) throw err;
      await new Promise(r => setTimeout(r, 1000 * intento));
    }
  }
  guardar('fotos', { id: uuid(), vehiculo_id: vehiculoId, path, orden });
}

export function enlazarFotos(cont, vehiculoId) {
  cont.addEventListener('change', async e => {
    if (!e.target.matches('[data-fotos]')) return;
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    // Cada foto ya sabe su lugar, aunque terminen de subir en otro orden
    const base = Math.max(-1, ...fotosDe(vehiculoId).map(f => f.orden)) + 1;
    const previo = subiendo.get(vehiculoId);
    const sub = previo ? (previo.total += files.length, previo) : { hechas: 0, total: files.length, fallidas: [] };
    subiendo.set(vehiculoId, sub);
    const pintar = () => {
      const el = cont.querySelector('.foto-subiendo');
      if (el) el.innerHTML = avanceFotos(sub);
      else cont.querySelector('.foto-nueva')?.insertAdjacentHTML('beforebegin', `<div class="foto foto-subiendo" role="status">${avanceFotos(sub)}</div>`);
    };
    pintar();
    await enParalelo(files, 3, async (f, k) => {
      try {
        await subirFoto(vehiculoId, f, base + k);
      } catch (err) {
        sub.fallidas.push(`${f.name} (${explicarError(err)})`);
      }
      sub.hechas++;
      pintar();
    });
    if (sub.hechas < sub.total) return; // todavia sigue otra tanda elegida despues
    subiendo.delete(vehiculoId);
    cont.querySelector('.foto-subiendo')?.remove();
    const ok = sub.total - sub.fallidas.length;
    if (sub.fallidas.length) aviso(`Se subieron ${ok} de ${sub.total} fotos. No se pudieron subir: ${sub.fallidas.join(', ')}. Probá elegirlas de nuevo.`, 'error', 12000);
    else aviso(`Listo: se ${ok === 1 ? 'subió 1 foto' : `subieron ${ok} fotos`}`);
  });
  cont.addEventListener('click', async e => {
    const fig = e.target.closest('[data-foto]');
    if (!fig) return;
    const fotos = fotosDe(vehiculoId);
    const i = fotos.findIndex(f => f.id === fig.dataset.foto);
    const reordenar = () => fotos.forEach((f, k) => { if (f.orden !== k) guardar('fotos', { id: f.id, orden: k }); });
    const mover = e.target.closest('[data-mover]');
    if (mover) {
      const j = i + Number(mover.dataset.mover);
      if (j < 0 || j >= fotos.length) return;
      [fotos[i], fotos[j]] = [fotos[j], fotos[i]];
      reordenar();
    }
    if (e.target.closest('[data-portada]')) {
      fotos.unshift(...fotos.splice(i, 1));
      reordenar();
      aviso('Portada cambiada');
    }
    if (e.target.closest('[data-borrar-foto]')) {
      if (!(await confirmar('¿Borrar esta foto?', 'Borrar'))) return;
      borrarConArchivos('fotos', fotos[i], { fotos: [fotos[i].path] });
    }
  });
}

export async function zipFotos(vehiculoId) {
  const v = porId('vehiculos', vehiculoId);
  const fotos = fotosDe(vehiculoId);
  if (!fotos.length) { aviso('Este vehículo no tiene fotos', 'info'); return; }
  aviso('Armando el ZIP de fotos…', 'info');
  try {
    const JSZip = await cargarJSZip();
    const zip = new JSZip();
    let n = 0;
    for (const f of fotos) zip.file(`${String(++n).padStart(2, '0')}.jpg`, await app.motor.bajarArchivo('fotos', f.path));
    descargarBlob(await zip.generateAsync({ type: 'blob' }), `fotos-${nombreArchivoSeguro(`${v.marca}-${v.modelo}-${v.anio || ''}`)}.zip`);
  } catch (e) {
    aviso(explicarError(e), 'error');
  }
}

export const insignia = (texto, clase = '') => `<span class="insignia ${clase}">${esc(texto)}</span>`;
export const linkVehiculo = v => `<a href="#/vehiculo/${v.id}">${etiquetaHTML(v)}</a>`;
export { fmtDominio };

// ---------------------------------------------------------------------
// Marca y modelo: sugerencias mientras se escribe, marca bien escrita
// ("vw" -> "Volkswagen") y modelo/version separados al salir del campo
// ("Corolla XEI 2.0" -> modelo "Corolla", version "XEI 2.0").
// opciones: { marca, modelo, version, tipo } (selectores dentro de cont),
//           tabla y clave para guardar solo (si no, solo cambia los campos)
// ---------------------------------------------------------------------
// Lista de sugerencias con el diseño del CRM (la misma del buscador de dominio)
function sugerir(input, opciones) {
  const lista = document.createElement('ul');
  lista.className = 'sugerencias';
  lista.hidden = true;
  input.parentElement.style.position = 'relative';
  input.parentElement.appendChild(lista);
  input.setAttribute('autocomplete', 'off');
  let items = [];
  let sel = -1;
  const pintar = () => lista.querySelectorAll('li').forEach((li, i) => li.classList.toggle('activa', i === sel));
  const mostrar = () => {
    const q = clave(input.value);
    const todas = opciones();
    const empiezan = todas.filter(o => clave(o).startsWith(q));
    const contienen = q ? todas.filter(o => !clave(o).startsWith(q) && clave(o).includes(q)) : [];
    items = [...empiezan, ...contienen].slice(0, 8);
    if (items.length === 1 && clave(items[0]) === q) items = [];
    sel = -1;
    lista.innerHTML = items.map((o, i) => `<li data-i="${i}">${esc(o)}</li>`).join('');
    lista.hidden = !items.length;
  };
  const elegir = i => {
    if (!items[i]) return;
    input.value = items[i];
    lista.hidden = true;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  input.addEventListener('input', e => { if (e.isTrusted) mostrar(); });
  input.addEventListener('focus', mostrar);
  // Si en ese instante volvio al campo, la lista queda abierta
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) lista.hidden = true; }, 150));
  input.addEventListener('keydown', e => {
    if (lista.hidden) return;
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, items.length - 1); pintar(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); pintar(); e.preventDefault(); }
    else if (e.key === 'Enter' && sel >= 0) { elegir(sel); e.preventDefault(); }
    else if (e.key === 'Escape') lista.hidden = true;
  });
  lista.addEventListener('mousedown', e => {
    const li = e.target.closest('li');
    if (li) { e.preventDefault(); elegir(Number(li.dataset.i)); }
  });
}
export function autocompletarMarcaModelo(cont, { marca, modelo, version, tipo, tabla, clave }) {
  const iMarca = cont.querySelector(marca);
  const iModelo = cont.querySelector(modelo);
  const iVersion = version ? cont.querySelector(version) : null;
  const iTipo = tipo ? cont.querySelector(tipo) : null;
  if (!iMarca || !iModelo) return;
  const tipoActual = () => (iTipo?.value === 'moto' ? 'moto' : 'auto');
  sugerir(iMarca, () => marcasSugeridas(tipoActual()));
  sugerir(iModelo, () => modelosDe(iMarca.value, tipoActual()));
  const guardarCampos = cambios => { if (tabla) guardar(tabla, { ...clave, ...cambios }); };
  iMarca.addEventListener('blur', () => setTimeout(() => {
    const escrito = iMarca.value.trim();
    const canon = marcaCanonica(escrito);
    if (escrito && marcaConocida(escrito) && canon !== escrito) {
      iMarca.value = canon;
      guardarCampos({ [iMarca.dataset.c]: canon });
    }
  }, 30));
  iModelo.addEventListener('blur', () => setTimeout(() => {
    let texto = iModelo.value.trim();
    if (!texto) return;
    const cambios = {};
    // Marca escrita dentro del modelo ("Toyota Corolla")
    const enTexto = marcaEnTexto(texto);
    if (enTexto && enTexto.resto && (!iMarca.value.trim() || marcaCanonica(iMarca.value) === enTexto.marca)) {
      iMarca.value = enTexto.marca;
      texto = enTexto.resto;
      cambios[iMarca.dataset.c] = enTexto.marca;
      cambios[iModelo.dataset.c] = texto;
      iModelo.value = texto;
    }
    if (iVersion && !iVersion.value.trim()) {
      const sep = separarModelo(iMarca.value, texto);
      if (sep.conocido && sep.version) {
        iModelo.value = sep.modelo;
        iVersion.value = sep.version;
        cambios[iModelo.dataset.c] = sep.modelo;
        cambios[iVersion.dataset.c] = sep.version;
      }
    }
    if (Object.keys(cambios).length) guardarCampos(cambios);
  }, 30));
}

// Para altas desde ventanas (vehiculo nuevo, permuta): ordena marca/modelo/version
export function ordenarMarcaModelo({ marca = '', modelo = '', version = '' }) {
  let m = marcaConocida(marca) ? marcaCanonica(marca) : String(marca || '').trim();
  let mod = String(modelo || '').trim();
  let ver = String(version || '').trim();
  const enTexto = mod ? marcaEnTexto(mod) : null;
  if (enTexto && enTexto.resto && (!m || m === enTexto.marca)) { m = enTexto.marca; mod = enTexto.resto; }
  if (mod && !ver) {
    const sep = separarModelo(m, mod);
    if (sep.conocido && sep.version) { mod = sep.modelo; ver = sep.version; }
  }
  return { marca: m, modelo: mod, version: ver };
}
