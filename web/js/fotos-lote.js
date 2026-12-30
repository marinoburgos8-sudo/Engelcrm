// Fotos de varios autos juntos: el prompt para bajarlas de los avisos y a que auto va cada carpeta.
import { nombreVehiculo } from './negocio.js';
import { fmtNum, normDominio } from './util.js';

// Codigo corto y fijo de cada auto (sale de su id): va en el nombre de la carpeta para no confundir dos autos iguales
export function codigoDe(v) {
  let h = 0x811c9dc5;
  for (const c of String(v.id)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return `engel-${h.toString(16).padStart(8, '0')}`;
}
export const carpetaDe = v => `${codigoDe(v)} ${nombreVehiculo(v).replace(/[^\p{L}\p{N} .-]+/gu, ' ').replace(/\s+/g, ' ').trim()}`.slice(0, 80).trim();

const datosDe = v => [nombreVehiculo(v), v.km == null ? '' : `${fmtNum(v.km) || 0} km`, v.color].filter(Boolean).join(', ');

export const promptFotos = (autos, ml, mp) => `Necesito bajar las fotos de los avisos de mi concesionaria para armar mi catálogo. Los avisos y las fotos son nuestros.

LINKS
MercadoLibre: ${ml || '[PEGAR LINK]'}
Marketplace: ${mp || '[PEGAR LINK]'}

AUTOS (nombre exacto de la carpeta → datos para reconocerlo)
${autos.map(v => `${carpetaDe(v)} → ${datosDe(v)}`).join('\n')}

CÓMO TRABAJAR
1. Buscá el aviso de cada auto de la lista. Tienen que coincidir marca, modelo y año, y los kilómetros y el color tienen que ser iguales o casi iguales.
2. Si no estás seguro de que sea el mismo auto, no bajes nada y anotalo. Es mejor que falten fotos a que queden en otro auto.
3. Si el auto está en los dos sitios, usá las fotos de un solo aviso: el de MercadoLibre. Si ahí no está, el de Marketplace.
4. Bajá todas las fotos del aviso, en el mismo orden y en el tamaño más grande disponible, no las miniaturas.
5. No bajes logos, publicidades, videos, fotos de autos sugeridos ni capturas de pantalla. No recortes ni edites las fotos.

CÓMO GUARDARLAS
- Una carpeta por auto, con el nombre exacto que figura en la lista. No cambies el código que empieza con "engel-": mi sistema reconoce el auto por ese código.
- Adentro, las fotos numeradas en orden: 01.jpg, 02.jpg, 03.jpg... La 01 es la portada. Sirven JPG, PNG o WEBP.
- Poné todas las carpetas en un solo archivo ZIP que se llame fotos-engel.zip. Si no podés armar un ZIP, dejá las carpetas juntas dentro de una sola carpeta.
- Si no podés crear carpetas, poné el código adelante del nombre de cada foto. Ejemplo: "${autos[0] ? codigoDe(autos[0]) : 'engel-12345678'} 01.jpg".

QUÉ ENTREGAR
1. El ZIP o la carpeta con las fotos.
2. Una lista con cada auto y cuántas fotos bajaste.
3. Los autos que no encontraste o que te generaron dudas, y por qué.

Si no podés descargar archivos, decímelo antes de empezar.
`;

const ES_FOTO = /\.(jpe?g|png|webp|hei[cf])$/i;
const esBasura = ruta => /(^|\/)(__MACOSX|\.)/.test(ruta);
const ordenNatural = (a, b) => a.ruta.localeCompare(b.ruta, 'es', { numeric: true });

// Fotos leidas ({ ruta }) -> una entrada por auto: { vehiculo, nombre, fotos }. Sin auto reconocido, por carpeta.
export function agruparFotos(fotos, vehiculos) {
  const porCodigo = new Map(vehiculos.map(v => [codigoDe(v), v]));
  const conDominio = vehiculos.filter(v => normDominio(v.dominio).length >= 6);
  const grupos = new Map();
  for (const f of fotos.filter(x => ES_FOTO.test(x.ruta) && !esBasura(x.ruta)).sort(ordenNatural)) {
    const partes = f.ruta.split('/');
    const archivo = partes.pop().replace(/\.\w+$/, '');
    // Foto suelta: se agrupa por su nombre sin el numero ("Polo gris (2)" -> "Polo gris")
    const nombre = partes.at(-1) || archivo.replace(/[\s_-]*\(?\d{1,3}\)?$/, '').trim() || 'Fotos sueltas';
    const codigo = f.ruta.match(/engel-[0-9a-f]{8}/i)?.[0].toLowerCase();
    const vehiculo = codigo ? porCodigo.get(codigo) || null
      : conDominio.find(v => [...partes, archivo].some(p => normDominio(p).includes(normDominio(v.dominio)))) || null;
    const k = vehiculo ? vehiculo.id : `carpeta:${partes.join('/') || nombre}`;
    if (!grupos.has(k)) grupos.set(k, { vehiculo, nombre, fotos: [] });
    grupos.get(k).fotos.push(f);
  }
  return [...grupos.values()];
}
