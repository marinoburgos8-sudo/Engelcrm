// Lectura de informes de multas en PDF.
// El PDF se lee en el navegador (biblioteca pdf.js copiada en web/vendor):
// no se manda a ningun lado. Despues se buscan dominios, jurisdicciones y actas.
import { normDominio, dominioValido, normTexto, ZONA } from './util.js';

// ---------------------------------------------------------------------
// 1) Texto del PDF, renglon por renglon (con las celdas de cada renglon)
// ---------------------------------------------------------------------
let pdfjs = null;
async function cargarPdfjs() {
  // pdf.js usa Promise.withResolvers, que los iPhone con iOS anterior a 17.4 no tienen
  if (typeof Promise.withResolvers !== 'function') {
    Promise.withResolvers = function () {
      let resolve, reject;
      const promise = new this((a, b) => { resolve = a; reject = b; });
      return { promise, resolve, reject };
    };
  }
  if (pdfjs) return pdfjs;
  // Sin "worker" aparte (la politica de seguridad no los permite): se procesa en la misma pagina
  globalThis.pdfjsWorker ??= await import('../vendor/pdfjs-worker-4.10.38.min.js');
  pdfjs = await import('../vendor/pdfjs-4.10.38.min.js');
  return pdfjs;
}

export async function textoPDF(datos) {
  const lib = await cargarPdfjs();
  const buf = datos instanceof ArrayBuffer ? datos : await datos.arrayBuffer();
  const doc = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
  const lineas = [];
  try {
    for (let n = 1; n <= Math.min(doc.numPages, 60); n++) {
      const pag = await doc.getPage(n);
      const tc = await pag.getTextContent();
      lineas.push(...armarLineas(tc.items.filter(i => i.str && i.str.trim())));
    }
  } finally { doc.destroy(); }
  return lineas;
}

// Junta los pedacitos de texto que estan a la misma altura; si hay un hueco grande, es otra celda
function armarLineas(items) {
  const filas = [];
  for (const it of items) {
    const x = it.transform[4], y = it.transform[5], alto = Math.abs(it.transform[3]) || 10;
    let f = filas.find(r => Math.abs(r.y - y) <= Math.max(2, alto * 0.4));
    if (!f) filas.push(f = { y, alto, items: [] });
    f.items.push({ x, fin: x + (it.width || it.str.length * alto * 0.5), t: it.str });
  }
  filas.sort((a, b) => b.y - a.y);
  return filas.map(f => {
    f.items.sort((a, b) => a.x - b.x);
    const celdas = [];
    for (const it of f.items) {
      const ult = celdas[celdas.length - 1];
      if (ult && it.x - ult.fin < f.alto * 1.2) { ult.t += (it.x - ult.fin > f.alto * 0.15 ? ' ' : '') + it.t; ult.fin = it.fin; } else celdas.push({ ...it });
    }
    for (const c of celdas) c.t = c.t.replace(/\s+/g, ' ').trim();
    return { texto: celdas.map(c => c.t).join('  '), celdas };
  });
}

// ---------------------------------------------------------------------
// 2) Jurisdicciones conocidas
// ---------------------------------------------------------------------
const PARTIDOS_PBA = `Adolfo Alsina|Adolfo Gonzales Chaves|Alberti|Almirante Brown|Arrecifes|Avellaneda|Ayacucho|Azul|Bahía Blanca|Balcarce|Baradero|Benito Juárez|Berazategui|Berisso|Bolívar|Brandsen|Campana|Cañuelas|Capitán Sarmiento|Carlos Casares|Carlos Tejedor|Carmen de Areco|Castelli|Chacabuco|Chascomús|Chivilcoy|Colón|Coronel Dorrego|Coronel Pringles|Coronel Rosales|Coronel Suárez|Daireaux|Dolores|Ensenada|Escobar|Esteban Echeverría|Exaltación de la Cruz|Ezeiza|Florencio Varela|Florentino Ameghino|General Alvarado|General Alvear|General Arenales|General Belgrano|General Guido|General Juan Madariaga|General La Madrid|General Las Heras|General Lavalle|General Paz|General Pinto|General Pueyrredón|General Rodríguez|General San Martín|General Viamonte|General Villegas|Guaminí|Hipólito Yrigoyen|Hurlingham|Ituzaingó|José C. Paz|Junín|La Costa|La Matanza|La Plata|Lanús|Laprida|Las Flores|Leandro N. Alem|Lezama|Lincoln|Lobería|Lobos|Lomas de Zamora|Luján|Magdalena|Maipú|Malvinas Argentinas|Mar Chiquita|Marcos Paz|Mercedes|Merlo|Monte|Monte Hermoso|Moreno|Morón|Navarro|Necochea|9 de Julio|Olavarría|Patagones|Pehuajó|Pellegrini|Pergamino|Pila|Pilar|Pinamar|Presidente Perón|Puan|Punta Indio|Quilmes|Ramallo|Rauch|Rivadavia|Rojas|Roque Pérez|Saavedra|Saladillo|Salliqueló|Salto|San Andrés de Giles|San Antonio de Areco|San Cayetano|San Fernando|San Isidro|San Miguel|San Nicolás|San Pedro|San Vicente|Suipacha|Tandil|Tapalqué|Tigre|Tordillo|Tornquist|Trenque Lauquen|Tres Arroyos|Tres de Febrero|Tres Lomas|25 de Mayo|Vicente López|Villa Gesell|Villarino|Zárate`.split('|');
const PROVINCIAS = `Catamarca|Chaco|Chubut|Córdoba|Corrientes|Entre Ríos|Formosa|Jujuy|La Pampa|La Rioja|Mendoza|Misiones|Neuquén|Río Negro|Salta|San Juan|San Luis|Santa Cruz|Santa Fe|Santiago del Estero|Tierra del Fuego|Tucumán`.split('|');
export const CABA = 'Ciudad de Buenos Aires';
export const NACION = 'Nacional (ANSV)';
export const PBA = 'Provincia de Buenos Aires';
export const ARBA = 'ARBA (patentes)';
// [como puede aparecer escrito, nombre con el que se guarda]
const SINONIMOS = [
  ['Ciudad Autónoma de Buenos Aires', CABA], ['Ciudad de Buenos Aires', CABA], ['C.A.B.A.', CABA], ['CABA', CABA], ['Capital Federal', CABA],
  ['Agencia Nacional de Seguridad Vial', NACION], ['ANSV', NACION], ['Rutas Nacionales', NACION], ['Gendarmería Nacional', NACION], ['Nacional', NACION],
  ['Provincia de Buenos Aires', PBA], ['Pcia. de Buenos Aires', PBA], ['Pcia de Buenos Aires', PBA], ['Prov. de Buenos Aires', PBA], ['Prov. Buenos Aires', PBA],
  ['Mar del Plata', 'General Pueyrredón'], ['Nueve de Julio', '9 de Julio'], ['Veinticinco de Mayo', '25 de Mayo'], ['Coronel Brandsen', 'Brandsen'],
  ['Lamadrid', 'General La Madrid'], ['Madariaga', 'General Juan Madariaga'], ['Gonzales Chaves', 'Adolfo Gonzales Chaves'],
];

// Lista de [texto normalizado, nombre]: primero los mas largos (asi "General San Martin" gana a "San Martin")
function armarConocidas(extra = []) {
  const pares = [...SINONIMOS, ...PARTIDOS_PBA.map(n => [n, n]), ...PROVINCIAS.map(n => [n, n]), ...extra.filter(Boolean).map(n => [n, n])];
  const vistos = new Set();
  return pares
    .map(([a, b]) => [simple(a), b])
    .filter(([a]) => a.length > 2 && !vistos.has(a) && vistos.add(a))
    .sort((a, b) => b[0].length - a[0].length);
}
const simple = s => normTexto(s).replace(/[^a-z0-9]+/g, ' ').trim();
// Palabras que indican que el nombre es una calle o ruta, no la jurisdiccion ("Av. General Paz")
const ANTES_CALLE = /(?:^| )(av|avda|avenida|calle|ruta|rn|rp|autopista|au|acceso|colectora|pje|pasaje|bv|boulevard|esq|y)$/;

function buscarJurisdiccion(texto, conocidas) {
  // Gana la que aparece primero (en "Municipalidad de Funes (Santa Fe)" es Funes); a igual lugar, la mas larga
  const t = ` ${simple(texto)} `;
  let mejor = null;
  for (const [n, nombre] of conocidas) {
    let i = t.indexOf(` ${n} `);
    while (i >= 0 && ANTES_CALLE.test(t.slice(0, i).trimEnd())) i = t.indexOf(` ${n} `, i + 1);
    if (i >= 0 && (!mejor || i < mejor.i)) mejor = { i, nombre };
  }
  return mejor?.nombre || '';
}

// ---------------------------------------------------------------------
// 3) Analisis: dominios, jurisdicciones y actas
// ---------------------------------------------------------------------
const RX_FECHA = /\b(\d{4})-(\d{2})-(\d{2})\b|\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/;
const fechaDe = m => (m[1] ? `${m[3]}/${m[2]}/${m[1]}` : m[0]);
// Marcas de agua que se mezclan con el texto (SUAT: "Informe de deuda no valido como comprobante de pago")
const RX_MARCA_AGUA = /informe de deuda no v[aá]lido|como comprobante de pago/gi;
const RX_PLATA = /\$\s*\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\$\s*\d+(?:,\d{1,2})?|\b\d{1,3}(?:\.\d{3})+,\d{2}\b/g;
const RX_PATENTE = /\b([A-Z]{2}[\s-]?\d{3}[\s-]?[A-Z]{2}|[A-Z]{3}[\s-]?\d{3}|[A-Z][\s-]?\d{3}[\s-]?[A-Z]{3}|\d{3}[\s-]?[A-Z]{3})\b/g;
const RX_ETIQ_DOM = /(dominio|patente)\s*(?:n[°ºo.]*\s*)?:?\s*([A-Z0-9][A-Z0-9 -]{4,9})/i;
const RX_ETIQ_JUR = /(jurisdicci[oó]n|municipio|municipalidad|partido|organismo|ente emisor|juzgado|autoridad de aplicaci[oó]n|localidad)\b\s*(?:de\s+faltas\s*(?:de\s*)?)?:?\s*(.*)/i;
const RX_NO_ACTA = /emisi[oó]n|emitido|consulta|impres|generad|vigencia|vencimiento del (informe|certificado)|fecha de hoy|validez|nacimiento/i;
const RX_SIN_MULTAS = /no (registra|posee|tiene|presenta|se (encontraron|registran|hallaron)|existen|surgen)\s+(\w+\s+){0,3}(infracciones|actas|multas|deudas?|causas)|sin (infracciones|actas|multas)|libre de (infracciones|multas|deuda)/i;
const RX_CABEZA_JUR = /jurisdicci|municipio|partido|organismo|juzgado|ente/i;
const RX_CABEZA_CANT = /^(cant(idad)?\.?|actas|infracciones)$/i;

// conMotos: los formatos de moto (123ABC) solo con etiqueta, porque "120 KMH" parece una patente
const patenteDe = (s, conMotos = true) => {
  for (const m of String(s).toUpperCase().matchAll(RX_PATENTE)) {
    const d = normDominio(m[1]);
    if (dominioValido(d) && (conMotos || /^[A-Z]{2,3}\d{3}([A-Z]{2})?$/.test(d))) return d;
  }
  return '';
};

/**
 * lineas: [{ texto, celdas: [{ x, t }] }] (de textoPDF) o simplemente textos.
 * opciones.dominio: el que se usa si el PDF no dice ninguno (ej. el del nombre del archivo)
 * opciones.jurisdicciones: nombres extra conocidos (los de Ajustes y los ya cargados)
 * Devuelve { grupos: [{ dominio, jurisdiccion, cantidad, actas, total }], sinMultas, sinTexto }
 */
export function leerMultas(lineasIn, { dominio = '', jurisdicciones = [] } = {}) {
  const lineas = lineasIn.map(l => (typeof l === 'string'
    ? { texto: l, celdas: l.split(/\s{2,}|\s*\|\s*|\t/).filter(Boolean).map((t, i) => ({ x: i * 100, t })) } : l))
    .map(l => {
      const celdas = l.celdas.map(c => ({ ...c, t: c.t.replace(RX_MARCA_AGUA, ' ').replace(/\s+/g, ' ').trim() })).filter(c => c.t);
      return { texto: celdas.map(c => c.t).join('  '), celdas };
    });
  const todo = lineas.map(l => l.texto).join('\n');
  if (todo.replace(/\s/g, '').length < 20) return { grupos: [], sinMultas: false, sinTexto: true };
  const arba = leerAvisoARBA(lineas, dominio);
  if (arba) {
    // Deuda de patentes: una sola fila "ARBA (patentes)"; con deuda 0 sirve para dar por pagada la anterior
    return { arba, sinTexto: false, sinMultas: arba.total === 0,
      grupos: arba.dominio ? [{ dominio: arba.dominio, jurisdiccion: ARBA, cantidad: arba.total > 0 ? 1 : 0, actas: [], total: arba.total, arba }] : [] };
  }
  const conocidas = armarConocidas(jurisdicciones);

  // Jurisdiccion general del informe (la del encabezado, si hay)
  let jurDoc = '';
  for (const l of lineas.slice(0, 15)) { jurDoc = buscarJurisdiccion(l.texto, conocidas); if (jurDoc) break; }

  let domActual = normDominio(dominio);
  let jurActual = '';
  let colJur = null, colCant = null, colActa = null, colCod = null;
  let ignorar = false, pagadas = false, enCodigos = false, prefijoActa = '', ultima = null;
  const codigos = {};
  const grupos = new Map();
  const grupo = (d, j) => {
    const k = `${d}|${j}`;
    if (!grupos.has(k)) grupos.set(k, { dominio: d, jurisdiccion: j, actas: [], resumen: 0 });
    return grupos.get(k);
  };
  const celdaEn = (l, x) => {
    let mejor = null;
    for (const c of l.celdas) if (Math.abs(c.x - x) < 60 && (!mejor || Math.abs(c.x - x) < Math.abs(mejor.x - x))) mejor = c;
    return mejor?.t || '';
  };

  for (const l of lineas) {
    const txt = l.texto;
    if (!txt) continue;
    // Encabezado de la tabla de actas ("Fecha de Infraccion | Lugar | Hora | N° de Acta | Codigo | Importe")
    if (l.celdas.length >= 3 && l.celdas.some(c => /^fecha/i.test(c.t)) && l.celdas.some(c => /acta|importe|monto/i.test(c.t))) {
      colActa = l.celdas.find(c => /acta/i.test(c.t))?.x ?? null;
      colCod = l.celdas.find(c => /^c[oó]d/i.test(c.t))?.x ?? null;
      colJur = l.celdas.find(c => RX_CABEZA_JUR.test(c.t))?.x ?? colJur;
      ignorar = false; enCodigos = false;
      continue;
    }
    // Lista de jurisdicciones consultadas (SUAT): no son multas
    if (/jurisdicciones (no )?consultadas|jurisdicciones sin convenio/i.test(txt)) { ignorar = true; continue; }
    if (ignorar) continue;
    // Referencias de codigos ("43: violacion luz roja")
    if (/^c[oó]digos? de infracci/i.test(txt)) { enCodigos = true; continue; }
    const mc = txt.match(/^(\d{1,5})\s*:\s*(.+)$/);
    if (enCodigos && mc) { codigos[mc[1]] = mc[2].replace(/\(?no especificad[ao]\)?/i, '').trim(); continue; }
    // Estado de la seccion: las pagadas no se cuentan
    if (/^(pendientes?|impagas?|adeudadas?)$/i.test(txt.trim())) { pagadas = false; continue; }
    if (/^(pagad[ao]s?|abonad[ao]s?|canceladas?|anuladas?|prescriptas?)$/i.test(txt.trim())) { pagadas = true; continue; }
    // Numero de acta partido en dos renglones ("111111-11-" arriba y "2026" abajo)
    if (colActa != null && l.celdas.length === 1 && /^[A-Z0-9][A-Z0-9-]{0,14}$/i.test(txt.trim()) && !RX_FECHA.test(txt) && /\d/.test(txt) && !dominioValido(normDominio(txt))) {
      if (ultima && ultima.nro.endsWith('-')) { ultima.nro += txt.trim(); ultima = null; } else prefijoActa = txt.trim();
      continue;
    }
    // Dominio con etiqueta ("Dominio: AB123CD")
    const md = txt.match(RX_ETIQ_DOM);
    if (md) { const d = patenteDe(md[2]); if (d) domActual = d; }
    // Encabezado de tabla: donde estan las columnas de jurisdiccion y cantidad
    const cabJur = l.celdas.find(c => RX_CABEZA_JUR.test(c.t) && c.t.length < 30 && !/:\s*\S/.test(c.t) && !buscarJurisdiccion(c.t, conocidas));
    if (cabJur && l.celdas.length >= 2) {
      colJur = cabJur.x;
      colCant = l.celdas.find(c => RX_CABEZA_CANT.test(c.t.trim()))?.x ?? null;
      continue;
    }
    // Jurisdiccion con etiqueta ("Municipio: Pilar", "Juzgado de Faltas de Tigre")
    const mj = txt.match(RX_ETIQ_JUR);
    const enLinea = mj ? (buscarJurisdiccion(mj[2], conocidas) || buscarJurisdiccion(txt, conocidas) || limpiarNombre(mj[2])) : '';

    const fecha = txt.match(RX_FECHA);
    const plata = txt.match(RX_PLATA) || [];
    const nroCol = colActa != null ? celdaEn(l, colActa).replace(/^(acta|n[°º]|nro\.?)\s*:?/i, '').replace(/\s/g, '') : '';
    const nro = (/\d{3}/.test(nroCol) && nroCol) || (txt.match(/(?:acta|n[°º]|nro\.?|n[uú]mero)\s*:?\s*([A-Z]{0,3}-?\d[\d-]{4,})/i) || txt.match(/\b(\d{6,})\b/) || [])[1] || '';
    const esActa = fecha && !RX_NO_ACTA.test(txt) && !RX_SIN_MULTAS.test(txt) && (plata.length || nro || /acta|infracci|exceso|velocidad|sem[aá]foro|estacion|luz|cintur|celular|peaje|vtv|licencia/i.test(txt));

    if (!esActa) {
      if (enLinea) { jurActual = enLinea; pagadas = false; continue; }
      // Fila de resumen: "Pilar | 3" debajo de las columnas Jurisdiccion / Cantidad
      if (colJur != null && colCant != null) {
        const j = buscarJurisdiccion(celdaEn(l, colJur), conocidas) || limpiarNombre(celdaEn(l, colJur));
        const n = Number(celdaEn(l, colCant).replace(/\D/g, ''));
        if (j && n > 0 && n < 1000) { grupo(patenteDe(txt, false) || domActual, j).resumen += n; continue; }
      }
      // Un renglon que es solo el nombre de una jurisdiccion funciona como titulo de seccion
      const sola = buscarJurisdiccion(txt, conocidas);
      if (sola && simple(txt).length <= simple(sola).length + 25 && !RX_SIN_MULTAS.test(txt) && !/^total/i.test(txt)) { jurActual = sola; pagadas = false; enCodigos = false; }
      continue;
    }
    if (pagadas) { prefijoActa = ''; continue; }

    const dom = patenteDe(txt.replace(RX_FECHA, ' '), false) || domActual;
    // Prioridad: la que dice el renglon, la columna, el titulo de la seccion, un nombre en el renglon
    // (puede ser una calle: "Camino a las Flores"), la del encabezado
    const jur = enLinea || (colJur != null ? buscarJurisdiccion(celdaEn(l, colJur), conocidas) || limpiarNombre(celdaEn(l, colJur)) : '')
      || jurActual || buscarJurisdiccion(txt, conocidas) || jurDoc || 'Sin jurisdicción';
    const g = grupo(dom, jur);
    const nroFinal = nro || prefijoActa;
    prefijoActa = '';
    const importe = plata.length ? aNumero(plata[plata.length - 1]) : 0;
    const codigo = colCod != null ? celdaEn(l, colCod).replace(/\D/g, '') : '';
    const acta = { nro: nroFinal, fecha: fechaDe(fecha), importe, monto: importe ? fmtPesos(importe) : '', codigos: codigo ? [codigo] : [], texto: txt.slice(0, 200) };
    // Renglon repetido: se cuenta una vez. Misma acta con otro codigo: se suma a esa acta
    if (g.actas.some(a => a.texto === acta.texto)) continue;
    const misma = nroFinal && !nroFinal.endsWith('-') ? g.actas.find(a => a.nro === nroFinal) : null;
    const mismaPartida = nroFinal.endsWith('-') ? g.actas.find(a => a.nro.startsWith(nroFinal) || a.nro === nroFinal) : null;
    const ya = misma || mismaPartida;
    if (ya) {
      ya.importe += importe; ya.monto = ya.importe ? fmtPesos(ya.importe) : '';
      if (codigo && !ya.codigos.includes(codigo)) ya.codigos.push(codigo);
      ultima = ya.nro.endsWith('-') ? ya : null;
    } else { g.actas.push(acta); ultima = acta.nro.endsWith('-') ? acta : null; }
  }
  for (const g of grupos.values()) {
    for (const a of g.actas) a.detalle = a.codigos.map(c => codigos[c]).filter(Boolean).join('; ');
  }

  const lista = [...grupos.values()]
    .map(g => ({ dominio: g.dominio, jurisdiccion: g.jurisdiccion, actas: g.actas, cantidad: g.actas.length || g.resumen, total: sumar(g.actas) }))
    .filter(g => g.cantidad > 0);
  return { grupos: lista, sinMultas: !lista.length && RX_SIN_MULTAS.test(todo), sinTexto: false };
}

// "Aviso de Deudas" de ARBA (impuesto automotor de la Provincia)
const CONCEPTOS_ARBA = { A: 'Períodos adeudados', B: 'Planes de pago caducos', C: 'Multas adeudadas', D: 'Períodos adeudados (fuera de plan)',
  E: 'Otros planes de pago vigentes', F: 'Planes de pago caducos (fuera de plan)', G: 'Multas adeudadas (fuera de plan)',
  H: 'Períodos en título ejecutivo', I: 'Monto sujeto a verificación', J: 'Pagos en trámite de imputación' };
const montoArba = s => {
  const m = String(s).replace(/\*/g, '').match(/\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?/g);
  return m ? aNumero(m[m.length - 1]) : 0;
};
export function leerAvisoARBA(lineas, dominio = '') {
  const todo = lineas.map(l => l.texto).join('\n');
  if (!/aviso de deudas?/i.test(todo) || !/arba/i.test(todo) || !/total adeudado/i.test(todo)) return null;
  const ident = todo.match(/identificaci[oó]n:?\s*([A-Z0-9 -]{6,12})/i);
  const dom = (ident && patenteDe(ident[1])) || normDominio(dominio);
  const fecha = (todo.match(/actualizada al:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i) || [])[1] || '';
  const lTotal = lineas.find(l => /total adeudado/i.test(l.texto));
  const total = montoArba(lTotal.texto.replace(/\([A-J+]+\)/g, '').replace(/total adeudado:?/i, ''));
  const conceptos = [];
  for (const l of lineas) {
    const m = l.texto.match(/\(([A-J])\)\s*(.*)$/);
    if (!m || /total/i.test(l.texto)) continue;
    const monto = montoArba(m[2]);
    if (monto) conceptos.push({ letra: m[1], nombre: CONCEPTOS_ARBA[m[1]], monto });
  }
  const multas = conceptos.filter(c => c.letra === 'C' || c.letra === 'G').reduce((a, c) => a + c.monto, 0);
  return { dominio: dom, fecha, total, conceptos, multas };
}
export const fmtPesos = n => `$ ${Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const textoARBA = a => `Aviso de deuda de ARBA (patentes)${a.fecha ? ` al ${a.fecha}` : ''}: total adeudado ${fmtPesos(a.total)}${a.total ? '' : ' (sin deuda)'}.`;

const limpiarNombre = s => {
  const t = String(s || '').replace(/\s{2,}.*/, '').replace(/[:|].*$/, '').trim();
  return t.length >= 3 && t.length <= 40 && /[a-z]/i.test(t) && !/\d{3}/.test(t) ? t : '';
};
const aNumero = m => Number(m.replace(/[$\s.]/g, '').replace(',', '.')) || 0;
const sumar = actas => actas.reduce((a, x) => a + (x.importe || 0), 0);

// Texto para el campo "Detalles" de la infraccion
export function detallesDe(g, archivo, hoy = new Date()) {
  if (g.arba) {
    return [`Leído del PDF "${archivo}" el ${hoy.toLocaleDateString('es-AR', { timeZone: ZONA })}: ${textoARBA(g.arba)}`,
      ...g.arba.conceptos.map(c => `- ${c.nombre}: ${fmtPesos(c.monto)}`)].join('\n');
  }
  const renglones = g.actas.map(a => `- ${[a.nro && `Acta ${a.nro}`, a.fecha, a.monto, a.detalle].filter(Boolean).join(' · ') || a.texto}`);
  return [`Leído del PDF "${archivo}" el ${hoy.toLocaleDateString('es-AR', { timeZone: ZONA })}: ${g.cantidad} acta${g.cantidad === 1 ? '' : 's'}${g.total ? `, total ${fmtPesos(g.total)}` : ''}.`, ...renglones].join('\n');
}

// Junta lo leido con lo que ya estaba: si hay una sin resolver del mismo dominio y jurisdiccion, se actualiza
export function planCarga(grupos, existentes, archivo, hoy = new Date()) {
  const pend = i => i.estado === 'impaga' || i.estado === 'en_gestion';
  return grupos.map(g => {
    const ya = existentes.find(i => i.dominio === g.dominio && pend(i) && simple(i.municipio) === simple(g.jurisdiccion));
    const bloque = detallesDe(g, archivo, hoy);
    // Informe sin deuda (ARBA en 0): si habia una pendiente se da por pagada; si no, no hay nada que cargar
    if (!g.cantidad) {
      if (!ya) return null;
      const aMano0 = String(ya.detalles || '').split(/\n{2,}/).filter(p => p.trim() && !p.startsWith('Leído del PDF'));
      return { nuevo: false, salda: true, antes: ya.cantidad, fila: { id: ya.id, estado: 'pagada', detalles: [bloque, ...aMano0].join('\n\n') } };
    }
    if (!ya) return { nuevo: true, fila: { dominio: g.dominio, municipio: g.jurisdiccion, cantidad: g.cantidad, estado: 'impaga', responsable: '', detalles: bloque } };
    // Se reemplaza lo leido antes de un PDF; lo que se escribio a mano queda
    const aMano = String(ya.detalles || '').split(/\n{2,}/).filter(p => p.trim() && !p.startsWith('Leído del PDF'));
    return { nuevo: false, antes: ya.cantidad, fila: { id: ya.id, cantidad: g.cantidad, detalles: [bloque, ...aMano].join('\n\n') } };
  });
}

export const dominioDeNombre = nombre => patenteDe(String(nombre || '').replace(/\.pdf$/i, ''), false);
