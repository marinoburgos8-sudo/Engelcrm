// Datos cargados que parecen un error: un precio en la otra moneda, kilometros sin los ceros, un modelo de otra marca...
// Solo avisa y ofrece el arreglo, nunca cambia nada solo. Lo usan las fichas, los listados y el importador.
// Cada aviso: { c: campo, texto, boton, cambios }. Sin "cambios" es solo para mirar.
import { dominioValido, fmtKm, fmtNum, fmtPlata, hoy, leerAnio, leerTelefono } from './util.js';
import { TIPOS, compararTipo } from './constantes.js';
import { clave, marcaCanonica, marcaConocida, marcaParecida, marcaPorModelo, modeloParecido, separarModelo, tipoPorModelo } from './marcas.js';
import { entenderBusqueda, entenderMarcaModelo } from './entender.js';

// En pesos ningun vehiculo vale menos de 300.000; en dolares ninguno de los que se venden aca llega a 500.000
const PISO_PESOS = 300000;
const TECHO_DOLARES = 500000;
// Un precio sin moneda ("35600", "$ 35.600"): por el monto se sabe cual es
export const monedaProbable = precio => (precio >= 500 && precio < PISO_PESOS ? 'USD' : 'ARS');

function precioRaro(precio, moneda, cPrecio, cMoneda) {
  if (precio === null || precio === undefined || precio === '') return [];
  const aviso = (texto, boton, cambios) => [{ c: cPrecio, texto, boton, cambios }];
  const p = Number(precio);
  if (!p) return aviso('El precio es 0. Si no está definido, dejalo vacío.', 'Dejar vacío', { [cPrecio]: null });
  const dice = fmtPlata(p, moneda);
  if (moneda === 'USD') {
    if (p >= TECHO_DOLARES) return aviso(`${dice} es demasiado en dólares: parece un precio en pesos.`, 'Pasar a pesos', { [cMoneda]: 'ARS' });
    if (p < 500) return p <= PISO_PESOS / 1000 ? aviso(`${dice}: ¿le faltan los ceros?`, `Poner ${fmtPlata(p * 1000, moneda)}`, { [cPrecio]: p * 1000 }) : aviso(`${dice}: ¿le faltan ceros?`);
    return [];
  }
  if (p < 500) return aviso(`${dice}: ¿le faltan ceros?`);
  if (p < PISO_PESOS) return aviso(`${dice} es muy poco en pesos: parece un precio en dólares.`, 'Pasar a dólares', { [cMoneda]: 'USD' });
  return [];
}

function kmRaros(km, anio, c) {
  if (km === null || km === undefined || km === '') return [];
  const n = Number(km);
  if (n >= 1000000) return [{ c, texto: `${fmtKm(n)} es demasiado: ¿le sobra un cero?` }];
  if (!anio || anio > Number(hoy().slice(0, 4)) - 3) return []; // uno nuevo puede tener 0 km o muy pocos
  if (n === 0) return [{ c, texto: `Dice 0 km y es ${anio}. Si no sabés los kilómetros, dejalo vacío.`, boton: 'Dejar vacío', cambios: { [c]: null } }];
  if (n > 500) return [];
  return [{ c, texto: `Dice ${fmtKm(n)} y es ${anio}: ¿le faltan los ceros?`, boton: `Poner ${fmtKm(n * 1000)}`, cambios: { [c]: n * 1000 } }];
}

function anioRaro(valor, c) {
  if (valor === null || valor === undefined || valor === '') return [];
  const anio = leerAnio(valor);
  if (anio === undefined) return [{ c, texto: `${valor} no puede ser un año.`, boton: 'Dejar vacío', cambios: { [c]: null } }];
  return anio === Number(valor) ? [] : [{ c, texto: `Dice ${valor}: ¿es ${anio}?`, boton: `Poner ${anio}`, cambios: { [c]: anio } }];
}

// Marca y modelo: escritos en un solo campo, con un error de tipeo o de otra marca
function modeloRaro(marca, modelo, tipo, cMarca, cModelo) {
  const m = String(marca || '').trim();
  const t = String(modelo || '').trim();
  const conocida = marcaConocida(m);
  if (m && !conocida) {
    const casi = marcaParecida(m);
    if (casi) return [{ c: cMarca, texto: `"${m}": ¿es ${casi}?`, boton: `Poner ${casi}`, cambios: { [cMarca]: casi } }];
    const r = entenderMarcaModelo(m, t, tipo);
    if (r.modelo && marcaConocida(r.marca) && r.marca !== m) {
      return [{ c: cMarca, texto: `En la marca dice "${m}".`, boton: `Poner ${r.marca} y ${r.modelo}`, cambios: { [cMarca]: r.marca, [cModelo]: r.modelo } }];
    }
    return [];
  }
  if (!conocida || !t) return [];
  const suya = marcaCanonica(m);
  const casi = modeloParecido(suya, t);
  const r = entenderMarcaModelo(m, t, tipo);
  if (casi && r.marca === suya) return [{ c: cModelo, texto: `"${t}": ¿es ${casi}?`, boton: `Poner ${casi}`, cambios: { [cModelo]: casi } }];
  if (r.marca !== suya && r.marca !== 'RAM') { // "Dodge Ram" no es un error
    const base = separarModelo(r.marca, r.modelo).modelo;
    return [{ c: cMarca, texto: `${base} es de ${r.marca}, no de ${suya}.`, boton: `Cambiar a ${r.marca}`, cambios: { [cMarca]: r.marca, ...(r.modelo !== t && { [cModelo]: r.modelo }) } }];
  }
  return [];
}

// El tipo elegido no es el del modelo (una Hilux cargada como sedan). Entre estos pares un mismo modelo puede ser las dos cosas:
const PUEDE_SER = new Set(('suv-hatchback suv-rural suv-monovolumen utilitario-monovolumen utilitario-furgon utilitario-pickup utilitario-hatchback utilitario-rural ' +
  'utilitario-auto utilitario-camioneta furgon-pickup furgon-auto furgon-monovolumen furgon-rural hatchback-rural hatchback-monovolumen hatchback-coupe hatchback-sedan ' +
  'sedan-coupe sedan-rural rural-monovolumen rural-coupe').split(' ').flatMap(p => [p, p.split('-').reverse().join('-')]));
function tipoRaro(marca, modelo, tipo, c) {
  if (!tipo || !modelo) return [];
  const m = marcaConocida(marca) ? marcaCanonica(marca) : marcaPorModelo(modelo, tipo);
  const base = m && separarModelo(m, modelo);
  const real = base?.conocido ? tipoPorModelo(m, base.modelo) : '';
  if (!real || compararTipo(tipo, real) !== 'no' || compararTipo(real, tipo) !== 'no' || PUEDE_SER.has(`${tipo}-${real}`)) return [];
  return [{ c, texto: `Dice "${TIPOS[tipo]}", pero ${base.modelo} es ${TIPOS[real]}.`, boton: `Cambiar a ${TIPOS[real]}`, cambios: { [c]: real } }];
}

// Un auto del stock (pre '') o el que ofrece un cliente (pre 'v_')
export function revisarAuto(v, pre = '') {
  const x = c => v[pre + c];
  const mm = modeloRaro(x('marca'), x('modelo'), x('tipo'), `${pre}marca`, `${pre}modelo`);
  const precio = precioRaro(x('precio'), x('moneda') || 'ARS', `${pre}precio`, `${pre}moneda`);
  // De proveedor hay un solo precio: el que publican ellos
  if (v.tenencia === 'proveedor') for (const a of precio) if (a.cambios && 'precio' in a.cambios) a.cambios.precio_proveedor = a.cambios.precio;
  return [
    ...dominioRaro(pre ? '' : v.dominio, v),
    ...(mm.length ? mm : tipoRaro(x('marca'), x('modelo'), x('tipo'), `${pre}tipo`)),
    ...anioRaro(x('anio'), `${pre}anio`),
    ...kmRaros(x('km'), leerAnio(x('anio')), `${pre}km`),
    ...precio,
  ];
}
function dominioRaro(dominio, v) {
  if (!dominio) return [];
  if (!dominioValido(dominio)) return [{ c: 'dominio', texto: `"${dominio}" no parece una patente argentina.` }];
  // "BMW320" o "GLA200": una importacion vieja la tomaba del modelo
  const enModelo = clave(`${v.marca || ''} ${v.modelo || ''} ${v.version || ''}`).includes(clave(dominio));
  return enModelo && /^([A-Z]{3}\d{3}|\d{3}[A-Z]{3})$/.test(dominio)
    ? [{ c: 'dominio', texto: `${dominio} es parte del nombre del modelo: ¿es la patente?`, boton: 'No, dejarla vacía', cambios: { dominio: '' } }] : [];
}

// Lo que busca un cliente
export function revisarBusqueda(i) {
  const avisos = [];
  // Con varias opciones ("Hilux o Amarok") cada una se entiende por separado
  const una = entenderBusqueda(i).opciones.length <= 1;
  const mm = una ? modeloRaro(i.b_marca, i.b_modelo, i.b_tipo, 'b_marca', 'b_modelo') : [];
  avisos.push(...(mm.length || !una ? mm : tipoRaro(i.b_marca, i.b_modelo, i.b_tipo, 'b_tipo')));
  const [desde, hasta] = [anioRaro(i.b_anio_desde, 'b_anio_desde'), anioRaro(i.b_anio_hasta, 'b_anio_hasta')];
  avisos.push(...desde, ...hasta);
  if (!desde.length && !hasta.length && i.b_anio_desde && i.b_anio_hasta && i.b_anio_desde > i.b_anio_hasta) {
    avisos.push({ c: 'b_anio_desde', texto: `Dice desde ${i.b_anio_desde} hasta ${i.b_anio_hasta}.`, boton: 'Dar vuelta', cambios: { b_anio_desde: i.b_anio_hasta, b_anio_hasta: i.b_anio_desde } });
  }
  const km = Number(i.b_km_max);
  if (km > 0 && km < 1000) {
    avisos.push(km >= 5 && km <= 500 ? { c: 'b_km_max', texto: `Hasta ${fmtKm(km)}: ¿le faltan los ceros?`, boton: `Poner ${fmtKm(km * 1000)}`, cambios: { b_km_max: km * 1000 } }
      : { c: 'b_km_max', texto: `Hasta ${fmtKm(km)}: ¿le faltan los ceros?` });
  }
  avisos.push(...precioRaro(i.b_precio_max, i.b_moneda || 'ARS', 'b_precio_max', 'b_moneda'));
  return avisos;
}

export function revisarTelefono(tel, c = 'telefono') {
  const t = String(tel || '').trim();
  if (!t || leerTelefono(t).completo) return [];
  return [{ c, texto: /\d/.test(t) ? 'El teléfono parece incompleto: WhatsApp no lo va a encontrar. Escribilo con el código de área, por ejemplo 11 2345-6789.' : 'El teléfono no tiene ningún número.' }];
}

// Todo lo de un cliente. Sin nada cargado en lo que busca u ofrece no puede coincidir con nada (la ficha ya lo dice arriba)
export function revisarInteresado(i) {
  const vende = i.tipo === 'vende';
  const vacio = vende ? !i.v_marca && !i.v_modelo && !i.vehiculo_id : !entenderBusqueda(i).hay;
  return [
    ...(vacio ? [{ c: '', texto: vende ? 'No dice qué auto ofrece: no puede coincidir con nadie.' : 'No dice qué busca: no puede coincidir con ningún auto.' }] : []),
    ...(vende ? (i.vehiculo_id ? [] : revisarAuto(i, 'v_')) : revisarBusqueda(i)),
    ...revisarTelefono(i.telefono),
  ];
}
// Texto corto para la vista previa del importador
export const resumenAuto = v => [v.marca, v.modelo, v.version, v.anio].filter(Boolean).join(' ') || (v.km ? `${fmtNum(v.km)} km` : 'Sin marca ni modelo');
