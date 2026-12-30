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

const numeroAR = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }); // uno solo: armarlo cada vez era lo mas lento de las listas
export function fmtNum(n) {
  const x = typeof n === 'string' ? leerNum(n, { escribiendo: true }) : n; // texto: un campo del borrador de venta
  if (x === null || x === undefined || Number.isNaN(x)) return '';
  return numeroAR.format(Number(x));
}
export function fmtPlata(n, moneda = 'ARS') {
  if (n === null || n === undefined || n === '') return '';
  return (moneda === 'USD' ? 'US$ ' : '$ ') + fmtNum(n);
}
export function fmtKm(n) {
  if (n === null || n === undefined || n === '') return '';
  return `${fmtNum(n)} km`;
}
// Lee un numero como lo escribe la gente o como viene en una planilla: "1.234.567", "15000,50", "35,600.00",
// "62000.0", "80 mil", "80k", "1,5 millones". Devuelve un entero, o null si no hay ningun numero.
// escribiendo: es un campo de la pantalla. Ahi los puntos son siempre de miles: si a "15.000" se le borra una
// cifra queda "15.00", que son 1.500 y no 15.
const MULTIPLO = [[/^(mil|k|lucas?)(?![a-z])/, 1e3], [/^(mm|millon(es)?|mill?(?!on)|palos?)(?![a-z])/, 1e6]];
export function leerNum(s, { escribiendo = false } = {}) {
  if (s === null || s === undefined) return null;
  if (typeof s === 'number') return Number.isFinite(s) ? Math.round(s) : null;
  const crudo = String(s).replace(/\u00a0/g, ' ');
  let total = null;
  let anterior = Infinity;
  for (const m of crudo.matchAll(/\d+(?:[.,]\d+|\s\d{3}(?!\d))*/g)) {
    const sigue = crudo.slice(m.index + m[0].length).replace(/^[.,]?\s*/, '');
    const veces = /^M(?![a-z])/i.test(sigue) && sigue[0] === 'M' ? 1e6 : MULTIPLO.find(([re]) => re.test(normTexto(sigue)))?.[1] || 1;
    // Lo que sigue al primer numero solo suma si es la parte menor: "1 millon 500 mil"
    if (total !== null && (veces === 1 || veces >= anterior)) break;
    total = (total || 0) + conDecimales(m[0].replace(/\s/g, ''), escribiendo && veces === 1) * veces;
    anterior = veces;
    if (veces === 1) break;
  }
  return total === null ? null : Math.round(total);
}
// "35,600.00" -> 35600; "15.000" -> 15000; "62000.0" -> 62000. El ultimo separador es decimal si atras quedan 1 o 2 cifras
function conDecimales(n, puntosDeMiles) {
  const m = n.match(/^(.*)([.,])(\d+)$/);
  if (!m) return Number(n);
  const [, antes, sep, cola] = m;
  const suelto = /^\d{4,}$/.test(antes); // "62000.000": con 4 cifras o mas sin separar, lo que sigue no son miles
  const decimal = puntosDeMiles && sep === '.' && !antes.includes(',')
    ? suelto && cola.length < 3
    : cola.length < 3 || (suelto && !puntosDeMiles);
  return decimal ? Number(`${antes.replace(/[.,]/g, '')}.${cola}`) : Number(n.replace(/[.,]/g, ''));
}
// Año de un vehiculo: "2018" o "18" (y "98" es 1998). null si esta vacio; undefined si no puede ser un año
export function leerAnio(s) {
  const n = String(s ?? '').trim().replace(/[.,]0+$/, '');
  if (!n) return null;
  const tope = Number(hoy().slice(0, 4)) + 1; // a fin de año ya se venden los del año que viene
  if (/^\d{2}$/.test(n)) return Number(n) + (Number(n) <= tope % 100 ? 2000 : 1900);
  return /^\d{4}$/.test(n) && Number(n) >= 1900 && Number(n) <= tope ? Number(n) : undefined;
}
// Que decirle a la persona si lo que escribio no puede ser un año ('' si esta bien)
export const errorAnio = s => (leerAnio(s) === undefined ? `"${String(s).trim()}" no puede ser un año. Escribilo con cuatro cifras, por ejemplo 2018.` : '');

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

// WhatsApp: arma el link wa.me con el numero argentino completo (549 + codigo de area + numero).
// En Argentina el area y el numero suman siempre 10 cifras. El area es 11, una de estas de 3 cifras o una de 4.
const AREAS_DE_3 = new Set(('220 221 223 230 236 237 249 260 261 263 264 266 280 291 294 297 298 299 336 341 342 343 345 348 351 353 358 ' +
  '362 364 370 376 379 380 381 383 385 387 388').split(' '));
const areaDe = d => (d.startsWith('11') ? '11' : d.slice(0, AREAS_DE_3.has(d.slice(0, 3)) ? 3 : 4));
// Area para los numeros anotados sin codigo ("15 2345 6789"): la del WhatsApp de la concesionaria (Ajustes)
let areaLocal = '11';
export function usarAreaDe(tel) {
  const n = numeroArgentino(String(tel || '').replace(/\D/g, ''), '');
  areaLocal = n ? areaDe(n) : '11';
}
// Las 10 cifras (area + numero, sin 0 ni 15), o '' si el numero esta incompleto
function numeroArgentino(d, area) {
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('54') && d.length > 11) d = d.slice(2);
  if (d.startsWith('9') && d.length > 10) d = d.slice(1);
  if (d.startsWith('0')) d = d.slice(1);
  // El 15 va entre el area y el numero: "0221 15 555 1111". Un "15" en otro lugar es parte del numero
  if (d.length === 12) { const n = areaDe(d).length; if (d.slice(n, n + 2) === '15') d = d.slice(0, n) + d.slice(n + 2); }
  if (d.length === 10 && /^(11|2|3)/.test(d)) return d;
  // Sin codigo de area
  const falta = 10 - area.length;
  if (area && d.length === falta + 2 && d.startsWith('15')) return area + d.slice(2);
  if (area && d.length === falta) return area + d;
  if (d.length === 10 && d.startsWith('15')) return `11${d.slice(2)}`; // numeros de 8 cifras hay solo en el area 11
  if (d.length === 8 && /^[2-7]/.test(d)) return `11${d}`;
  return '';
}
// Numero para wa.me y si parece completo. Si anotaron dos telefonos, vale el primero
export function leerTelefono(tel) {
  const texto = String(tel || '').replace(/\b(int|interno|ext)\b.*$/i, '');
  const cifras = t => t.replace(/\D/g, '');
  let parte = texto;
  if (cifras(texto).length > 13) {
    const partes = texto.split(/[/;,|\n]|\s[-–]\s|\s(?:o|y|e)\s/i).filter(t => cifras(t).length >= 6);
    parte = partes.length > 1 || cifras(partes[0] || '').length <= 13 ? partes[0] || texto : primerNumero(partes[0]);
  }
  const d = cifras(parte);
  if (!d) return { numero: '', completo: false };
  const ar = numeroArgentino(d, areaLocal);
  // De otro pais: "+598 99 123 456" o "00598 ..." (no lleva 549)
  const afuera = d.replace(/^00/, '');
  const conPais = /^[^\d+]*(\+|00)/.test(parte) && !afuera.startsWith('54');
  if (conPais && afuera.length > 10) return { numero: afuera, completo: true };
  if (ar) return { numero: `549${ar}`, completo: true };
  if (/^[4-9]/.test(afuera) && afuera.length > 10 && !afuera.startsWith('54')) return { numero: afuera, completo: true };
  return { numero: `549${d.replace(/^(00)?549?/, '').replace(/^0/, '')}`, completo: false };
}
// Dos numeros separados solo por espacios: junta grupos de cifras hasta completar el primero
function primerNumero(texto) {
  let junto = '';
  for (const g of texto.match(/\+?\d+/g) || []) {
    junto += ` ${g}`;
    if (numeroArgentino(junto.replace(/\D/g, ''), '')) return junto.trim();
  }
  return texto;
}
export const telWhatsApp = tel => leerTelefono(tel).numero;
// Buscadores: ¿estan todas las palabras, en cualquier orden? "corolla 2019" encuentra "Toyota Corolla XEI 2019".
// tel: ademas encuentra el telefono aunque este anotado de otra forma ("+54 9 11 5555-0202" y "15 5555 0202")
export function encuentra(busca, texto, tel = '') {
  const t = normTexto(texto);
  if (normTexto(busca).split(/\s+/).every(p => t.includes(p))) return true;
  const cifras = String(busca).replace(/\D/g, '');
  if (!tel || cifras.length < 4 || /[a-z]/i.test(busca)) return false;
  const b = leerTelefono(busca);
  return String(tel).replace(/\D/g, '').includes(cifras) || telWhatsApp(tel).includes(b.completo ? b.numero : cifras);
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
// validar(datos): devuelve que hay que corregir (la ventana queda abierta y lo dice) o nada si esta bien
export function dialogo({ titulo, campos = [], aceptar = 'Aceptar', cancelar = 'Cancelar', html = '', alAbrir = null, validar = null }) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'dialogo';
    d.innerHTML = `<form method="dialog">
      <h2>${esc(titulo)}</h2>
      ${html}
      ${campos.map(c => campoHTML(c)).join('')}
      <p class="error" role="alert" data-mal hidden></p>
      <div class="botones">
        <button type="button" class="btn" value="cancelar">${esc(cancelar)}</button>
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
      const mal = validar?.(datos);
      if (mal) { const p = form.querySelector('[data-mal]'); p.textContent = mal; p.hidden = false; return; }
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

export function confirmar(texto, aceptar = 'Sí, seguir', cancelar = 'Cancelar') {
  return dialogo({ titulo: texto, aceptar, cancelar }).then(r => r !== null);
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
    // Numeros como texto: el campo "number" del navegador lee "80.000" como 80
    input = `<input id="${id}" name="${c.nombre}" ${c.tipo === 'num' ? 'type="text" inputmode="numeric"' : `type="${c.tipo || 'text'}"`} value="${esc(v)}" ${req}
      ${c.autocomplete ? `autocomplete="${c.autocomplete}"` : ''} ${c.placeholder ? `placeholder="${esc(c.placeholder)}"` : ''}>`;
  }
  return `<div class="campo"><label for="${id}">${esc(c.etiqueta)}</label>${input}${c.ayuda ? `<small>${esc(c.ayuda)}</small>` : ''}</div>`;
}

// Achica fotos antes de subirlas (ahorra espacio y datos del celular).
// limpia: es para el catalogo. La foto se graba siempre de nuevo, asi no lleva adentro lo que anota el celular
// (el lugar donde se saco, la fecha y el equipo). Si no se puede, da error en lugar de subirla como vino.
export async function achicarImagen(file, maximo = 1600, calidad = 0.82, { limpia = false } = {}) {
  if (!file.type.startsWith('image/') || (file.type === 'image/gif' && !limpia)) return file;
  let bmp, c;
  try {
    bmp = await abrirImagen(file);
    const escala = Math.min(1, maximo / Math.max(bmp.width, bmp.height));
    c = document.createElement('canvas');
    c.width = Math.round(bmp.width * escala);
    c.height = Math.round(bmp.height * escala);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; // un PNG transparente quedaria con el fondo negro
    g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.(); bmp = null; // libera la foto original enseguida (en el celular cada una ocupa decenas de MB)
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', calidad));
    if (!blob) throw new Error('no se pudo leer la foto');
    if (!limpia && blob.size >= file.size && file.type === 'image/jpeg') return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch (e) {
    if (limpia) throw e;
    return file;
  } finally {
    bmp?.close?.();
    if (c) { c.width = 0; c.height = 0; }
  }
}
async function abrirImagen(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {
    // Navegadores viejos: con una imagen comun
    const img = document.createElement('img');
    const url = URL.createObjectURL(file);
    try { img.src = url; await img.decode(); return img; } finally { URL.revokeObjectURL(url); }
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

// Un texto que empieza con = + - @ Excel lo toma como una cuenta: "+54-9-11-5555" se veria como un numero cualquiera, y
// alguien podria mandar una formula escondida en su nombre. Con el apostrofo adelante queda como texto.
export function aCSV(filas, columnas) {
  const celda = v => {
    const s = v === null || v === undefined ? '' : typeof v === 'number' ? String(v) : String(v).replace(/^(?=[=+\-@\t\r])/, "'");
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const enc = columnas.map(c => celda(c[1])).join(';');
  const cuerpo = filas.map(f => columnas.map(c => celda(typeof c[0] === 'function' ? c[0](f) : f[c[0]])).join(';'));
  // BOM para que Excel abra bien los acentos; ";" porque Excel en español usa coma decimal
  return new Blob(['﻿' + [enc, ...cuerpo].join('\r\n')], { type: 'text/csv;charset=utf-8' });
}
