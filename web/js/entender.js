// Entender lo que se cargó, aunque esté escrito de otra forma: qué busca una persona y qué auto es cada uno.
// La usan el cruce de clientes y autos (negocio.js) y los avisos de datos raros (revisar.js).
// No cambia nada de lo cargado: la ficha sigue mostrando lo que se escribió.
import { TIPOS, compararTipo } from './constantes.js';
import { leerAnio, normTexto } from './util.js';
import { clave, marcaCanonica, marcaConocida, marcaEnTexto, marcaParecida, marcaPorModelo, modeloParecido, parecidoSinMarca, separarModelo, soloMotos, tipoPorModelo } from './marcas.js';

const conocido = (marca, texto) => !!marca && separarModelo(marca, texto).conocido;

// Modelos con nombre de palabra comun: si la marca dice otra cosa, no alcanza para pensar que se equivocaron de marca
// ("Citroën Shine" o "Ford Express" son versiones, no un Dongfeng ni un Renault)
const NOMBRE_COMUN = new Set(('express master expert classic custom shine touring sedan cabina urban box face skin view midi wonder city note soul alto idea ' +
  'edge tipo liberty patriot continental california safari persona spider junior legend move delta king rapid racer sport cross journey traveller symbol ' +
  'fun up fit one max pro plus joy star rich ghost roma song han tang seal born cargo hunter boxer elite dakar adventure').split(' '));

// Marca y modelo como se comparan: "VW" es Volkswagen, "Toyota Hilux" en el modelo es la Hilux de Toyota, "Dodge Ram 1500" es la RAM 1500,
// un error de una letra se corrige y si la marca no es la de ese modelo (Toyota Amarok) vale la del modelo.
export function entenderMarcaModelo(marca, modelo, tipo = '') {
  const m = marcaCanonica(marca);
  const texto = String(modelo || '').trim();
  const esMarca = marcaConocida(m);
  if (m === 'Dodge' && /^ram\b/i.test(texto)) {
    const resto = texto.replace(/^ram\s*/i, '');
    return { marca: 'RAM', modelo: conocido('RAM', resto) ? resto : 'Ram' };
  }
  if (!texto) {
    if (!m || esMarca) return { marca: m, modelo: '' };
    // Escrito todo en la marca: "Toyota Hilux", "Hilux"
    const otra = marcaParecida(m);
    return otra ? { marca: otra, modelo: '' } : entenderJunto(m, tipo) || { marca: m, modelo: '' };
  }
  if (esMarca) {
    const suya = marcaPorModelo(texto);
    const bien = (!suya || suya === m) && modeloParecido(m, texto);
    if (bien) return { marca: m, modelo: bien };
    if (conocido(m, texto)) return { marca: m, modelo: texto };
    const unido = marcaEnTexto(`${marca} ${texto}`); // "Alfa" en la marca y "Romeo 147" en el modelo
    if (unido?.marca === m && unido.resto.length < texto.length) return { marca: m, modelo: unido.resto };
    // La marca del modelo es otra
    const junto = marcaEnTexto(texto);
    if (junto?.resto && junto.marca !== m && conocido(junto.marca, junto.resto)) return { marca: junto.marca, modelo: junto.resto };
    if (suya && !soloMotos(m) && !soloMotos(suya)) {
      const k = clave(separarModelo(suya, texto).modelo);
      if (k.length >= 4 && /[a-z]/.test(k) && !NOMBRE_COMUN.has(k)) return { marca: suya, modelo: texto };
    }
    return { marca: m, modelo: junto?.marca === m ? junto.resto : texto };
  }
  if (m) {
    const otra = marcaParecida(m);
    if (otra) return entenderMarcaModelo(otra, texto, tipo);
    // "Hilux" en la marca y "SRV" en el modelo, o una marca que no esta en la lista con un modelo que si
    const junto = entenderJunto(`${m} ${texto}`, tipo);
    if (junto) return junto;
    const suya = marcaPorModelo(texto, tipo);
    if (suya && !NOMBRE_COMUN.has(clave(separarModelo(suya, texto).modelo))) return { marca: suya, modelo: texto };
    return { marca: m, modelo: texto };
  }
  return entenderJunto(texto, tipo) || { marca: '', modelo: texto };
}
// Un texto con la marca adelante ("Toyota Hilux", "Toyta Hilux") o solo el modelo ("Gol Trend", "Amarock"). null si no se reconoce
function entenderJunto(texto, tipo) {
  const suya = marcaPorModelo(texto, tipo);
  const junto = marcaEnTexto(texto);
  if (junto && (!suya || !junto.resto || conocido(junto.marca, junto.resto))) return entenderMarcaModelo(junto.marca, junto.resto, tipo);
  if (suya) return { marca: suya, modelo: texto };
  const [primera, ...resto] = texto.split(/\s+/);
  const casi = resto.length ? marcaParecida(primera) : '';
  return casi && (conocido(casi, resto.join(' ')) || modeloParecido(casi, resto.join(' '))) ? entenderMarcaModelo(casi, resto.join(' '), tipo) : parecidoSinMarca(texto);
}

// ---------------------------------------------------------------------
// Lo que busca una persona
// ---------------------------------------------------------------------
// "Cualquiera", "indistinto", "-": es lo mismo que dejarlo vacio
const DA_IGUAL = /^(cualquier(a|as)?( cosa| auto| marca| modelo| color)?|indistint[oa]s?|indiferente|tod[oa]s?|vari[oa]s|no (le )?importa|(le )?da igual|a (definir|confirmar|convenir)|sin (definir|preferencia)|no sabe|ns|x{2,}|ningun[oa]?|n\/?a|[-.?*/ ]+)$/;
export const sinPreferencia = t => { const n = normTexto(t); return !n || DA_IGUAL.test(n); };
// Un tipo de vehiculo escrito como modelo: "SUV", "una camioneta", "auto chico"
const TIPO_ESCRITO = [[/^suvs?$|^todo ?terrenos?$|^crossovers?$/, 'suv'], [/^pick ?ups?$|^chatas?$/, 'pickup'], [/^camionetas?$/, 'camioneta'],
  [/^furgon(es|eta|etas)?$/, 'furgon'], [/^utilitarios?$/, 'utilitario'], [/^sedan(es)?$/, 'sedan'], [/^hatch(back)?s?$/, 'hatchback'],
  [/^(rural(es)?|familiar(es)?)$/, 'rural'], [/^(monovolumen(es)?|minivans?)$/, 'monovolumen'], [/^(coupes?|convertibles?|cabrios?|descapotables?)$/, 'coupe'],
  [/^motos?$|^motocicletas?$/, 'moto'], [/^(autos?|coches?)$/, 'auto']];
export function tipoEscrito(texto) {
  const n = normTexto(texto).replace(/-/g, ' ').replace(/\b(una?|algun[ao]?|algo|cualquier|tipo|buen[ao]?|nuev[oa]|usad[oa]|chic[oa]s?|grandes?|median[oa]s?|economic[oa]s?|barat[oa]s?|4x4|4x2)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return TIPO_ESCRITO.find(([re]) => re.test(n))?.[1] || '';
}
// Varias opciones en un mismo campo: "Hilux o Amarok", "T-Cross/Nivus", "Gol, Fiesta".
// Con "y", "e", "u" o un guion se separa solo si todas las partes se reconocen ("Model Y Long Range" es uno solo)
function partes(texto, reconoce) {
  const t = String(texto || '').replace(/\b(\d),(\d)\b/g, '$1.$2').trim();
  const cortar = re => t.split(re).map(x => x.trim()).filter(Boolean);
  const seguras = cortar(/\s*[,;/|\n]\s*|\s+(?:o|ó)\s+/i).flatMap(x => {
    const mas = x.split(/\s+(?:y|e|u|-|–)\s+/i).map(y => y.trim()).filter(Boolean);
    return mas.length > 1 && mas.every(reconoce) ? mas : [x];
  });
  return seguras.filter(x => !sinPreferencia(x));
}

const sinPlural = w => (w.length > 4 ? w.replace(/(es|s)$/, '') : w).replace(/[aeo]$/, ''); // "blanca", "blancos" y "blanco"
const TONOS = /^(clar|oscur|metalizad|perlad|perl|mic|solid|mate|satinad|brillant|o|y|u|de|con|techo)$/;
const palabrasColor = t => normTexto(t).split(/[^a-z]+/).filter(Boolean).map(sinPlural).filter(w => w && !TONOS.test(w));
// "Blanco o gris", "menos negro": que colores quiere y cuales no
function entenderColor(texto) {
  if (sinPreferencia(texto)) return null;
  const [quiere, no = ''] = normTexto(texto).split(/\b(?:menos|excepto|salvo|que no sea|no)\b/);
  const r = { quiere: sinPreferencia(quiere.trim()) ? [] : palabrasColor(quiere), no: palabrasColor(no) };
  return r.quiere.length || r.no.length ? r : null;
}
export function esDeColor(color, buscado) {
  const suyos = palabrasColor(color);
  const tiene = c => suyos.some(s => s === c || (s.length > 3 && c.length > 3 && (s.startsWith(c) || c.startsWith(s))));
  return !buscado.no.some(tiene) && (!buscado.quiere.length || buscado.quiere.some(tiene));
}
export function mismaCaja(a, b) {
  const caja = t => { const k = clave(t); return /auto|cvt|^at\d*$|dsg|tronic|secuencial|robot|powershift|dualogic|imotion|easyr/.test(k) ? 'automatica' : /manual|^mt\d*$/.test(k) ? 'manual' : k; };
  return caja(a) === caja(b);
}

// { opciones: [{ marca, modelo, tipo }], tipo, desde, hasta, km, precio, moneda, color, combustible, transmision, hay }
export function entenderBusqueda(i) {
  const opciones = [];
  const agregar = o => { if (!opciones.some(x => x.marca === o.marca && x.modelo === o.modelo && x.tipo === o.tipo)) opciones.push(o); };
  const enMarca = partes(i.b_marca, x => marcaConocida(x) || !!marcaParecida(x));
  const marcas = enMarca.filter(m => !tipoEscrito(m));
  const reconoce = x => !!marcaPorModelo(x) || !!marcaEnTexto(x) || marcas.some(m => conocido(m, x));
  const modelos = partes(i.b_modelo, reconoce);
  let desdeEscrito = null;
  for (let texto of modelos) {
    // "Modelo 2018", "2018 en adelante": es el año
    const anio = normTexto(texto).match(/^(?:modelo |del? |desde (?:el )?)?((?:19|20)\d\d)(?: (?:en|para) adelante| para arriba| o mas(?: nuevo)?)?$/)?.[1];
    if (anio && !reconoce(anio)) { if (modelos.length === 1) desdeEscrito = Number(anio); continue; }
    const tipo = marcas.some(m => conocido(m, texto)) ? '' : tipoEscrito(texto); // Nissan tuvo un modelo "Pick-Up"
    if (tipo) { for (const m of marcas.length ? marcas : ['']) agregar({ ...entenderMarcaModelo(m, '', tipo), tipo }); continue; }
    // "camioneta Hilux", "SUV Toyota"
    const [primera, ...resto] = texto.split(/\s+/);
    const adelante = resto.length && !reconoce(texto) && reconoce(resto.join(' ')) ? tipoEscrito(primera) : '';
    if (adelante) texto = resto.join(' ');
    const previa = opciones.at(-1)?.marca;
    // Con varias marcas, cada modelo va con la suya; "3 o 6" siguen siendo de la marca que ya se dijo
    const suyas = marcas.length > 1 ? marcas.filter(m => conocido(m, texto)) : marcas;
    const cuales = suyas.length ? suyas : previa && conocido(previa, texto) ? [previa] : marcas.length > 1 && !entenderMarcaModelo('', texto, i.b_tipo).marca ? marcas : [''];
    // "1.8/2.0": no son modelos
    if (modelos.length > 1 && !/[a-z]/i.test(texto) && !cuales.some(m => (m ? conocido(m, texto) : !!marcaPorModelo(texto)))) continue;
    for (const m of cuales) { const mm = entenderMarcaModelo(m, texto, i.b_tipo); agregar({ ...mm, tipo: mm.modelo ? '' : adelante }); }
  }
  if (!opciones.length && !marcas.length) for (const m of enMarca) agregar({ marca: '', modelo: '', tipo: tipoEscrito(m) });
  if (!opciones.length) for (const m of marcas) agregar({ ...entenderMarcaModelo(m, '', i.b_tipo), tipo: '' });
  for (const o of opciones) {
    // Si eligio "Auto" y busca una Kangoo, vale el modelo: el tipo se contradice y dejaria todo afuera
    const suyo = o.modelo ? tipoPorModelo(o.marca, separarModelo(o.marca, o.modelo).modelo) : i.b_tipo !== 'moto' && soloMotos(o.marca) ? 'moto' : '';
    o.sinTipo = !!o.tipo || (!!suyo && compararTipo(i.b_tipo, suyo) === 'no');
  }
  let [desde, hasta] = [leerAnio(i.b_anio_desde) || desdeEscrito, leerAnio(i.b_anio_hasta) || null];
  if (desde && hasta && desde > hasta) [desde, hasta] = [hasta, desde];
  // "Hasta 0 km" es que lo quiere sin usar (uno nuevo puede tener algunos kilometros)
  const km = i.b_km_max === null || i.b_km_max === undefined || i.b_km_max === '' ? null : Math.max(Number(i.b_km_max), 100);
  const r = {
    opciones, tipo: TIPOS[i.b_tipo] ? i.b_tipo : '', desde, hasta, km, precio: i.b_precio_max || null, moneda: i.b_moneda || 'ARS',
    color: entenderColor(i.b_color), combustible: i.b_combustible || '', transmision: i.b_transmision || '',
  };
  r.hay = !!(opciones.length || r.tipo || desde || hasta || r.km || r.precio || r.color || r.combustible || r.transmision);
  return r;
}

// Un auto (del stock o de quien vende): marca, texto (modelo y version) y año
export function entenderAuto(v) {
  const { marca, modelo } = entenderMarcaModelo(v.marca, `${v.modelo || ''} ${v.version || ''}`.trim(), v.tipo);
  return { marca, texto: modelo, anio: leerAnio(v.anio) || null };
}
