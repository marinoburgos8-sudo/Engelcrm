// Lista de autos de un proveedor (la que se saca de MercadoLibre): saca los repetidos
// y calcula qué hay que agregar, actualizar y borrar para que quede igual a la lista.
import { normTexto } from './util.js';
import { clave, marcaCanonica, marcaConocida, separarModelo, tipoPorModelo } from './marcas.js';

const unir = (...p) => p.filter(Boolean).join(' ').trim();

// Marca, modelo y versión como los usa el CRM (MercadoLibre escribe "Clase GLA", "B200", "Evoque"…)
export function modeloDeLista(a) {
  const marca = marcaConocida(a.marca) ? marcaCanonica(a.marca) : String(a.marca || '').trim();
  let base = String(a.base ?? a.modelo ?? '').trim();
  let version = String(a.base != null ? a.version || '' : '').trim().replace(/^0\.0\s+/, '');
  if (marca === 'Mercedes-Benz') {
    const clase = base.match(/^([ABCES])\s?\d{3}$/i);
    if (clase) {
      if (!clave(version).includes(clave(base))) version = unir(base, version);
      base = `Clase ${clase[1].toUpperCase()}`;
    } else base = base.replace(/^clase\s+(?=[a-z]{2,3}$)/i, '');
  }
  if (marca === 'Land Rover' && /^evoque$/i.test(base)) base = 'Range Rover Evoque';
  if (version && clave(base).includes(clave(version))) version = '';
  const s = separarModelo(marca, base);
  if (s.conocido) return { marca, modelo: s.modelo, version: unir(s.version, version) };
  // Sin columna de versión: la primera palabra es el modelo
  if (a.base == null) return { marca, modelo: s.modelo, version: s.version };
  return { marca, modelo: base, version };
}

const numAviso = link => String(link || '').match(/MLA-?(\d+)/i)?.[1] || '';
const avisosEn = texto => [...String(texto || '').matchAll(/MLA-?(\d+)/gi)].map(m => m[1]);
const colorBase = c => normTexto(c).replace(/plateado|plata|gris.*/, 'gris');
const mismoColor = (a, b) => !a.color || !b.color || colorBase(a.color) === colorBase(b.color);
const distancia = (a, b) => (a === b ? 0 : Math.abs(a - b) / Math.max(a, b));

const mismoModelo = (a, b) => a.marca === b.marca && clave(a.modelo) === clave(b.modelo);

// El mismo auto publicado dos veces: mismo modelo y color, y precio, año y km iguales o casi iguales
export function esElMismo(a, b) {
  if (!mismoModelo(a, b) || !a.anio || !b.anio || a.km == null || b.km == null || !a.precio || !b.precio) return false;
  if ((a.moneda || 'USD') !== (b.moneda || 'USD')) return false;
  if (!mismoColor(a, b)) return false;
  const precio = distancia(Number(a.precio), Number(b.precio));
  const km = distancia(Number(a.km), Number(b.km));
  const anios = Math.abs(a.anio - b.anio);
  if (anios === 1) return precio === 0 && km <= 0.01;
  if (anios) return false;
  if (precio === 0) return km <= (clave(a.version) === clave(b.version) ? 0.07 : 0.03);
  return precio <= 0.015 && km <= 0.01;
}

// Al importar autos sin patente: ¿este auto ya parece estar en la otra lista? Es solo para avisar, por eso
// no mira el precio (cambia entre un sitio y otro) salvo que falten los kilometros.
export const paraComparar = v => ({ ...v, ...modeloDeLista({ marca: v.marca, base: v.modelo || '', version: v.version || '' }) });
export function seParecen(a, b) {
  if (a.dominio && b.dominio) return false; // con las dos patentes no hay duda
  if (!a.marca || !a.modelo || !mismoModelo(a, b) || !a.anio || a.anio !== b.anio) return false;
  if (a.km == null || b.km == null) {
    return mismoColor(a, b) && !!a.precio && Number(a.precio) === Number(b.precio) && a.moneda === b.moneda;
  }
  const [ka, kb] = [Number(a.km), Number(b.km)];
  if (ka === kb && ka > 100) return true; // mismos km exactos: es el mismo aunque el color este escrito distinto
  return mismoColor(a, b) && (Math.abs(ka - kb) <= 1000 || distancia(ka, kb) <= 0.05);
}

// Entre dos avisos del mismo auto queda el más barato; si no, el que no se contradice y trae la versión más completa
const contradice = a => a.transmision === 'Manual' && /s ?tronic|tiptronic|dsg|cvt|\bat\d?\b/i.test(a.version);
const mejor = (a, b) => (a.precio - b.precio || contradice(a) - contradice(b) || b.version.length - a.version.length) > 0 ? b : a;

// Lista leída -> autos sin repetir. "indices" dice de qué filas salió cada uno y "avisos" los números de aviso.
export function sinRepetidos(lista) {
  const unicos = [];
  lista.forEach((a, i) => {
    const auto = { ...a, ...modeloDeLista(a) };
    const n = numAviso(a.link);
    const igual = unicos.find(u => (n && u.avisos.includes(n)) || esElMismo(u.auto, auto));
    if (!igual) { unicos.push({ auto, elegido: i, indices: [i], avisos: n ? [n] : [] }); return; }
    igual.indices.push(i);
    if (n) igual.avisos.push(n);
    if (mejor(igual.auto, auto) === auto) { igual.auto = auto; igual.elegido = i; }
  });
  return unicos;
}

// Datos para guardar. Lo que la lista no trae (vacío) no pisa lo que ya estaba.
function camposDe(auto, actual) {
  const segunModelo = tipoPorModelo(auto.marca, auto.modelo);
  const r = { marca: auto.marca, modelo: auto.modelo, version: auto.version };
  const tipo = segunModelo === 'suv' ? 'suv' : auto.tipo || segunModelo;
  if (tipo) r.tipo = tipo;
  for (const c of ['anio', 'km', 'color', 'combustible', 'transmision']) if (auto[c] != null && auto[c] !== '') r[c] = auto[c];
  if (auto.precio) Object.assign(r, { precio: auto.precio, precio_proveedor: auto.precio, moneda: auto.moneda || 'USD', precio_consultar: false });
  if (auto.link) {
    const linea = `Aviso del proveedor: ${auto.link}`;
    const notas = String(actual?.notas || '');
    r.notas = /Aviso del proveedor: \S+/.test(notas) ? notas.replace(/Aviso del proveedor: \S+/, () => linea) : unir(notas, notas ? `\n${linea}` : linea);
  }
  return r;
}

// Compara la lista con los autos que el proveedor ya tiene cargados.
// - crear: no estaban; actualizar: ya estaban (se conservan fotos, notas y seguimiento)
// - borrar: ya no figuran en la lista; vendidos: están en una venta o permuta, no se tocan
export function compararLista(lista, cargados, enVenta = () => false) {
  const libres = [...cargados];
  const unicos = sinRepetidos(lista);
  const tomar = (u, cond) => {
    if (u.actual) return;
    const i = libres.findIndex(cond);
    if (i >= 0) [u.actual] = libres.splice(i, 1);
  };
  const igualSinPrecio = (v, a) => mismoModelo(v, a) && !!a.anio && v.anio === a.anio && a.km != null && v.km === a.km && mismoColor(v, a);
  // Primero por número de aviso (lo más seguro), después por los datos
  for (const u of unicos) tomar(u, v => avisosEn(v.notas).some(n => u.avisos.includes(n)));
  for (const u of unicos) {
    tomar(u, v => {
      const x = { ...v, ...modeloDeLista({ marca: v.marca, base: v.modelo || '', version: v.version || '' }) };
      return esElMismo(x, u.auto) || igualSinPrecio(x, u.auto);
    });
  }
  const vendidos = unicos.filter(u => u.actual && enVenta(u.actual));
  return {
    unicos,
    vendidos,
    crear: unicos.filter(u => !u.actual).map(u => ({ ...u, campos: camposDe(u.auto) })),
    actualizar: unicos.filter(u => u.actual && !enVenta(u.actual)).map(u => ({ ...u, campos: camposDe(u.auto, u.actual) })),
    borrar: libres.filter(v => !enVenta(v)),
  };
}
