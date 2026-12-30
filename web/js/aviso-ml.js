// Lee el texto copiado de un aviso de MercadoLibre (Ctrl+A, Ctrl+C en la página del aviso)
// y saca marca, modelo, versión, año, km, precio, combustible, etc.
// NUNCA saca el dominio: los proveedores no lo publican y los números de la versión
// (caballos de fuerza, "MSI 110", "150 CV") se confundían con una patente.
import { normTexto, leerNum, hoy } from './util.js';
import { marcaEnTexto, marcaCanonica, marcaConocida } from './marcas.js';
import { reglaAntiguedad } from './pedido-avisos.js';

const RE_LINK = /https?:\/\/[^\s"'<>]*mercadoli(?:bre|vre)\.com\.ar[^\s"'<>]*/i;
const RE_ANIO_KM = /\b(19[5-9]\d|20[0-4]\d)\s*[|·•-]\s*(\d{1,3}(?:[.,]\d{3})+|\d+)\s*km\b/i;

const limpiar = s => String(s || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();

// "Etiqueta<tab>valor", "Etiqueta: valor" o la etiqueta en una línea y el valor en la siguiente
function ficha(lineas, ...etiquetas) {
  const claves = etiquetas.map(normTexto);
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    const n = normTexto(l);
    for (const k of claves) {
      if (n === k) {
        const sig = lineas.slice(i + 1).find(x => x);
        if (sig) return sig;
      }
      if (n.startsWith(`${k} `) || n.startsWith(`${k}:`)) {
        const valor = l.slice(l.length - (n.length - k.length)).replace(/^[\s:\t]+/, '').trim();
        if (valor) return valor;
      }
    }
  }
  return '';
}

function combustible(t) {
  const n = normTexto(t);
  if (!n) return '';
  if (/hibrid/.test(n)) return 'Híbrido';
  if (/electric/.test(n)) return 'Eléctrico';
  if (/nafta.*gnc|gnc.*nafta/.test(n)) return 'Nafta/GNC';
  if (/gnc/.test(n)) return 'GNC';
  if (/diesel|gasoil/.test(n)) return 'Diésel';
  if (/nafta|gasolina/.test(n)) return 'Nafta';
  return '';
}
function transmision(t) {
  const n = normTexto(t);
  if (/autom|cvt|dsg|tiptronic/.test(n)) return 'Automática';
  if (/manual|mecanic/.test(n)) return 'Manual';
  return '';
}
function carroceria(t) {
  const n = normTexto(t);
  if (!n) return '';
  if (/pick.?up/.test(n)) return 'pickup';
  if (/\bsuv\b|todo ?terreno|crossover/.test(n)) return 'suv';
  if (/hatch/.test(n)) return 'hatchback';
  if (/sedan/.test(n)) return 'sedan';
  if (/rural|station|familiar|wagon/.test(n)) return 'rural';
  if (/monovolumen|minivan/.test(n)) return 'monovolumen';
  if (/coupe|cabrio|convertible/.test(n)) return 'coupe';
  if (/furgon/.test(n)) return 'furgon';
  if (/utilitario/.test(n)) return 'utilitario';
  return '';
}

// Primer precio del aviso: "US$ 20.500", "US$\n20.500", "$ 25.000.000"
function precio(texto) {
  const t = texto.replace(/(US\$|U\$S|USD|\$)\s*\n\s*/gi, '$1 ');
  const lineas = t.split('\n');
  for (const l of lineas) {
    if (/cuota|por mes|mensual|anticipo|financ/i.test(l)) continue;
    const m = l.match(/(US\$|U\$S|USD|\$)\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,})(?![\d.,]*\s*km)/i);
    if (m) return { moneda: /\$$/.test(m[1]) && !/US|U\$S/i.test(m[1]) ? 'ARS' : 'USD', precio: leerNum(m[2]) };
  }
  return null;
}

export function leerAvisoML(texto) {
  const crudo = String(texto || '');
  const lineas = crudo.split(/\r?\n/).map(limpiar);
  const r = { link: (crudo.match(RE_LINK) || [''])[0] };

  // Año y km: "2020 | 62.000 km" (debajo del título) o la ficha técnica
  const ak = crudo.match(RE_ANIO_KM);
  const anio = leerNum(ficha(lineas, 'Año')) || (ak ? Number(ak[1]) : null);
  if (anio && anio > 1950 && anio < 2100) r.anio = anio;
  const km = ficha(lineas, 'Kilómetros', 'Kilometraje');
  if (km && /\d/.test(km)) r.km = leerNum(km.replace(/km.*/i, ''));
  else if (ak) r.km = leerNum(ak[2]);

  // Marca, modelo y versión: de la ficha; si no, del título del aviso
  const marca = ficha(lineas, 'Marca');
  const modelo = ficha(lineas, 'Modelo');
  const version = ficha(lineas, 'Versión', 'Version');
  if (marca && modelo) {
    r.marca = marcaConocida(marca) ? marcaCanonica(marca) : marca;
    r.modelo = [modelo, version].filter(Boolean).join(' ');
  } else {
    const iTitulo = ak ? lineas.findIndex(l => RE_ANIO_KM.test(l)) : -1;
    const candidatos = [iTitulo > 0 ? lineas.slice(0, iTitulo).reverse().find(l => l && !RE_LINK.test(l)) : '', ...lineas];
    const titulo = candidatos.find(l => l && !RE_LINK.test(l) && marcaEnTexto(l)?.resto) || '';
    const mt = marcaEnTexto(titulo);
    if (mt) {
      r.marca = mt.marca;
      // El año pegado al final del título no es parte de la versión
      r.modelo = mt.resto.replace(/\s+\b(19[5-9]\d|20[0-4]\d)\b\s*$/, '').trim();
    }
  }

  const p = precio(crudo);
  if (p) Object.assign(r, p);
  const comb = combustible(ficha(lineas, 'Tipo de combustible', 'Combustible'));
  if (comb) r.combustible = comb;
  const trans = transmision(ficha(lineas, 'Transmisión', 'Transmision'));
  if (trans) r.transmision = trans;
  const color = ficha(lineas, 'Color');
  if (color && color.length < 25) r.color = color;
  const tipo = carroceria(ficha(lineas, 'Tipo de carrocería', 'Tipo de carroceria', 'Carrocería'));
  if (tipo) r.tipo = tipo;
  return r; // sin dominio, a proposito
}

// ---------------------------------------------------------------------
// Lista de autos (tabla) que arma Claude a partir de los avisos de MercadoLibre.
// Acepta la tabla copiada del chat (con tabuladores), en Markdown (| a | b |), CSV o JSON.
// Las columnas de dominio/patente se ignoran siempre.
// ---------------------------------------------------------------------
// Solo se trabajan autos de proveedores por debajo de este precio (dolares)
export const TOPE_USD = 35000;

export const pedidoClaude = (dia = hoy()) => `Sacá los datos de estos avisos de MercadoLibre y armá UNA tabla con estas columnas exactas, una fila por auto:
Marca | Modelo | Versión | Año | Km | Precio | Moneda | Combustible | Transmisión | Color | Carrocería | Link
Reglas:
- Incluí SOLO los autos de menos de US$ 35.000. Si el aviso está en pesos, pasalo a dólares con la cotización del día para decidir; si da US$ 35.000 o más, dejalo afuera.
${reglaAntiguedad(dia)}
- Si un aviso no muestra la fecha, no la adivines: incluilo igual y nombralo debajo de la tabla, en una lista común (no en otra tabla). Ahí mismo decime cuántos avisos dejaste afuera por viejos.
- NO pongas dominio ni patente (no los sabemos). No confundas los caballos de fuerza (CV, HP) con nada.
- Año y Km solo con números (ej. 2020 y 62000). Precio solo el número (ej. 20500) y en Moneda "USD" o "ARS", como está en el aviso.
- Si un dato no está en el aviso, dejá la celda vacía.
- Link: el link del aviso.

Links:
`;

// true si el precio (en dolares) llega al tope. Los precios en pesos ya vienen filtrados por Claude.
export const superaTope = a => (a.moneda || 'USD') === 'USD' && Number(a.precio) >= TOPE_USD;

const COLUMNAS = {
  marca: ['marca'],
  modelo: ['modelo', 'vehiculo', 'auto', 'titulo'],
  version: ['version'],
  anio: ['ano', 'anio', 'año', 'year'],
  km: ['km', 'kms', 'kilometros', 'kilometraje'],
  precio: ['precio', 'precio publicado', 'valor', 'precio de venta'],
  moneda: ['moneda'],
  combustible: ['combustible', 'tipo de combustible'],
  transmision: ['transmision', 'caja'],
  color: ['color'],
  tipo: ['carroceria', 'tipo de carroceria', 'tipo'],
  link: ['link', 'url', 'aviso', 'link del aviso', 'publicacion'],
};
const IGNORAR = /dominio|patente|placa/;

function celdas(linea, sep) {
  if (sep === '|') return linea.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(limpiar);
  const r = []; let c = ''; let q = false;
  for (let i = 0; i < linea.length; i++) {
    const ch = linea[i];
    if (q) { if (ch === '"' && linea[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { r.push(limpiar(c)); c = ''; } else c += ch;
  }
  r.push(limpiar(c));
  return r;
}

function columnaDe(titulo) {
  const n = normTexto(titulo).replace(/[*_]/g, '').trim();
  if (!n || IGNORAR.test(n)) return null;
  for (const [c, sin] of Object.entries(COLUMNAS)) if (sin.includes(n)) return c;
  return null;
}

function filaAAuto(o) {
  const a = {};
  const mt = o.marca ? null : marcaEnTexto(o.modelo || '');
  a.marca = o.marca ? (marcaConocida(o.marca) ? marcaCanonica(o.marca) : o.marca) : mt?.marca || '';
  a.modelo = [mt ? mt.resto : o.modelo, o.version].filter(Boolean).join(' ').trim();
  // Si vienen en columnas separadas, se guardan también por separado
  if (!mt && o.modelo && o.version) { a.base = o.modelo; a.version = o.version; }
  const anio = leerNum(o.anio);
  if (anio && anio > 1950 && anio < 2100) a.anio = anio;
  if (o.km && /\d/.test(o.km)) a.km = leerNum(String(o.km).replace(/km.*/i, ''));
  if (o.precio && /\d/.test(o.precio)) {
    a.precio = leerNum(String(o.precio).replace(/[^\d.,]/g, ''));
    const mon = `${o.moneda || ''} ${o.precio}`;
    a.moneda = /us|u\$s|dol|usd/i.test(mon) ? 'USD' : /ars|peso|\$/i.test(mon) ? 'ARS' : '';
  }
  const comb = combustible(o.combustible); if (comb) a.combustible = comb;
  const trans = transmision(o.transmision); if (trans) a.transmision = trans;
  if (o.color && o.color.length < 25) a.color = o.color;
  const tipo = carroceria(o.tipo); if (tipo) a.tipo = tipo;
  const link = String(o.link || '').match(RE_LINK) || String(o.link || '').match(/https?:\/\/\S+/);
  if (link) a.link = link[0];
  return a; // sin dominio, a proposito
}

export function leerListaML(texto) {
  const crudo = String(texto || '').trim();
  if (!crudo) return [];
  // JSON (lista de objetos)
  if (/^[[{]/.test(crudo)) {
    try {
      const d = JSON.parse(crudo);
      const lista = Array.isArray(d) ? d : Object.values(d).find(Array.isArray) || [d];
      return lista.map(x => {
        const o = {};
        for (const [k, v] of Object.entries(x || {})) { const c = columnaDe(k); if (c) o[c] = String(v ?? ''); }
        return filaAAuto(o);
      }).filter(a => a.marca || a.modelo);
    } catch { /* no era JSON */ }
  }
  const lineas = crudo.split(/\r?\n/).filter(l => l.trim() && !/^\s*\|?\s*:?-{2,}/.test(l));
  // Buscar la fila de títulos
  for (let i = 0; i < Math.min(lineas.length, 10); i++) {
    const l = lineas[i];
    const sep = l.includes('\t') ? '\t' : (l.match(/\|/g) || []).length >= 2 ? '|' : (l.split(';').length > l.split(',').length ? ';' : ',');
    const tit = celdas(l, sep).map(columnaDe);
    if (tit.filter(Boolean).length < 2 || !(tit.includes('marca') || tit.includes('modelo'))) continue;
    // Los comentarios de abajo de la tabla ("Dejé afuera 4 avisos...") no tienen las celdas de una fila
    const minimo = Math.max(2, Math.ceil(tit.length / 2));
    return lineas.slice(i + 1).map(f => celdas(f, sep)).filter(vals => vals.length >= minimo).map(vals => {
      const o = {};
      tit.forEach((c, k) => { if (c && vals[k] && !/^(—|–|-|n\/?a|sin dato)$/i.test(vals[k])) o[c] = vals[k]; });
      return filaAAuto(o);
    }).filter(a => a.marca || a.modelo);
  }
  // Sin tabla: el texto de un solo aviso copiado de la página
  const uno = leerAvisoML(crudo);
  return uno.marca || uno.modelo ? [uno] : [];
}
