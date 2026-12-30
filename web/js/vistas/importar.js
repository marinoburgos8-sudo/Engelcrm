// Importar vehiculos (y ventas) desde el CRM viejo u otra planilla.
// Acepta CSV / TSV / JSON (archivo o texto pegado), detecta las columnas
// por su nombre y deja corregir la correspondencia antes de importar.
import { filas, guardar, porId, config } from '../datos.js';
import { esc, uuid, normDominio, normTexto, leerNum, leerAnio, leerFecha, fmtFecha, fmtKm, fmtPlata, diaLocal, aviso, hoy, dominioValido, nombreArchivoSeguro, confirmar } from '../util.js';
import { vehiculoPorDominio, ventaActivaDe, etiquetaHTML, esDeProveedor, estadoVehiculo } from '../negocio.js';
import { AUTOS, MOTOS, clave, marcaConocida, marcaEnTexto, marcaPorModelo, separarModelo, tipoPorModelo } from '../marcas.js';
import { monedaProbable, resumenAuto, revisarAuto } from '../revisar.js';
import { paraComparar, seParecen } from '../lista-proveedor.js';
import { icono } from '../iconos.js';
import { CODIGO_EXPORTAR } from '../exportar-viejo.js';
import { promptAvisos, DIAS_AVISO } from '../pedido-avisos.js';
import { app } from '../estado-app.js';
import { ordenarMarcaModelo, nombreDocumento, borrarAuto } from '../componentes.js';
import { explicarError } from '../db.js';
import { copiar, ZONA } from '../util.js';

// Campo del CRM nuevo -> nombres de columna que suele tener (normalizados)
const CAMPOS = [
  { c: 'dominio', e: 'Dominio (patente)', s: ['dominio', 'patente', 'placa', 'matricula', 'dominio auto'] },
  { c: 'tipo', e: 'Tipo (auto/moto)', s: ['tipo', 'tipo vehiculo', 'tipo auto', 'tipo de vehiculo'] },
  { c: 'marca', e: 'Marca', s: ['marca', 'auto marca'] },
  { c: 'modelo', e: 'Modelo', s: ['modelo', 'auto modelo', 'vehiculo', 'modelo version', 'modelo y version', 'marca y modelo', 'marca modelo'] },
  { c: 'version', e: 'Versión', s: ['version'] },
  { c: 'anio', e: 'Año', s: ['anio', 'ano', 'año', 'year', 'auto anio', 'modelo anio'] },
  { c: 'km', e: 'Kilómetros', s: ['km', 'kms', 'kilometros', 'kilometraje'] },
  { c: 'color', e: 'Color', s: ['color'] },
  { c: 'combustible', e: 'Combustible', s: ['combustible'] },
  { c: 'transmision', e: 'Transmisión', s: ['transmision', 'caja'] },
  { c: 'tenencia', e: 'Tenencia (propio/consigna)', s: ['tenencia', 'propio consigna', 'tipo de ingreso', 'tipo ingreso'] },
  { c: 'titular', e: 'Titular / consignante', s: ['titular', 'consignante', 'propietario', 'dueno', 'titular nombre', 'consignante nombre'] },
  { c: 'consignante_contacto', e: 'Contacto del consignante', s: ['consignante contacto', 'contacto consignante', 'telefono consignante', 'tel consignante'] },
  { c: 'precio', e: 'Precio', s: ['precio', 'precio venta', 'precio de venta', 'valor'] },
  { c: 'moneda', e: 'Moneda', s: ['moneda'] },
  { c: 'ingreso', e: 'Fecha de ingreso (días en stock)', s: ['ingreso', 'fecha de ingreso', 'fecha ingreso', 'fecha alta', 'alta'] },
  { c: 'notas', e: 'Notas', s: ['notas', 'observaciones', 'obs', 'comentarios', 'notas consigna'] },
  { c: 'vin', e: 'VIN / chasis (va a notas)', s: ['vin', 'chasis', 'numero de chasis', 'nro chasis'] },
  { c: 'codigo', e: 'Código de stock (va a notas)', s: ['codigo de stock', 'codigo stock', 'codigo'] },
  // Venta (opcional)
  { c: 'cliente_nombre', e: 'Venta: cliente', s: ['cliente', 'cliente nombre', 'comprador', 'nombre cliente'], venta: true },
  { c: 'cliente_contacto', e: 'Venta: contacto del cliente', s: ['cliente contacto', 'contacto cliente', 'telefono cliente', 'contacto', 'telefono', 'tel'], venta: true },
  { c: 'fecha_venta', e: 'Venta: fecha de venta', s: ['fecha venta', 'fecha', 'fecha de venta'], venta: true },
  { c: 'fecha_entrega', e: 'Venta: fecha de entrega', s: ['fecha entrega', 'fecha estimada entrega', 'entrega', 'fecha de entrega'], venta: true },
  { c: 'estado_venta', e: 'Venta: estado', s: ['estado', 'estado venta'], venta: true },
  { c: 'vendedor', e: 'Venta: vendedor (nombre)', s: ['vendedor', 'vendedor nombre'], venta: true },
];

const norm = s => normTexto(s).replace(/[_\-./]+/g, ' ').replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------------
// Lectura de CSV / TSV / JSON
// ------------------------------------------------------------------
export function leerCSV(texto) {
  const primera = texto.split(/\r?\n/)[0] || '';
  const sep = ['\t', ';', ','].sort((a, b) => primera.split(b).length - primera.split(a).length)[0];
  const filasCSV = [];
  let fila = [];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (comillas) {
      if (ch === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') comillas = false;
      else campo += ch;
    } else if (ch === '"' && campo === '') comillas = true;
    else if (ch === sep) { fila.push(campo); campo = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo); campo = '';
      if (fila.some(x => x.trim() !== '')) filasCSV.push(fila);
      fila = [];
    } else campo += ch;
  }
  fila.push(campo);
  if (fila.some(x => x.trim() !== '')) filasCSV.push(fila);
  if (filasCSV.length < 2) return { columnas: [], datos: [] };
  const columnas = filasCSV[0].map(c => c.replace(/^﻿/, '').trim());
  // Los CSV que descarga el CRM llevan un ' adelante de los textos que Excel tomaria como una cuenta ("'+54 9 11...")
  const celda = x => (x ?? '').trim().replace(/^'(?=[=+\-@\t])/, '');
  return { columnas, datos: filasCSV.slice(1).map(f => Object.fromEntries(columnas.map((c, i) => [c, celda(f[i])]))) };
}

// JSON: una lista de objetos, o un objeto con varias listas (ej. el archivo
// del CRM viejo o una copia completa). Devuelve todas las listas.
function aplanar(o, pre = '') {
  return Object.entries(o).reduce((acc, [k, v]) => {
    const clave = pre ? `${pre} ${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(acc, aplanar(v, clave));
    else if (!Array.isArray(v)) acc[clave] = v == null ? '' : String(v);
    return acc;
  }, {});
}
function leerJSON(texto) {
  const d = JSON.parse(texto);
  const listas = Array.isArray(d) ? { datos: d }
    : Object.fromEntries(Object.entries(d).filter(([, v]) => Array.isArray(v) && v.length && typeof v[0] === 'object'));
  if (!Object.keys(listas).length) throw new Error('El archivo no tiene ninguna lista de datos');
  return { listas };
}

// Une cada fila con las filas de otras listas a las que apunta (ej. venta.auto_id -> autos.id)
function unir(nombre, listas) {
  const porIdLista = {};
  for (const [n, filasL] of Object.entries(listas)) {
    if (n === nombre) continue;
    for (const f of filasL) if (f && f.id != null) (porIdLista[String(f.id)] ??= []).push([n, f]);
  }
  return listas[nombre].map(fila => {
    const plana = aplanar(fila);
    for (const [k, v] of Object.entries(fila)) {
      if (v == null || typeof v === 'object' || !/(_id|^id_|^auto$|^vehiculo$)/i.test(k)) continue;
      for (const [n, otra] of porIdLista[String(v)] || []) {
        for (const [k2, v2] of Object.entries(aplanar(otra))) {
          const clave = `${n} ${k2}`;
          if (!(clave in plana)) plana[clave] = v2;
        }
      }
    }
    return plana;
  });
}

function aTabla(datos) {
  return { columnas: [...new Set(datos.flatMap(x => Object.keys(x)))], datos };
}

// Lista sugerida: la que tiene dominio/patente y mas filas
function listaSugerida(listas) {
  const conDominio = Object.entries(listas).filter(([, v]) => Object.keys(v[0] || {}).some(k => /dominio|patente/i.test(k)));
  const pool = conDominio.length ? conDominio : Object.entries(listas);
  return pool.sort((a, b) => b[1].length - a[1].length)[0][0];
}

function leer(texto) {
  const t = texto.trim();
  if (!t) return { listas: { datos: [] } };
  if (t.startsWith('[') || t.startsWith('{')) return leerJSON(t);
  return { listas: { datos: null }, csv: leerCSV(t) };
}

export function adivinar(columnas) {
  const mapa = {};
  const usadas = new Set();
  // primero nombres exactos; despues "otra_tabla marca" -> marca
  for (const exacto of [true, false]) {
    for (const f of CAMPOS) {
      if (mapa[f.c]) continue;
      const col = columnas.find(c => !usadas.has(c) &&
        (exacto ? f.s.includes(norm(c)) : f.s.some(s => norm(c).endsWith(` ${s}`))));
      if (col) { mapa[f.c] = col; usadas.add(col); }
    }
  }
  return mapa;
}

// ------------------------------------------------------------------
// Conversion de valores
// ------------------------------------------------------------------
const MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 };
// 'aaaa-mm-dd', null (vacia) o undefined (dice algo que no puede ser una fecha: "31/02/2024")
function fecha(v) {
  const s = String(v || '').trim();
  if (!s) return null;
  const t = norm(s).match(/^(\d{1,2})\s+(?:de\s+)?([a-z]{3})[a-z]*\.?\s+(?:de\s+)?(\d{4})/); // "16 nov 2026", "16 de noviembre de 2026"
  if (t && MESES[t[2]]) return leerFecha(`${t[1]}/${MESES[t[2]]}/${t[3]}`);
  return leerFecha((s.match(/^\d{4}-\d{2}-\d{2}|^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/) || [s])[0]);
}
const tipo = v => {
  const n = norm(v);
  if (/\bmoto(cicleta)?s?\b|cuatriciclo/.test(n)) return 'moto';
  if (/pick ?up|\bpick\b/.test(n)) return 'pickup';
  if (/\bsuv\b|todo ?terreno|crossover/.test(n)) return 'suv';
  if (/furgon/.test(n)) return 'furgon'; // antes que camioneta: "Camioneta furgón"
  if (/camioneta|4x4/.test(n)) return 'camioneta';
  if (/hatch|\b[35] ?p(uertas|tas)?\b/.test(n)) return 'hatchback';
  if (/sedan|\b4 ?p(uertas|tas)?\b/.test(n)) return 'sedan';
  if (/rural|station|familiar|wagon/.test(n)) return 'rural';
  if (/monovolumen|minivan/.test(n)) return 'monovolumen';
  if (/coupe|cabrio|convertible|descapotable/.test(n)) return 'coupe';
  if (/utilitario/.test(n)) return 'utilitario';
  return 'auto';
};
const tenencia = v => (/consign/.test(norm(v)) ? 'consigna' : 'propio');
// Moneda escrita. "$" solo no alcanza: tambien se usa para los precios en dolares
const moneda = v => { const n = normTexto(v); return /u\$|\bus\b|us\$|usd|dol/.test(n) ? 'USD' : /\bars\b|\bpesos?\b/.test(n) ? 'ARS' : ''; };
const estadoVenta = v => {
  const n = norm(v);
  if (/entreg/.test(n)) return 'entregado';
  if (/cancel|anul/.test(n)) return 'cancelado';
  if (/list/.test(n)) return 'lista';
  return 'en_proceso';
};
function vendedorId(nombre) {
  const n = norm(nombre);
  if (!n) return null;
  return filas('miembros').find(m => norm(m.nombre) === n || norm(m.email).startsWith(n))?.user_id || null;
}

// ------------------------------------------------------------------
// Reconocer datos dentro de textos mezclados ("Toyota Corolla | AB123CD | 2019 · 62.000 km")
// ------------------------------------------------------------------
const RE_PATENTES = [
  /\b([A-Z]{2})[\s-]?(\d{3})[\s-]?([A-Z]{2})\b/, // Mercosur AB123CD
  /\b([A-Z])[\s-]?(\d{3})[\s-]?([A-Z]{3})\b/,    // moto nueva A123BCD
  /\b([A-Z]{3})[\s-]?(\d{3})\b/,                 // vieja ABC123
  /\b(\d{3})[\s-]?([A-Z]{3})\b/,                 // moto vieja 123ABC
];
// Palabras de 3 letras comunes en modelos que no son patentes (ej. "CVT 150")
const NO_PATENTE = /^(CVT|GNC|TDI|TSI|AUT|MAN|XEI|XLI|SEG|GLX|GTI|SRV|SRX|LTZ|ABS|HDI|CDI|TFS|XLS|XLT|GLS|GXL|RAV|TOP|SEL|VTI|EXL|LTD|DCI|JTD|MPI)$/;
// Marcas y modelos de 3 letras: "BMW 320", "GLA 200" o "XTZ 125" tampoco son patentes
const SIGLAS = new Set([...Object.values(AUTOS), ...Object.values(MOTOS)].join('|').toUpperCase().split(/[^A-Z0-9]+/).filter(p => /^[A-Z]{3}$/.test(p)));
const VERSIONES = /^(MSI|AMG|GSE|TCE|THP|HSE|CRD|TDV|CDT|GTS|GTC|SXT|STX|SVT|HEV|ABG|DSG|CAT|PTS|CIL|CAB|MTS|USD|ARS|KMS)$/;
const esSigla = p => NO_PATENTE.test(p) || VERSIONES.test(p) || SIGLAS.has(p) || marcaConocida(p);
// Patente suelta en un texto (cuando el archivo no trae columna de patente)
function patenteEnTexto(t) {
  const u = String(t || '').replace(/https?:\/\/\S+|www\.\S+/gi, ' ').toUpperCase();
  for (const re of RE_PATENTES) {
    for (const m of u.matchAll(new RegExp(re, 'g'))) {
      const partes = m.slice(1);
      if (partes.some(p => /^[A-Z]{3}$/.test(p) && esSigla(p))) continue;
      // Las patentes nuevas (AB123CD y A123BCD) por ahora empiezan todas con A: "C200 AMG" o "YB125ED" son modelos
      if (partes.length === 3 && !partes[0].startsWith('A')) continue;
      return { dominio: partes.join(''), texto: m[0] };
    }
  }
  return null;
}
function buscarPatente(t) {
  const u = String(t || '').toUpperCase();
  for (const re of RE_PATENTES) {
    const m = u.match(re);
    if (m && !NO_PATENTE.test(m[1])) {
      const d = m.slice(1).join('');
      if (dominioValido(d)) return { dominio: d, texto: m[0] };
    }
  }
  return null;
}
const NUMERO = '\\d{1,3}(?:[.,]\\d{3})+|\\d+(?:[.,]\\d{1,2})?';
const RE_KM = new RegExp(`(${NUMERO})(\\s*(?:mil|k))?\\s*(?:kms?|kil[oó]metros?)\\b\\.?`, 'i');
const RE_PRECIO = new RegExp(`(?:(U\\$S|U\\$D|USD|US\\$|\\$)\\s*(${NUMERO})(\\s*(?:mil|k|millon(?:es)?|mill[oó]n|palos)\\b)?|(${NUMERO})(\\s*(?:mil|k)\\b)?\\s*(U\\$S|U\\$D|USD|US\\$|d[oó]lares|ARS|pesos)(?![a-z]))`, 'i');
function buscarKm(t) {
  const s = String(t || '');
  const cero = s.match(/\b0\s?km\b/i);
  if (cero) return { km: 0, texto: cero[0] };
  const m = s.match(RE_KM);
  const km = m && leerNum(`${m[1]}${m[2] || ''}`);
  return km >= 1000 ? { km, texto: m[0] } : null; // "405 km" en un electrico es la autonomia
}
function buscarAnio(t) {
  for (const m of String(t || '').matchAll(/(?:^|[^\d.,])((?:19[6-9]|20[0-4])\d)(?!\d|[.,]\d|\s*km)/gi)) if (leerAnio(m[1])) return { anio: Number(m[1]), texto: m[1] };
  return null;
}
function buscarPrecio(t) {
  const m = String(t || '').match(RE_PRECIO);
  const precio = m && leerNum(m[2] ? `${m[2]}${m[3] || ''}` : `${m[4]}${m[5] || ''}`);
  return precio >= 1000 ? { precio, moneda: moneda(m[1] || m[6]), texto: m[0] } : null;
}
function buscarCombustible(t) {
  const n = norm(t);
  if (/\bdiesel\b|\btdi\b|\bhdi\b|\bcdi\b|\bdci\b/.test(n)) return 'Diésel';
  if (/\bgnc\b/.test(n)) return /\bnafta\b/.test(n) ? 'Nafta/GNC' : 'GNC';
  if (/\bhibrid/.test(n)) return 'Híbrido';
  if (/\belectric/.test(n)) return 'Eléctrico';
  if (/\bnafta\b/.test(n)) return 'Nafta';
  return '';
}
function buscarTransmision(t) {
  const n = norm(t);
  if (/\bautomatic|\bcvt\b|\bat\b|\bdsg\b|\btiptronic/.test(n)) return 'Automática';
  if (/\bmanual\b|\bmt\b/.test(n)) return 'Manual';
  return '';
}
const FECHAS = /\b\d{4}-\d{2}-\d{2}\S*|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|\b\d{1,2}\s+(?:de\s+)?(?:ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?\s+(?:de\s+)?\d{4}\b/gi;
const limpiar = s => String(s || '').replace(/\s*[|·•,;]\s*/g, ' ').replace(/\s+-\s+/g, ' ').replace(/\s+/g, ' ').trim();

const VACIO = /^(—|–|-|sin definir|sin asignar|sin datos|no informado|n\/?a|null|undefined)$/i;
// "MAMUT BOX REFRIGERADO" -> "Mamut Box Refrigerado" (las siglas cortas quedan: "KYC", "BMW")
function suavizar(s, siglas = true) {
  const t = String(s || '').trim();
  if (!t || t !== t.toUpperCase() || !/[A-ZÁÉÍÓÚÑ]{2}/.test(t)) return t;
  return t.split(' ').map(w => ((siglas && w.length <= 3) || /\d/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase())).join(' ');
}

// Columnas que no dicen como es el auto: "service a los 10.000 km" o "anticipo USD 18000" en las notas no son sus km ni su precio
const AJENAS = ['notas', 'vin', 'codigo', 'titular', 'consignante_contacto', 'ingreso', 'cliente_nombre', 'cliente_contacto', 'fecha_venta', 'fecha_entrega', 'estado_venta', 'vendedor'];

// Una fila del archivo -> { v: vehiculo, venta, supuestos: lo que el archivo no decia y se completo solo, avisos: que conviene mirar }
export function convertir(dato, mapa) {
  const val = c => {
    const x = mapa[c] ? String(dato[mapa[c]] ?? '').trim() : '';
    return VACIO.test(x) ? '' : x;
  };
  const ajenas = new Set(AJENAS.map(c => mapa[c]).filter(Boolean));
  const fila = Object.entries(dato).filter(([k]) => !ajenas.has(k)).map(([, x]) => String(x ?? '')).filter(x => !VACIO.test(x.trim())).join(' | ');
  let marca = val('marca');
  let modelo = val('modelo');
  let version = val('version');
  const quitar = texto => {
    if (!texto) return;
    const t = texto.trim();
    marca = marca.replace(t, ' ');
    modelo = modelo.replace(t, ' ');
    version = version.replace(t, ' ');
  };

  // Dominio: si el archivo trae la columna, solo de ahi (vacia = no se sabe). Si no la trae,
  // dentro del modelo/marca; si no, en toda la fila
  let dominio = normDominio(val('dominio'));
  if (!dominioValido(dominio)) {
    const p = mapa.dominio ? buscarPatente(val('dominio')) : patenteEnTexto(`${marca} | ${modelo} | ${version}`) || patenteEnTexto(fila);
    if (p) dominio = p.dominio;
    else if (!dominio) dominio = '';
  }
  const pDom = buscarPatente(`${marca} | ${modelo} | ${version}`);
  if (pDom && pDom.dominio === dominio) quitar(pDom.texto);

  // Kilometros: su columna ("62000", "62.000 km", "62 mil"); si no, "62.000 km" en cualquier lado
  const kmCol = val('km');
  let km = /\d/.test(kmCol) ? leerNum(kmCol) : null;
  const kTexto = buscarKm(`${marca} | ${modelo} | ${version}`);
  if (kTexto) quitar(kTexto.texto);
  km ??= kTexto?.km ?? buscarKm(fila)?.km ?? null;

  // Año: su columna ("2019", "19", "2019/2020"); si no, un año suelto en el modelo o en la fila
  const anioCol = val('anio');
  let anio = leerAnio(anioCol) ?? buscarAnio(anioCol)?.anio ?? null;
  // "Peugeot 2008" es el modelo, no el año
  const conMarca = marcaEnTexto(modelo);
  const esModelo2008 = separarModelo(marca || conMarca?.marca, conMarca?.resto || modelo).modelo === '2008';
  const sin2008 = t => (esModelo2008 ? t.replace('2008', ' ') : t);
  const aTexto = buscarAnio(sin2008(`${marca} | ${modelo} | ${version}`));
  if (aTexto) { anio ??= aTexto.anio; quitar(aTexto.texto); }
  anio ??= buscarAnio(sin2008(fila).replace(FECHAS, ' '))?.anio ?? null;

  // Precio: si el archivo trae la columna, solo de ahi. La moneda, la que diga; si no dice, la que corresponde a ese monto
  const precioCol = val('precio');
  const pTexto = buscarPrecio(`${marca} | ${modelo} | ${version}`);
  if (pTexto) quitar(pTexto.texto);
  const escrito = mapa.precio ? buscarPrecio(precioCol) : pTexto || buscarPrecio(fila);
  const precio = escrito?.precio ?? (/\d/.test(precioCol) ? leerNum(precioCol) : null);
  const mon = precio === null ? 'ARS' : moneda(val('moneda')) || escrito?.moneda || moneda(precioCol) || monedaProbable(precio);

  marca = suavizar(limpiar(marca));
  modelo = suavizar(limpiar(modelo), false);
  version = suavizar(limpiar(version));
  // Tipo: mira todas las columnas "tipo..." (ej. Gala tiene "AUTOMOVIL" y "PICK UP")
  const tipos = Object.entries(dato).filter(([k]) => /^tipo/.test(norm(k)) && !/ingreso|traccion/.test(norm(k))).map(([, x]) => x).join(' ');
  const tipoTxt = norm(`${val('tipo')} ${tipos}`);
  const tenenciaTxt = val('tenencia');
  const extra = [val('vin') && `VIN: ${val('vin')}`, val('codigo') && `Código de stock: ${val('codigo')}`].filter(Boolean);
  const v = {
    dominio,
    tipo: tipoTxt ? tipo(tipoTxt) : '',
    marca, modelo, version, anio, km,
    color: suavizar(val('color'), false),
    combustible: buscarCombustible(val('combustible')) || suavizar(val('combustible'), false) || buscarCombustible(fila),
    transmision: buscarTransmision(val('transmision')) || suavizar(val('transmision'), false) || buscarTransmision(fila),
    tenencia: tenenciaTxt ? tenencia(tenenciaTxt) : (val('consignante_contacto') || /consign/i.test(`${fila} ${val('notas')}`) ? 'consigna' : ''),
    titular: val('titular'), consignante_contacto: val('consignante_contacto'),
    precio, moneda: mon,
    notas: [val('notas'), ...extra].filter(Boolean).join('\n'),
  };
  const ingreso = fecha(val('ingreso'));
  if (ingreso) v.creado = `${ingreso}T12:00:00.000Z`;
  // Marca bien escrita y modelo/version separados con la lista de modelos ("Corolla XEI" -> "Corolla" + "XEI")
  Object.assign(v, ordenarMarcaModelo(v));
  // Solo el modelo ("Hilux SRX"): se sabe de que marca es
  const suya = !v.marca && marcaPorModelo(v.modelo, v.tipo || tipo(fila));
  if (suya) Object.assign(v, ordenarMarcaModelo({ ...v, marca: suya }));
  // Y el modelo como en la lista, aunque la version venga aparte: "Gla 200" + "Urban" -> "GLA" + "200 Urban"
  const enLista = separarModelo(v.marca, v.modelo);
  if (enLista.conocido) {
    v.modelo = enLista.modelo;
    if (!clave(v.version).includes(clave(enLista.version))) v.version = `${enLista.version} ${v.version}`.trim();
  }
  // "Renault Sandero 1.6" en una sola columna: separa la marca
  if (!v.marca && v.modelo.includes(' ')) {
    const dobles = ['mercedes benz', 'land rover', 'alfa romeo', 'aston martin', 'great wall'];
    const n = norm(v.modelo);
    const doble = dobles.find(d => n.startsWith(`${d} `));
    const corte = doble ? v.modelo.split(' ').slice(0, 2).join(' ').length : v.modelo.indexOf(' ');
    v.marca = v.modelo.slice(0, corte).trim();
    v.modelo = v.modelo.slice(corte).trim();
  }
  // Lo que el archivo no dice: el tipo sale del modelo, y es propio
  const supuestos = new Set(['tipo', 'tenencia'].filter(c => !v[c]));
  if (!v.tipo) v.tipo = tipoPorModelo(v.marca, separarModelo(v.marca, v.modelo).modelo) || tipo(fila);
  if (!v.tenencia) v.tenencia = 'propio';

  const avisos = revisarAuto(v).map(a => a.texto);
  for (const [c, dice, queda] of [['ingreso', 'de ingreso', 'queda la de hoy'], ['fecha_venta', 'de venta', 'queda la de hoy'], ['fecha_entrega', 'de entrega', 'queda vacía']]) {
    if (fecha(val(c)) === undefined) avisos.push(`No se entiende la fecha ${dice} "${val(c)}": ${queda}.`);
  }
  const conVenta = ['cliente_nombre', 'fecha_venta'].some(c => val(c));
  const vendedor = vendedorId(val('vendedor'));
  const venta = conVenta ? {
    cliente_nombre: val('cliente_nombre'), cliente_contacto: val('cliente_contacto'),
    fecha_venta: fecha(val('fecha_venta')) || hoy(), fecha_entrega: fecha(val('fecha_entrega')) || null,
    estado: mapa.estado_venta ? estadoVenta(val('estado_venta')) : 'entregado',
    vendedor_id: vendedor,
    // Si no es nadie del equipo, el nombre no se pierde
    notas: `Importada del CRM anterior${val('vendedor') && !vendedor ? `. Vendedor: ${val('vendedor')}` : ''}`,
  } : null;
  return { v, venta, supuestos, avisos };
}

// Que cambia en un vehiculo que ya estaba cargado. Lo que el archivo no trae no se toca, la moneda va siempre con su
// precio y las notas del CRM no se pierden. modo: 'completar' (solo lo vacio), 'actualizar' o 'nada'
export function cambiosDe({ v, supuestos, corregir }, actual, modo) {
  const pisa = corregir || modo === 'actualizar';
  if (!pisa && modo !== 'completar') return {};
  const vacio = x => x === '' || x === null || x === undefined;
  const cambios = {};
  for (const [c, valor] of Object.entries(v)) {
    if (vacio(valor) || c === 'moneda' || supuestos.has(c) || (!pisa && !vacio(actual[c]))) continue;
    if (c === 'creado') { if (!actual.creado || diaLocal(actual.creado) !== diaLocal(valor)) cambios.creado = valor; continue; }
    if (c === 'notas' && !vacio(actual.notas)) { if (!actual.notas.includes(valor)) cambios.notas = `${actual.notas}\n${valor}`; continue; }
    if (actual[c] !== valor) cambios[c] = valor;
  }
  if (corregir) Object.assign(cambios, { marca: v.marca, modelo: v.modelo, version: v.version });
  if (v.precio !== null && (pisa || 'precio' in cambios) && actual.moneda !== v.moneda) cambios.moneda = v.moneda;
  return cambios;
}
// Una venta del archivo que ya se habia cargado (aunque despues el auto haya vuelto a entrar)
const mismaVenta = (a, b) => a.fecha_venta === b.fecha_venta || (!!norm(a.cliente_nombre) && norm(a.cliente_nombre) === norm(b.cliente_nombre));

// ------------------------------------------------------------------
// Pantalla
// ------------------------------------------------------------------
export default function importar(cont) {
  let leido = { columnas: [], datos: [] };
  let mapa = {};
  let cargarIgual = new Set(); // filas parecidas a un auto ya cargado que igual se quieren cargar
  let recien = new Set(); // autos creados con este mismo archivo

  cont.innerHTML = `
    <a class="volver" href="#/ajustes">${icono('atras')} Ajustes</a>
    <h1>Importar vehículos</h1>
    <section class="tarjeta" id="desde-avisos">
      <h2>Desde nuestros avisos de MercadoLibre y Marketplace</h2>
      <ol class="pasos">
        <li>Pegá los dos links de la concesionaria. Quedan guardados.</li>
        <li>Tocá <b>Copiar prompt</b> y pegalo en la IA que usás. Tiene que poder abrir páginas en tu navegador, con tu Facebook abierto.</li>
        <li>Con el CSV que te dé, seguí acá abajo en <b>1. Elegí el archivo o pegá los datos</b>.</li>
      </ol>
      <p class="chico">Pide solo las publicaciones de los últimos <b>${DIAS_AVISO} días</b> y pone una sola vez los autos que están en los dos sitios.</p>
      <div class="grilla">
        <div class="campo"><label for="link-ml">Link de MercadoLibre</label><input id="link-ml" type="url" data-link="avisos_ml" value="${esc(config('avisos_ml'))}" placeholder="https://…mercadolibre.com.ar/…"></div>
        <div class="campo"><label for="link-mp">Link de Marketplace</label><input id="link-mp" type="url" data-link="avisos_mp" value="${esc(config('avisos_mp'))}" placeholder="https://www.facebook.com/…"></div>
      </div>
      <div class="acciones separado"><button class="btn btn-primario" id="copiar-prompt">Copiar prompt</button></div>
      <details class="separado"><summary>Ver el prompt</summary><textarea id="prompt" rows="14" readonly aria-label="Prompt"></textarea></details>
    </section>
    <section class="tarjeta">
      <h2>Desde el CRM viejo (ej. Gala), sin poder descargar</h2>
      <ol class="pasos">
        <li>Tocá <b>Copiar código</b> (acá abajo).</li>
        <li>En otra pestaña de esta compu, abrí el CRM viejo y entrá a la <b>lista de vehículos</b>. Si deja elegir cuántos mostrar por página, poné el máximo.</li>
        <li>En esa pestaña apretá <b>F12</b> (en Mac: <b>Cmd + Option + J</b>) y elegí la pestaña <b>Console</b> (Consola).</li>
        <li>Hacé clic abajo de todo, pegá con <b>Ctrl + V</b> y apretá <b>Enter</b>. Si Chrome no te deja pegar, escribí <code>allow pasting</code> (o <code>permitir pegar</code>), Enter, y pegá de nuevo.</li>
        <li>Te pregunta si abre cada vehículo: tocá <b>Aceptar</b> y esperá sin cerrar la pestaña. Si pregunta por <b>descargar varios archivos</b>, tocá <b>Permitir</b>.</li>
        <li>Si la lista tiene más páginas: pasá a la siguiente, volvé a la consola, <b>flecha arriba</b> y <b>Enter</b>.</li>
        <li>Volvé acá: en el paso 1 elegí el <b>último</b> <code>autos-crm-viejo.tsv</code> descargado e importá. Después, en "Archivos de documentación", elegí todos los archivos de documentación descargados.</li>
      </ol>
      <p class="chico">Si no puede abrir los vehículos solo, te avisa: entonces entrá a cada vehículo y corré el código ahí (flecha arriba + Enter en cada uno).</p>
      <p class="chico">El código solo lee la tabla que ves en pantalla (como copiarla a mano); no cambia nada del CRM viejo.</p>
      <div class="acciones"><button class="btn" id="copiar-codigo">Copiar código</button></div>
    </section>
    <section class="tarjeta">
      <h2>1. Elegí el archivo o pegá los datos</h2>
      <p class="chico">Sirve un archivo <b>CSV</b> (por ejemplo, el que descarga Supabase), un <b>JSON</b> (copia completa) o datos copiados de una planilla.</p>
      <div class="acciones">
        <label class="btn">${icono('subir')} Elegir archivo<input type="file" id="archivo" accept=".csv,.tsv,.txt,.json,text/csv,application/json" hidden></label>
      </div>
      <div class="campo separado"><label for="pegar">…o pegá acá</label>
        <textarea id="pegar" rows="5" placeholder="dominio;marca;modelo;anio&#10;AB123CD;Toyota;Corolla;2019"></textarea></div>
      <p id="leido" class="chico"></p>
      <div class="campo" id="elegir-lista" hidden><label for="lista">¿Qué datos importar?</label><select id="lista"></select>
        <small>Si hay autos en stock y ventas en listas distintas, importá una y después la otra: los dominios repetidos no se duplican.</small></div>
    </section>
    <section class="tarjeta" id="paso2" hidden>
      <h2>2. Revisá qué columna corresponde a cada dato</h2>
      <p class="chico">Lo detecté solo por el nombre de las columnas. Corregí lo que haga falta; lo que quede en "—" no se importa.</p>
      <div class="grilla" id="mapa"></div>
    </section>
    <section class="tarjeta" id="paso3" hidden>
      <h2>3. Vista previa</h2>
      <div id="resumen"></div>
      <div id="raros"></div>
      <div id="parecidos"></div>
      <div class="tabla-cont"><table class="tabla" id="previa"></table></div>
      <div class="pila separado">
        <div class="campo"><label for="existentes">Si el vehículo ya está cargado</label>
          <select id="existentes">
            <option value="completar">Completar solo los datos que le faltan</option>
            <option value="actualizar">Actualizar con los datos del archivo</option>
            <option value="nada">No tocarlo</option>
          </select>
          <small>Los que se importaron antes con la patente pegada al modelo se corrigen siempre.</small></div>
        <label class="check"><input type="checkbox" id="ventas" checked> Crear también las ventas (cuando la fila tiene cliente o fecha de venta)</label>
      </div>
      <div class="acciones"><button class="btn btn-primario" id="importar">Importar</button></div>
      <p id="resultado" role="status"></p>
    </section>
    <section class="tarjeta">
      <h2>Archivos de documentación (opcional)</h2>
      <p class="chico">Elegí todos los archivos juntos (PDF o fotos). Cada uno se agrega al vehículo cuya <b>patente</b> está en el nombre del archivo
        (ej. <code>AE901ZZ - titulo.pdf</code>). Si el nombre dice título, 08, cédula, VTV, verificación, informe, multas o patentes, va a ese papel; si no, a "Otros".
        Primero importá los vehículos (pasos 1 a 3).</p>
      <div class="acciones"><label class="btn">${icono('adjunto')} Elegir archivos<input type="file" id="docs" multiple hidden></label></div>
      <div id="docs-res"></div>
    </section>
    <section class="tarjeta" id="deshacer">
      <h2>Deshacer una importación</h2>
      <p class="chico">Si importaste algo mal o incompleto, borrá acá todos los vehículos de esa carga juntos y volvé a importar.
        Los que ya están en una venta o permuta no se borran.</p>
      <div id="cargas"></div>
    </section>`;

  const $ = s => cont.querySelector(s);

  let listas = null;
  const elegirLista = nombre => {
    cargarIgual = new Set();
    recien = new Set();
    leido = aTabla(unir(nombre, listas));
    $('#leido').textContent = `Leí ${leido.datos.length} fila${leido.datos.length > 1 ? 's' : ''} de "${nombre}".`;
    mapa = adivinar(leido.columnas);
    dibujarMapa();
    previa();
  };
  $('#lista').addEventListener('change', e => elegirLista(e.target.value));

  const cargarTexto = texto => {
    cargarIgual = new Set();
    recien = new Set();
    let r;
    try {
      r = leer(texto);
    } catch (e) {
      $('#leido').innerHTML = `<span class="error">No pude leer los datos: ${esc(e.message)}</span>`;
      return;
    }
    $('#elegir-lista').hidden = true;
    if (!r.csv && r.listas && Object.values(r.listas).some(l => l && l.length)) {
      listas = r.listas;
      const nombres = Object.keys(listas);
      const sugerida = listaSugerida(listas);
      if (nombres.length > 1) {
        $('#lista').innerHTML = nombres.map(n => `<option value="${esc(n)}" ${n === sugerida ? 'selected' : ''}>${esc(n)} (${listas[n].length})</option>`).join('');
        $('#elegir-lista').hidden = false;
      }
      elegirLista(sugerida);
      return;
    }
    leido = r.csv || { columnas: [], datos: [] };
    if (!leido.datos.length) {
      $('#leido').innerHTML = '<span class="error">No encontré filas. La primera línea tiene que tener los nombres de las columnas.</span>';
      $('#paso2').hidden = $('#paso3').hidden = true;
      return;
    }
    $('#leido').textContent = `Leí ${leido.datos.length} fila${leido.datos.length > 1 ? 's' : ''} con ${leido.columnas.length} columnas.`;
    mapa = adivinar(leido.columnas);
    dibujarMapa();
    previa();
  };

  const dibujarMapa = () => {
    const opciones = ['', ...leido.columnas];
    $('#mapa').innerHTML = CAMPOS.map(f => `<div class="campo"><label>${esc(f.e)}</label>
      <select data-campo="${f.c}">${opciones.map(o => `<option value="${esc(o)}" ${mapa[f.c] === o ? 'selected' : ''}>${o ? esc(o) : '—'}</option>`).join('')}</select></div>`).join('');
    $('#paso2').hidden = false;
  };
  $('#mapa').addEventListener('change', e => {
    const s = e.target.closest('[data-campo]');
    if (!s) return;
    if (s.value) mapa[s.dataset.campo] = s.value; else delete mapa[s.dataset.campo];
    previa();
  });

  const analizar = () => {
    const rs = leerFilas();
    const cargados = filas('vehiculos').filter(v => !esDeProveedor(v)).map(paraComparar);
    const antes = [];
    rs.forEach((r, i) => {
      if (r.vacio) return;
      const auto = paraComparar(r.v);
      if (!r.existe) {
        r.parecido = cargados.find(v => seParecen(auto, v)) || null;
        r.recien = !!r.parecido && recien.has(r.parecido.id);
        r.repetido = !r.parecido && antes.some(a => seParecen(auto, a));
        r.saltear = !!(r.parecido || r.repetido) && !cargarIgual.has(i);
      }
      antes.push(auto);
    });
    return rs;
  };
  const leerFilas = () => leido.datos.map(d => {
    const r = convertir(d, mapa);
    r.existe = r.v.dominio ? vehiculoPorDominio(r.v.dominio) : null;
    // Importado antes con la patente pegada al modelo (sin dominio): se corrige
    if (!r.existe && r.v.dominio) {
      r.existe = filas('vehiculos').find(x => !x.dominio && normDominio(`${x.marca} ${x.modelo} ${x.version}`).includes(r.v.dominio)) || null;
      r.corregir = !!r.existe;
    }
    r.vacio = !r.v.dominio && !r.v.marca && !r.v.modelo;
    return r;
  });

  const previa = () => {
    const rs = analizar();
    const nuevos = rs.filter(r => !r.vacio && !r.existe && !r.saltear).length;
    const dudosos = rs.map((r, i) => ({ ...r, i })).filter(r => (r.parecido && !r.recien) || r.repetido);
    const yaImportados = rs.filter(r => r.recien).length;
    const salteados = dudosos.filter(r => r.saltear).length;
    const existen = rs.filter(r => r.existe).length;
    const vacios = rs.filter(r => r.vacio).length;
    const conVenta = rs.filter(r => !r.vacio && r.venta).length;
    const repetidos = new Set();
    let dup = 0;
    for (const r of rs) { if (r.v.dominio) { if (repetidos.has(r.v.dominio)) dup++; repetidos.add(r.v.dominio); } }
    const raros = rs.filter(r => !r.vacio && !r.recien && r.avisos.length);
    $('#resumen').innerHTML = `<ul class="lista-simple">
      <li><b>${nuevos}</b> vehículo${nuevos === 1 ? '' : 's'} nuevo${nuevos === 1 ? '' : 's'} para cargar</li>
      ${existen ? `<li><b>${existen}</b> ya existe${existen > 1 ? 'n' : ''} en el CRM (por el dominio)</li>` : ''}
      ${rs.some(r => r.corregir) ? `<li><b>${rs.filter(r => r.corregir).length}</b> importados antes con la patente en el modelo: se van a corregir</li>` : ''}
      ${yaImportados ? `<li><b>${yaImportados}</b> recién importado${yaImportados === 1 ? '' : 's'} de este archivo</li>` : ''}
      ${salteados ? `<li class="naranja"><b>${salteados}</b> sin patente para confirmar, pero ${salteados === 1 ? 'parece repetido: no se carga' : 'parecen repetidos: no se cargan'} (abajo están)</li>` : ''}
      ${conVenta ? `<li><b>${conVenta}</b> fila${conVenta === 1 ? '' : 's'} con datos de venta</li>` : ''}
      ${dup ? `<li class="naranja">${dup} dominio${dup === 1 ? '' : 's'} repetido${dup === 1 ? '' : 's'} en el archivo: se carga una sola vez</li>` : ''}
      ${vacios ? `<li class="naranja">${vacios} fila${vacios === 1 ? '' : 's'} sin dominio ni marca/modelo: se saltean</li>` : ''}
    </ul>`;
    $('#raros').innerHTML = raros.length ? `<div class="nota"><b>${raros.length === 1 ? 'Un vehículo tiene' : `${raros.length} vehículos tienen`} datos para revisar</b>
      <p class="chico">Se importan igual. Podés corregir el archivo y volver a elegirlo, o corregirlos después en <b>Vehículos</b>, eligiendo <b>Datos para revisar</b>.</p>
      <ul class="lista-simple">${raros.slice(0, 15).map(r => `<li>${esc(resumenAuto(r.v))}: ${esc(r.avisos.join(' '))}</li>`).join('')}</ul>
      ${raros.length > 15 ? `<p class="chico">…y ${raros.length - 15} más.</p>` : ''}</div>` : '';
    const datosDe = v => [v.color, fmtKm(v.km)].filter(Boolean).join(' · ');
    $('#parecidos').innerHTML = dudosos.length ? `<div class="nota"><b>Autos que parecen repetidos</b>
      <p class="chico">Coinciden en marca, modelo, año y kilómetros. Si alguno es otro auto, marcá <b>Cargar igual</b>.</p>
      <ul class="lista-simple">${dudosos.map(r => {
    const otro = r.parecido && porId('vehiculos', r.parecido.id);
    const estado = otro && estadoVehiculo(otro);
    return `<li>${esc([r.v.marca, r.v.modelo, r.v.version, r.v.anio].filter(Boolean).join(' '))} <span class="chico">${esc(datosDe(r.v))}</span><br>
        <span class="chico">${otro ? `Ya cargado${estado.clave === 'stock' ? '' : ` (${esc(estado.texto.toLowerCase())})`}: <a href="#/vehiculo/${esc(otro.id)}" target="_blank" rel="noopener">${esc([otro.marca, otro.modelo, otro.version, otro.anio, otro.dominio].filter(Boolean).join(' '))}</a> ${esc(datosDe(otro))}` : 'Está dos veces en este archivo'}</span>
        <label class="check"><input type="checkbox" data-igual="${r.i}" ${r.saltear ? '' : 'checked'}> Cargar igual</label></li>`;
  }).join('')}</ul></div>` : '';
    const cols = ['dominio', 'marca', 'modelo', 'anio', 'km', 'precio', 'combustible', 'tenencia'];
    $('#previa').innerHTML = `<thead><tr><th></th>${cols.map(c => `<th>${esc(CAMPOS.find(f => f.c === c).e)}</th>`).join('')}<th>Venta</th></tr></thead>
      <tbody>${rs.slice(0, 8).map(r => `<tr>
        <td>${r.vacio ? '<span class="naranja">se saltea</span>' : r.corregir ? 'se corrige' : r.existe ? 'ya existe' : r.recien ? 'recién cargado' : r.saltear ? '<span class="naranja">parece repetido</span>' : 'nuevo'}</td>
        ${cols.map(c => `<td data-e="${esc(CAMPOS.find(f => f.c === c).e)}">${esc(({ precio: fmtPlata(r.v.precio, r.v.moneda), km: fmtKm(r.v.km) })[c] ?? r.v[c] ?? '')}</td>`).join('')}
        <td data-e="Venta">${r.venta ? esc(`${r.venta.cliente_nombre || 'sin nombre'} · ${fmtFecha(r.venta.fecha_venta)}`) : ''}</td>
      </tr>`).join('')}</tbody>`;
    $('#paso3').hidden = false;
    $('#importar').disabled = !rs.some(r => !r.vacio && !r.saltear);
  };
  $('#parecidos').addEventListener('change', e => {
    const i = e.target.dataset.igual;
    if (i === undefined) return;
    if (e.target.checked) cargarIgual.add(Number(i)); else cargarIgual.delete(Number(i));
    previa();
    $(`[data-igual="${i}"]`)?.focus();
  });

  $('#archivo').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    $('#pegar').value = '';
    let texto = await f.text();
    // Archivos de Excel en español a veces vienen en Latin-1
    if (texto.includes('�')) texto = new TextDecoder('windows-1252').decode(await f.arrayBuffer());
    cargarTexto(texto);
  });
  $('#pegar').addEventListener('input', e => cargarTexto(e.target.value));
  // Prompt de los avisos: los links se guardan solos y se ven al instante en el texto
  const link = id => $(id).value.trim();
  const verPrompt = () => { $('#prompt').value = promptAvisos(link('#link-ml'), link('#link-mp')); };
  const guardarLinks = () => {
    for (const el of cont.querySelectorAll('[data-link]')) {
      const valor = el.value.trim();
      if (valor !== config(el.dataset.link)) guardar('config', { clave: el.dataset.link, valor });
    }
  };
  $('#desde-avisos').addEventListener('input', verPrompt);
  $('#desde-avisos').addEventListener('change', guardarLinks);
  verPrompt();
  $('#copiar-prompt').onclick = async () => {
    guardarLinks();
    verPrompt();
    const falta = [['#link-ml', 'MercadoLibre'], ['#link-mp', 'Marketplace']].filter(([id]) => !link(id)).map(x => x[1]);
    if (!await copiar($('#prompt').value)) aviso('No se pudo copiar. Abrí "Ver el prompt" y copialo de ahí.', 'error');
    else aviso(falta.length ? `Prompt copiado. Falta el link de ${falta.join(' y de ')}: completalo donde dice [PEGAR LINK].` : 'Prompt copiado con los dos links. Pegalo en la IA.', 'ok', 6000);
  };
  $('#copiar-codigo').onclick = async () => {
    if (await copiar(CODIGO_EXPORTAR)) aviso('Código copiado. Ahora pegalo en la consola del CRM viejo (paso 3 y 4).', 'ok', 6000);
    else aviso('No se pudo copiar. Probá de nuevo.', 'error');
  };

  $('#importar').onclick = () => {
    const modo = $('#existentes').value;
    const conVentas = $('#ventas').checked;
    const vistos = new Set();
    let creados = 0;
    let completados = 0;
    let ventas = 0;
    let salteados = 0;
    for (const r of analizar()) {
      if (r.vacio) continue;
      if (r.saltear) { salteados++; continue; }
      if (r.v.dominio) {
        if (vistos.has(r.v.dominio)) continue;
        vistos.add(r.v.dominio);
      }
      let id;
      if (r.existe) {
        id = r.existe.id;
        const cambios = cambiosDe(r, porId('vehiculos', id), modo);
        if (Object.keys(cambios).length) { guardar('vehiculos', { id, ...cambios }); completados++; }
      } else {
        id = uuid();
        guardar('vehiculos', { id, responsable_id: app.usuario.userId, ...r.v, creado: r.v.creado || new Date().toISOString() });
        recien.add(id);
        creados++;
      }
      if (conVentas && r.venta && !ventaActivaDe(id) && !filas('ventas').some(x => x.vehiculo_id === id && mismaVenta(x, r.venta))) {
        guardar('ventas', { id: uuid(), vehiculo_id: id, ...r.venta, interesado_id: null });
        ventas++;
      }
    }
    $('#resultado').innerHTML = `<p class="nota bueno">Listo: ${creados} vehículo${creados === 1 ? '' : 's'} nuevo${creados === 1 ? '' : 's'}${completados ? `, ${completados} ya existente${completados === 1 ? '' : 's'} actualizado${completados === 1 ? '' : 's'}` : ''}${ventas ? ` y ${ventas} venta${ventas === 1 ? '' : 's'}` : ''}${salteados ? `. No se ${salteados === 1 ? 'cargó 1 que parece repetido' : `cargaron ${salteados} que parecen repetidos`}` : ''}. Se están guardando (mirá el indicador "Guardado" arriba a la derecha). <a href="#/vehiculos">Ver vehículos</a></p>`;
    aviso('Importación hecha');
    cargarIgual = new Set();
    previa();
  };
  $('#docs').addEventListener('change', async e => {
    const files = [...e.target.files];
    e.target.value = '';
    const res = $('#docs-res');
    let ok = 0;
    let repetidos = 0;
    let movidos = 0;
    const faltan = new Map(); // patente -> cantidad de archivos
    const sinPatente = [];
    const errores = [];
    const vistos = new Set();
    const huella = async blob => {
      try {
        const h = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
        return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('');
      } catch { return `tam-${blob.size}`; }
    };
    // Huella de un archivo ya subido (los viejos no la tienen guardada: se calcula una vez)
    const huellaGuardada = async x => {
      if (x.huella) return x.huella;
      try {
        const h = await huella(await app.motor.bajarArchivo('documentos', x.path));
        guardar('archivos', { id: x.id, huella: h });
        return h;
      } catch { return null; }
    };
    res.innerHTML = `<p class="chico">Revisando ${files.length} archivo${files.length === 1 ? '' : 's'}…</p>`;
    for (const [i, original] of files.entries()) {
      if (/\.(tsv|csv|json|txt)$/i.test(original.name)) continue;
      const f = await conExtension(original);
      if (!f) { sinPatente.push(`${original.name} (no es PDF ni foto)`); continue; }
      const pat = buscarPatente(f.name.replace(/[_.]/g, ' '));
      if (!pat) { sinPatente.push(f.name); continue; }
      const v = vehiculoPorDominio(pat.dominio);
      if (!v) { faltan.set(pat.dominio, (faltan.get(pat.dominio) || 0) + 1); continue; }
      // Repetidos: mismo contenido para el mismo vehiculo (en esta tanda o ya subido)
      const h = await huella(f);
      const k = `${v.id}:${h}`;
      const item = itemDeArchivo(f.name);
      if (vistos.has(k)) { repetidos++; continue; }
      vistos.add(k);
      let yaSubido = null;
      for (const x of filas('archivos').filter(y => y.vehiculo_id === v.id && Number(y.tamano) === f.size)) {
        if (await huellaGuardada(x) === h) { yaSubido = x; break; }
      }
      if (yaSubido) {
        // Ya estaba (ej. en "Otros" como "Documento 1"): si ahora se sabe el papel, se mueve ahi
        if (item !== 'otros' && yaSubido.item !== item) {
          guardar('archivos', { id: yaSubido.id, item, nombre: nombreImportado(v, item, f, pat, yaSubido.id) });
          guardar('documentos', { vehiculo_id: v.id, item, estado: 'listo' });
          movidos++;
        } else repetidos++;
        continue;
      }
      const nombre = nombreImportado(v, item, f, pat);
      const path = `${v.id}/${item}/${uuid()}-${nombreArchivoSeguro(nombre)}`;
      try {
        await app.motor.subir('documentos', path, f);
        guardar('archivos', { id: uuid(), vehiculo_id: v.id, item, nombre, path, tamano: f.size, tipo_mime: f.type, huella: h });
        if (item !== 'otros') guardar('documentos', { vehiculo_id: v.id, item, estado: 'listo' });
        ok++;
      } catch (err) {
        errores.push(`${f.name}: ${explicarError(err)}`);
      }
      res.innerHTML = `<p class="chico">Subiendo… ${i + 1} de ${files.length}</p>`;
    }
    const faltanTxt = [...faltan.keys()];
    res.innerHTML = `<p class="nota ${errores.length || faltan.size ? '' : 'bueno'}">Se subieron ${ok} archivo${ok === 1 ? '' : 's'}${movidos ? `, se ${movidos === 1 ? 'pasó' : 'pasaron'} ${movidos} al papel que corresponde` : ''}${repetidos ? ` (se saltearon ${repetidos} repetido${repetidos === 1 ? '' : 's'})` : ''}.</p>
      ${faltan.size ? `<p class="error">Estos vehículos no están cargados en el CRM nuevo: <b>${faltanTxt.map(esc).join(', ')}</b>.<br>
        Primero importá el archivo <code>autos-crm-viejo.tsv</code> (pasos 1 a 3) y esperá a que arriba diga "Guardado"; después volvé a elegir los archivos acá (los ya subidos no se repiten).</p>` : ''}
      ${sinPatente.length ? `<p class="chico naranja">Sin patente en el nombre (no sé a qué vehículo van): ${sinPatente.map(esc).join(', ')}</p>` : ''}
      ${errores.length ? `<p class="error">${errores.map(esc).join('<br>')}</p>` : ''}`;
  });

  const dibujarCargas = () => {
    const cargas = cargasRecientes();
    $('#cargas').innerHTML = cargas.length ? cargas.map((c, n) => {
      const quien = filas('miembros').find(m => m.user_id === c.por);
      const fecha = new Date(c.desde).toLocaleString('es-AR', { timeZone: ZONA, day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      return `<div class="carga">
        <div class="carga-cab">
          <div><b>${fecha}</b> · ${c.autos.length} vehículo${c.autos.length === 1 ? '' : 's'}${quien ? ` · cargó ${esc(quien.nombre || quien.email)}` : ''}
            <div class="chico">${esc(c.autos.slice(0, 3).map(v => [v.marca, v.modelo, v.anio].filter(Boolean).join(' ')).join(', '))}${c.autos.length > 3 ? '…' : ''}</div>
            ${c.trabados ? `<div class="chico">${c.trabados === 1 ? '1 está' : `${c.trabados} están`} en una venta o permuta y no se borra${c.trabados === 1 ? '' : 'n'}.</div>` : ''}</div>
          <button class="btn btn-peligro btn-chico" data-deshacer="${n}" ${c.autos.length === c.trabados ? 'disabled' : ''}>Borrar esta carga</button>
        </div>
        <details><summary>Ver cuáles son</summary><ul class="lista-simple">${c.autos.map(v => `<li>${etiquetaHTML(v)}</li>`).join('')}</ul></details>
      </div>`;
    }).join('') : '<p class="chico">No hay cargas de varios vehículos juntos para deshacer.</p>';
    cont.querySelectorAll('[data-deshacer]').forEach(b => b.onclick = async () => {
      const c = cargas[Number(b.dataset.deshacer)];
      const borrables = c.autos.filter(v => !enVentaOPermuta(v.id));
      if (!(await confirmar(`¿Borrar los ${borrables.length} vehículos de esta carga, con sus papeles y fotos? No se puede deshacer.`, 'Borrar'))) return;
      for (const v of borrables) borrarAuto(v);
      aviso(`Se borraron ${borrables.length} vehículos`);
      dibujarCargas();
    });
  };
  dibujarCargas();
  return { actualizar(t) { if (t === 'vehiculos') dibujarCargas(); } };
}

const enVentaOPermuta = id => filas('ventas').some(s => s.vehiculo_id === id) || filas('permutas').some(p => p.vehiculo_id === id);

// Cargas: vehiculos creados juntos (menos de 2 segundos entre uno y otro, por la misma persona).
// Una importacion los crea todos en el mismo momento. Se muestran las 5 mas recientes de 2 o mas.
function cargasRecientes() {
  const vs = filas('vehiculos').filter(v => v.creado).sort((a, b) => String(a.creado).localeCompare(String(b.creado)));
  const grupos = [];
  for (const v of vs) {
    const t = Date.parse(v.creado);
    const g = grupos.at(-1);
    if (g && t - g.hasta < 2000 && (g.por || null) === (v.creado_por || null)) { g.autos.push(v); g.hasta = t; }
    else grupos.push({ desde: t, hasta: t, por: v.creado_por || null, autos: [v] });
  }
  return grupos.filter(g => g.autos.length > 1).reverse().slice(0, 5)
    .map(g => ({ ...g, trabados: g.autos.filter(v => enVentaOPermuta(v.id)).length }));
}

// Archivos bajados sin extension (ej. "... 12 nov 2026 - Recibido"): se reconoce por
// el contenido si es PDF o foto y se le pone la extension correcta
async function conExtension(f) {
  const cab = new Uint8Array(await f.slice(0, 12).arrayBuffer());
  let ext = '';
  let tipo = '';
  if (cab[0] === 0x25 && cab[1] === 0x50 && cab[2] === 0x44 && cab[3] === 0x46) { ext = '.pdf'; tipo = 'application/pdf'; }
  else if (cab[0] === 0xFF && cab[1] === 0xD8) { ext = '.jpg'; tipo = 'image/jpeg'; }
  else if (cab[0] === 0x89 && cab[1] === 0x50) { ext = '.png'; tipo = 'image/png'; }
  else if (cab[8] === 0x57 && cab[9] === 0x45 && cab[10] === 0x42 && cab[11] === 0x50) { ext = '.webp'; tipo = 'image/webp'; }
  else if (/^image\//.test(f.type) || /\.(heic|heif|gif)$/i.test(f.name)) return f;
  else return null;
  const nombre = f.name.replace(/\.(pdf|jpe?g|png|webp)$/i, '').replace(/[\s.\-]+$/, '') + ext;
  return nombre === f.name && f.type === tipo ? f : new File([f], nombre, { type: tipo });
}

// Nombre automatico: tipo de papel + dominio. Si no se sabe el papel ("Otros"), lo que diga el nombre del archivo
function nombreImportado(v, item, f, pat, excluir = null) {
  if (item !== 'otros') return nombreDocumento(v.id, item, f.name, { excluir });
  const limpio = nombreLimpio(f.name, pat.texto, 1).replace(/\s*\([^)]*\.(pdf|jpe?g|png|webp|heic|gif)\)$/i, '').replace(/\.(pdf|jpe?g|png|webp|heic|gif)$/i, '');
  const tipo = /^Documento \d+$/.test(limpio) || !limpio.trim() ? 'Documento' : limpio.trim().replace(/^./, c => c.toUpperCase());
  return nombreDocumento(v.id, item, f.name, { tipo, excluir });
}

// Nombre prolijo para mostrar:
// "AE903ZZ - titu.pdf - Titulo o CAT - - vendedor de ejemplo, 12 nov 2026 - Recibido.pdf" -> "Titulo o CAT (titu.pdf)"
// "AE903ZZ - download (3).pdf" -> "Documento 2.pdf"
function nombreLimpio(nombre, patenteTexto, n) {
  const ext = (nombre.match(/\.(pdf|jpe?g|png|webp|heic|gif)$/i) || [''])[0];
  const sinExt = nombre.slice(0, nombre.length - ext.length).replace(patenteTexto, '').replace(/\s*\(\d+\)\s*$/, '');
  const relleno = x => !x || /^(download|descarga[r]?|ver|archivo|file|view|abrir|recibido|pendiente|aprobado|rechazado|vencido)$/i.test(x) ||
    /\b\d{1,2}\s+(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?(\s+\d{0,4})?$/i.test(x) || /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(x) ||
    /,\s*\d{1,2}\s+[a-z]{3}/i.test(x);
  const partes = sinExt.split(/\s+-\s+|\s+-$|^-\s+/).map(x => x.trim()).filter(x => !relleno(x));
  const archivo = partes.find(x => /\.(pdf|jpe?g|png|webp|heic)$/i.test(x));
  const resto = partes.filter(x => x !== archivo);
  if (!resto.length && !archivo) return `Documento ${n}${ext}`;
  if (!resto.length) return archivo;
  const tipo = resto.join(' - ');
  return archivo ? `${tipo} (${archivo})` : `${tipo}${ext}`;
}

// A que papel corresponde un archivo segun su nombre (nombres usados en Argentina)
function itemDeArchivo(nombre) {
  // sin la patente del principio ni fechas ("12 nov 2026", "08/11/2026") que confunden con el 08
  const n = norm(nombre.replace(/^\s*[A-Z0-9]{6,7}\s*-\s*/i, '')
    .replace(/\b\d{1,2}\s+(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?\s+\d{4}/gi, ' ')
    .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' '));
  if (/\b0?8\b|formulario 0?8|\bf0?8\b|\b08d\b/.test(n)) return 'f08';
  if (/titulo|\btit\b|\btitu\b|\bcat\b/.test(n)) return 'titulo';
  if (/cedula|tarjeta verde|tarjeta azul/.test(n)) return 'cedula';
  if (/\bvtv\b|\brto\b|revision tecnica|verificacion tecnica/.test(n)) return 'vtv';
  if (/verificac|policial|formulario 12|\bf ?12\b|grabado/.test(n)) return 'verificacion';
  if (/peritaje|pericia|pericial|perito/.test(n)) return 'peritaje';
  if (/multa|infracc|\bsuat\b/.test(n)) return 'multas';
  if (/informe|certificado de dominio|historial de dominio|dominio historico/.test(n)) return 'informe_dominio';
  if (/patente|rentas|arba|agip|impuesto automotor|libre deuda/.test(n)) return 'patentes';
  return 'otros';
}
