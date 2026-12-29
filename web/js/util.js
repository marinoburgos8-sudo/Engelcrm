// Utilidades generales (formato argentino, DOM, avisos).

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Solo deja pasar direcciones web normales (http/https). Un link "javascript:..."
// cargado a proposito podria ejecutar codigo al tocarlo: se descarta.
export function urlSegura(u) {
  try {
    const url = new URL(String(u || '').trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch { return ''; }
}

// "Chrome en Windows", "Safari en iPhone"... a partir del navegador que se registro
export function dispositivo(ua = '') {
  if (!ua) return 'Dispositivo desconocido';
  const so = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'celular Android' : 'tablet Android')
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
  const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox'
    : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /node|curl|python|Go-http|okhttp|axios|Postman/i.test(ua) ? 'un programa (no un navegador)' : 'Navegador';
  return so ? `${nav} en ${so}` : nav;
}

export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
}

export function debounce(fn, ms) {
  let t;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  d.ya = (...a) => { clearTimeout(t); fn(...a); };
  return d;
}

// Fechas: la base guarda 'aaaa-mm-dd'; se muestra dd/mm/aaaa.
// Todo se calcula con la hora de Argentina, aunque el equipo tenga otra zona horaria configurada.
export const ZONA = 'America/Argentina/Buenos_Aires';
const fmtDiaAR = new Intl.DateTimeFormat('en-US', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
const partesAR = ts => Object.fromEntries(fmtDiaAR.formatToParts(new Date(ts)).map(p => [p.type, p.value]));
// Dia (aaaa-mm-dd) en Argentina de un momento (fecha con hora de la base, o ahora)
export function diaLocal(ts = Date.now()) {
  const p = partesAR(ts);
  return `${p.year}-${p.month}-${p.day}`;
}
export const hoy = () => diaLocal();
// Hora (0 a 23) en Argentina
export const horaArgentina = (ts = Date.now()) => Number(partesAR(ts).hour) % 24;
// Las cuentas de dias se hacen sobre el calendario (sin horas), asi no las afectan los cambios de horario
const enUTC = iso => { const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number); return Date.UTC(a, m - 1, d); };
const isoDeUTC = ms => new Date(ms).toISOString().slice(0, 10);
export const sumarDias = (iso, n) => isoDeUTC(enUTC(iso) + n * 86400000);
// Dias de "a" a "b" (aaaa-mm-dd)
export const diasEntre = (a, b) => Math.round((enUTC(b) - enUTC(a)) / 86400000);
export function diasHasta(iso) {
  if (!iso) return null;
  return diasEntre(hoy(), iso);
}
// 0 = domingo ... 6 = sabado
export const diaSemana = iso => new Date(enUTC(iso)).getUTCDay();
// Feriados nacionales (Ley 27.399): los fijos, los que dependen de la Pascua y los trasladables, que si caen
// martes o miercoles pasan al lunes anterior y si caen jueves o viernes al lunes siguiente. Sin dias puente.
const FIJOS = ['01-01', '03-24', '04-02', '05-01', '05-25', '06-20', '07-09', '12-08', '12-25'];
const TRASLADABLES = ['06-17', '08-17', '10-12', '11-20'];
const feriadosDe = new Map();
function feriados(anio) {
  if (!feriadosDe.has(anio)) {
    const a = anio % 19; const b = Math.floor(anio / 100); const c = anio % 100;
    const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
    const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
    const pascua = `${anio}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
    feriadosDe.set(anio, new Set([...FIJOS.map(d => `${anio}-${d}`), ...[-48, -47, -2].map(d => sumarDias(pascua, d)),
      ...TRASLADABLES.map(d => { const f = `${anio}-${d}`; return sumarDias(f, { 2: -1, 3: -2, 4: 4, 5: 3 }[diaSemana(f)] || 0); })]));
  }
  return feriadosDe.get(anio);
}
export const esHabil = iso => ![0, 6].includes(diaSemana(iso)) && !feriados(Number(iso.slice(0, 4))).has(iso);
// El primer dia habil despues de esa fecha
export function proximoHabil(iso) {
  let d = sumarDias(iso, 1);
  while (!esHabil(d)) d = sumarDias(d, 1);
  return d;
}
export function fmtFecha(iso) {
  if (!iso) return '';
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
// "sábado 3 de enero de 2027 · en 30 días"
export function fechaLarga(iso, conDistancia = true) {
  if (!iso) return '';
  const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  let t = `${DIAS_SEMANA[diaSemana(iso)]} ${d} de ${MESES[m - 1]} de ${a}`;
  if (conDistancia) {
    const n = diasHasta(iso);
    t += ' · ' + (n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n > 0 ? `en ${n} días` : `hace ${-n} días`);
  }
  return t;
}
// Lee lo que escribe la persona: 3/1/2027, 03-01-27, 3.1, 03012027. Devuelve 'aaaa-mm-dd', null (vacio) o undefined (no se entiende)
export function leerFecha(texto) {
  const s = String(texto || '').trim();
  if (!s) return null;
  let d, m, a;
  const p = s.match(/^(\d{1,2})\s*[/.\-\s]\s*(\d{1,2})(?:\s*[/.\-\s]\s*(\d{2}|\d{4}))?$/);
  if (p) [, d, m, a] = p;
  else if (/^\d{8}$/.test(s)) [d, m, a] = [s.slice(0, 2), s.slice(2, 4), s.slice(4)];
  else if (/^\d{4}-\d{2}-\d{2}$/.test(s)) [a, m, d] = s.split('-');
  else return undefined;
  d = Number(d); m = Number(m);
  a = a === undefined ? Number(hoy().slice(0, 4)) : Number(a) < 100 ? 2000 + Number(a) : Number(a);
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d || a < 1950 || a > 2100) return undefined;
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
export function fmtFechaHora(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleString('es-AR', { timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

export function fmtNum(n) {
  if (n === null || n === undefined || n === '') return '';
  return Number(n).toLocaleString('es-AR', { maximumFractionDigits: 0 });
}
export function fmtPlata(n, moneda = 'ARS') {
  if (n === null || n === undefined || n === '') return '';
  return (moneda === 'USD' ? 'US$ ' : '$ ') + fmtNum(n);
}
export function fmtKm(n) {
  if (n === null || n === undefined || n === '') return '';
  return `${fmtNum(n)} km`;
}
// Lee "1.234.567" o "1234567" como numero
export function leerNum(s) {
  if (s === null || s === undefined) return null;
  const limpio = String(s).replace(/[^\d]/g, '');
  return limpio === '' ? null : Number(limpio);
}

// Patentes argentinas: ABC123 (vieja), AB123CD (Mercosur), motos 123ABC y A123BCD
export function normDominio(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
export function dominioValido(d) {
  return /^([A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2}|\d{3}[A-Z]{3}|[A-Z]\d{3}[A-Z]{3})$/.test(normDominio(d));
}
// La patente se muestra toda junta, sin espacios: AB123CD / ABC123
export function fmtDominio(d) {
  return normDominio(d);
}

export function normTexto(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

// WhatsApp: arma el link wa.me con numero argentino
export function telWhatsApp(tel) {
  let d = String(tel || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('54')) {
    d = d.slice(2);
    if (d.startsWith('9')) d = d.slice(1);
  }
  if (d.startsWith('0')) d = d.slice(1);
  d = d.replace(/^(\d{2,4})15(\d{6,8})$/, '$1$2'); // 011 15 1234-5678 -> 11 1234 5678
  return '549' + d;
}
export function linkWhatsApp(tel, texto = '') {
  const n = telWhatsApp(tel);
  const t = texto ? `?text=${encodeURIComponent(texto)}` : '';
  return n ? `https://wa.me/${n}${t}` : `https://wa.me/${t}`;
}

export async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = texto;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* nada */ }
    ta.remove();
    return ok;
  }
}

// Avisos flotantes
// boton: { texto, hacer } para poder deshacer lo que se acaba de tocar
export function aviso(msg, tipo = 'ok', ms = 3500, boton = null) {
  let cont = document.getElementById('avisos');
  if (!cont) {
    cont = document.createElement('div');
    cont.id = 'avisos';
    document.body.appendChild(cont);
  }
  const el = document.createElement('div');
  el.className = `aviso aviso-${tipo}`;
  el.setAttribute('role', 'status');
  el.textContent = msg;
  if (boton) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'aviso-boton', textContent: boton.texto });
    b.onclick = () => { el.remove(); boton.hacer(); };
    el.appendChild(b);
  }
  cont.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// Dialogo simple con formulario. campos: [{nombre, etiqueta, tipo, valor, opciones, requerido, ayuda}]
export function dialogo({ titulo, campos = [], aceptar = 'Aceptar', html = '', alAbrir = null }) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'dialogo';
    d.innerHTML = `<form method="dialog">
      <h2>${esc(titulo)}</h2>
      ${html}
      ${campos.map(c => campoHTML(c)).join('')}
      <div class="botones">
        <button type="button" class="btn" value="cancelar">Cancelar</button>
        <button type="submit" class="btn btn-primario" value="ok">${esc(aceptar)}</button>
      </div>
    </form>`;
    document.body.appendChild(d);
    const form = d.querySelector('form');
    d.querySelector('[value=cancelar]').onclick = () => { d.close(); };
    form.onsubmit = e => {
      e.preventDefault();
      const datos = {};
      for (const c of campos) {
        const el = form.elements[c.nombre];
        datos[c.nombre] = c.tipo === 'checkbox' ? el.checked : el.value.trim();
      }
      d.dataset.ok = '1';
      d.close();
      resolve(datos);
    };
    d.addEventListener('close', () => {
      if (!d.dataset.ok) resolve(null);
      d.remove();
    });
    d.showModal();
    if (alAbrir) alAbrir(form);
    const primero = form.querySelector('input,select,textarea');
    if (primero) primero.focus();
  });
}

export function confirmar(texto, aceptar = 'Sí, seguir') {
  return dialogo({ titulo: texto, aceptar }).then(r => r !== null);
}

export function campoHTML(c) {
  const id = `c-${c.nombre}-${Math.random().toString(36).slice(2, 7)}`;
  const req = c.requerido ? 'required' : '';
  const v = c.valor ?? '';
  let input;
  if (c.tipo === 'select') {
    input = `<select id="${id}" name="${c.nombre}" ${req}>${Object.entries(c.opciones).map(([k, t]) =>
      `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  } else if (c.tipo === 'textarea') {
    input = `<textarea id="${id}" name="${c.nombre}" rows="3" ${req}>${esc(v)}</textarea>`;
  } else if (c.tipo === 'checkbox') {
    return `<label class="check"><input type="checkbox" name="${c.nombre}" ${v ? 'checked' : ''}> ${esc(c.etiqueta)}</label>`;
  } else {
    input = `<input id="${id}" name="${c.nombre}" type="${c.tipo || 'text'}" value="${esc(v)}" ${req}
      ${c.autocomplete ? `autocomplete="${c.autocomplete}"` : ''} ${c.placeholder ? `placeholder="${esc(c.placeholder)}"` : ''}>`;
  }
  return `<div class="campo"><label for="${id}">${esc(c.etiqueta)}</label>${input}${c.ayuda ? `<small>${esc(c.ayuda)}</small>` : ''}</div>`;
}

// Achica fotos antes de subirlas (ahorra espacio y datos del celular)
export async function achicarImagen(file, maximo = 1600, calidad = 0.82) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  let bmp, c;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const escala = Math.min(1, maximo / Math.max(bmp.width, bmp.height));
    c = document.createElement('canvas');
    c.width = Math.round(bmp.width * escala);
    c.height = Math.round(bmp.height * escala);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close(); bmp = null; // libera la foto original enseguida (en el celular cada una ocupa decenas de MB)
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', calidad));
    if (!blob || (blob.size >= file.size && file.type === 'image/jpeg')) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  } finally {
    bmp?.close();
    if (c) { c.width = 0; c.height = 0; }
  }
}

// Corre tareas de a varias a la vez (no todas juntas, para no saturar el celular)
export async function enParalelo(items, cuantas, fn) {
  let i = 0;
  const trabajador = async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } };
  await Promise.all(Array.from({ length: Math.min(cuantas, items.length) }, trabajador));
}

export function nombreArchivoSeguro(n) {
  return normTexto(n).replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'archivo';
}

// Carga JSZip solo cuando hace falta
let zipProm;
export function cargarJSZip() {
  if (window.JSZip) return Promise.resolve(window.JSZip);
  zipProm ??= new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = 'vendor/jszip-3.10.1.min.js';
    s.onload = () => ok(window.JSZip);
    s.onerror = () => { zipProm = null; mal(new Error('No se pudo cargar el compresor ZIP')); };
    document.head.appendChild(s);
  });
  return zipProm;
}

export function descargarBlob(blob, nombre) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function aCSV(filas, columnas) {
  const celda = v => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const enc = columnas.map(c => celda(c[1])).join(';');
  const cuerpo = filas.map(f => columnas.map(c => celda(typeof c[0] === 'function' ? c[0](f) : f[c[0]])).join(';'));
  // BOM para que Excel abra bien los acentos; ";" porque Excel en español usa coma decimal
  return new Blob(['﻿' + [enc, ...cuerpo].join('\r\n')], { type: 'text/csv;charset=utf-8' });
}
