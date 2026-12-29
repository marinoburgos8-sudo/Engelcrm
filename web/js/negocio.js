// Reglas del negocio que usan varias pantallas.
import { filas, porId, config, guardar, versionDatos } from './datos.js';
import { DOC_ITEMS, INTERESADO_ACTIVOS, TIPOS, compararTipo, familiaTipo } from './constantes.js';
import { fmtDominio, fmtKm, fmtPlata, normTexto, normDominio, esc, hoy, diaLocal, diasEntre } from './util.js';
import { clave, marcaCanonica, marcaEnTexto, separarModelo, esFamilia, marcaPorModelo, tipoPorModelo } from './marcas.js';

export function nombreVehiculo(v) {
  if (!v) return '(sin datos)';
  const t = [v.marca, v.modelo, v.version].filter(Boolean).join(' ');
  return (t || TIPOS[v.tipo] || 'Vehículo') + (v.anio ? ` ${v.anio}` : '');
}
export function etiquetaVehiculo(v) {
  if (!v) return '(sin datos)';
  return `${v.dominio ? fmtDominio(v.dominio) + ' · ' : ''}${nombreVehiculo(v)}`;
}
// Igual que etiquetaVehiculo pero con el dominio resaltado (etiqueta celeste)
export function etiquetaHTML(v) {
  if (!v) return '(sin datos)';
  return `${v.dominio ? `${dominioHTML(v.dominio)} ` : ''}${esc(nombreVehiculo(v))}`;
}
export const dominioHTML = d => (d ? `<span class="dominio">${esc(fmtDominio(d))}</span>` : '');
export const vehiculoPorDominio = d => filas('vehiculos').find(v => v.dominio && normDominio(v.dominio) === normDominio(d));

export function ventaActivaDe(vehiculoId) {
  return filas('ventas').find(s => s.vehiculo_id === vehiculoId && s.estado !== 'cancelado');
}
// Ventas con fecha de entrega ya pasada (antes de hoy) que siguen en proceso o listas: pasan solas a "Entregado".
// Para que una siga abierta, hay que correr la fecha de entrega para adelante.
export function ventasParaEntregar(fecha = hoy()) {
  return filas('ventas').filter(s => ['en_proceso', 'lista'].includes(s.estado) && s.fecha_entrega && s.fecha_entrega < fecha);
}
export function permutaDe(vehiculoId) {
  const p = filas('permutas').find(x => x.vehiculo_id === vehiculoId);
  return p ? { permuta: p, venta: porId('ventas', p.venta_id) } : null;
}
export function enStock(v) {
  return !v.archivado && !ventaActivaDe(v.id);
}
// Autos de proveedores (otras concesionarias que nos pasan sus autos para revenderlos)
export const esDeProveedor = v => v?.tenencia === 'proveedor';
export const proveedorDe = v => (esDeProveedor(v) && v.proveedor_id ? porId('proveedores', v.proveedor_id) : null);
export const enStockPropio = v => enStock(v) && !esDeProveedor(v);
export function tenenciaTexto(v) {
  if (v.tenencia === 'consigna') return `Consigna${v.titular ? ` de ${v.titular}` : ''}`;
  if (esDeProveedor(v)) return `De ${proveedorDe(v)?.nombre || 'proveedor'} (reventa)`;
  return 'Propio';
}
export function estadoVehiculo(v) {
  if (ventaActivaDe(v.id)) return { clave: 'vendido', texto: 'Vendido' };
  if (v.archivado) return { clave: 'archivado', texto: 'Archivado' };
  return { clave: 'stock', texto: 'En stock' };
}

// Documentacion: cuantos items estan listos (o no aplican) de los 8
export function resumenDocs(vehiculoId) {
  const docs = filas('documentos').filter(d => d.vehiculo_id === vehiculoId);
  const total = Object.keys(DOC_ITEMS).length;
  const ok = Object.keys(DOC_ITEMS).filter(item => {
    const d = docs.find(x => x.item === item);
    return d && (d.estado === 'listo' || d.estado === 'no_aplica');
  }).length;
  return { ok, total, completo: ok === total };
}

// ---------------------------------------------------------------------
// Interesados: que busca y que autos coinciden
// ---------------------------------------------------------------------
export function tieneBusqueda(i) {
  return !!(i.b_tipo || i.b_marca || i.b_modelo || i.b_anio_desde || i.b_anio_hasta || i.b_km_max ||
    i.b_precio_max || i.b_color || i.b_combustible || i.b_transmision);
}
export function textoBusqueda(i) {
  const p = [];
  if (i.b_tipo) p.push(TIPOS[i.b_tipo] || i.b_tipo);
  const mm = [i.b_marca, i.b_modelo].filter(Boolean).join(' ');
  if (mm) p.push(mm);
  if (i.b_anio_desde && i.b_anio_hasta) p.push(`${i.b_anio_desde} a ${i.b_anio_hasta}`);
  else if (i.b_anio_desde) p.push(`${i.b_anio_desde} en adelante`);
  else if (i.b_anio_hasta) p.push(`hasta ${i.b_anio_hasta}`);
  if (i.b_km_max) p.push(`hasta ${fmtKm(i.b_km_max)}`);
  if (i.b_precio_max) p.push(`hasta ${fmtPlata(i.b_precio_max, i.b_moneda)}`);
  if (i.b_color) p.push(i.b_color);
  if (i.b_combustible) p.push(i.b_combustible);
  if (i.b_transmision) p.push(i.b_transmision);
  if (i.b_otros) p.push(i.b_otros);
  return p.join(' · ') || 'Sin definir';
}

export const esComprador = i => (i.tipo || 'compra') === 'compra';
export const esOferente = i => i.tipo === 'vende';
export const interesadoActivo = i => INTERESADO_ACTIVOS.includes(i.estado);
// Alguien que quiere vender y cuyo auto todavia no entro al stock
export const oferenteActivo = o => esOferente(o) && interesadoActivo(o) && !o.vehiculo_id;
const compradorActivo = i => esComprador(i) && interesadoActivo(i) && tieneBusqueda(i);

// El auto que ofrece un particular, con la misma forma que un vehiculo
export function autoDeOferente(o) {
  return {
    id: o.id, tipo: o.v_tipo, marca: o.v_marca, modelo: o.v_modelo, version: o.v_version, anio: o.v_anio, km: o.v_km,
    color: o.v_color, combustible: o.v_combustible, transmision: o.v_transmision, precio: o.v_precio, moneda: o.v_moneda,
    precio_consultar: false,
  };
}
export function textoOferta(o) {
  const a = autoDeOferente(o);
  const t = [nombreVehiculo(a), a.km != null ? fmtKm(a.km) : '', a.color, a.precio != null ? `pide ${fmtPlata(a.precio, a.moneda)}` : ''];
  return a.marca || a.modelo ? t.filter(Boolean).join(' · ') : 'Sin definir';
}

// Solo filtra por lo que el comprador cargo. Si al auto le falta un dato
// (ej. no tiene km cargados) no se lo descarta.
// Evalua un auto contra lo que busca un comprador.
// - base: si hay oportunidad. Con MARCA y/o MODELO cargados, decide solo eso
//   (y que no sea moto vs auto). El resto suma para ordenar, no descarta.
//   Sin marca ni modelo, el resto de los datos tiene que coincidir.
// - detalles: cada dato que cargo el comprador -> 'si' | 'no' | 'sin dato'
// - puntaje: para ordenar (mas coincidencias primero)
// Nada distingue mayusculas ni acentos.
export function evaluar(i, v) {
  const k = clave;
  const detalles = [];
  const nota = (criterio, estado, texto = '') => detalles.push({ criterio, estado, texto });


  // Marca: "VW" = "Volkswagen"; si el auto no tiene marca, se busca al principio del modelo
  const textoAuto = `${v.modelo || ''} ${v.version || ''}`.trim();
  const enTexto = !v.marca ? marcaEnTexto(textoAuto) : null;
  const marcaAuto = v.marca ? marcaCanonica(v.marca) : enTexto?.marca || marcaPorModelo(textoAuto);
  const modeloAuto = enTexto ? enTexto.resto : textoAuto;
  // Tipo: si el interesado eligio uno, el vehiculo TIENE que ser de ese tipo
  // ("Auto" acepta hatchback, sedan, etc.; "Sedán" no acepta un hatchback).
  // Si el auto quedo como "Auto" (el valor por defecto) pero el modelo es una moto,
  // un utilitario, una camioneta o una carroceria conocida, manda el modelo.
  if (i.b_tipo) {
    const tipoAuto = tipoDeVehiculo(v, marcaAuto, modeloAuto);
    const r = compararTipo(i.b_tipo, tipoAuto);
    if (r === 'no') return { base: false, detalles: [{ criterio: 'Tipo', estado: 'no', texto: TIPOS[tipoAuto] || '' }], puntaje: 0 };
    nota('Tipo', r);
  }
  let base = true;
  if (i.b_marca) {
    const ok = k(marcaCanonica(i.b_marca)) === k(marcaAuto);
    nota('Marca', ok ? 'si' : 'no');
    if (!ok) base = false;
  }
  // Modelo base, sin la version ("Hilux SRV" encuentra "Hilux SR 4x4"; "Corolla" no es "Corolla Cross")
  if (i.b_modelo && base) {
    const marca = i.b_marca || marcaAuto || marcaPorModelo(i.b_modelo);
    const ok = !!modeloAuto && mismoModelo(marca, separarModelo(marca, i.b_modelo), separarModelo(marca, modeloAuto), modeloAuto);
    nota('Modelo', ok ? 'si' : 'no');
    if (!ok) base = false;
  }
  const porMarcaModelo = !!(i.b_marca || i.b_modelo);
  if (!base) return { base: false, detalles, puntaje: 0 };

  // Resto de los datos: suman (o descartan, si no hay marca ni modelo)
  const comparar = (criterio, buscado, tieneDato, ok, texto) => {
    if (!buscado) return;
    if (!tieneDato) nota(criterio, 'sin dato');
    else nota(criterio, ok ? 'si' : 'no', ok ? '' : texto);
  };
  if (i.b_anio_desde || i.b_anio_hasta) {
    comparar('Año', true, !!v.anio, (!i.b_anio_desde || v.anio >= i.b_anio_desde) && (!i.b_anio_hasta || v.anio <= i.b_anio_hasta), `es ${v.anio}`);
  }
  comparar('Kilómetros', i.b_km_max, v.km != null, v.km <= i.b_km_max, `tiene ${fmtKm(v.km)}`);
  if (i.b_precio_max) {
    const comparable = v.precio != null && !v.precio_consultar && v.moneda === i.b_moneda;
    comparar('Precio', true, comparable, v.precio <= i.b_precio_max, `pide ${fmtPlata(v.precio, v.moneda)}`);
  }
  comparar('Color', i.b_color, !!v.color, normTexto(v.color).includes(normTexto(i.b_color)) || normTexto(i.b_color).includes(normTexto(v.color)), `es ${v.color}`);
  comparar('Combustible', i.b_combustible, !!v.combustible, k(v.combustible) === k(i.b_combustible) ||
    (k(i.b_combustible) === 'gnc' && k(v.combustible).includes('gnc')), `es ${v.combustible}`);
  comparar('Transmisión', i.b_transmision, !!v.transmision, k(v.transmision) === k(i.b_transmision), `es ${v.transmision}`);

  const si = detalles.filter(d => d.estado === 'si').length;
  const no = detalles.filter(d => d.estado === 'no').length;
  // Sin marca ni modelo: los demas datos tienen que coincidir
  if (!porMarcaModelo && detalles.some(d => d.estado === 'no')) return { base: false, detalles, puntaje: 0 };
  // Puntaje: cada coincidencia suma, cada "no" resta, los datos faltantes suman poquito
  const puntaje = si * 10 - no * 6 + detalles.filter(d => d.estado === 'sin dato').length * 2;
  return { base: true, detalles, puntaje, si, no, total: detalles.length };
}
const coincideDatos = (i, v) => evaluar(i, v).base;

// Tipo real del vehiculo: el cargado, salvo que diga "Auto" y el modelo indique otra cosa
export function tipoDeVehiculo(v, marca = v.marca, modelo = v.modelo) {
  const cargado = v.tipo || 'auto';
  if (cargado !== 'auto' && cargado !== 'camioneta') return cargado;
  const segunModelo = tipoPorModelo(marca, separarModelo(marca, modelo).modelo);
  if (!segunModelo) return cargado;
  // "Camioneta" sin especificar solo se precisa como pick-up o SUV
  if (cargado === 'camioneta') return familiaTipo(segunModelo) === 'camioneta' ? segunModelo : cargado;
  return segunModelo;
}

// Variantes que son OTRO vehiculo aunque compartan el nombre (ej. Corolla Cross no es un Corolla)
const OTRO_VEHICULO = /(^|\s)(cross|aircross|cactus|picasso|grand picasso|crossback|allroad|oroch|mach-e)(\s|$)/i;
// Palabras de un modelo sin mayusculas ni acentos; el "+" cuenta como palabra ("Ka+" -> ka +)
const palabras = s => String(s || '').replace(/\+/g, ' + ').split(/[\s/-]+/).map(clave).filter(Boolean);
function mismoModelo(marca, buscado, delAuto, textoAuto) {
  const kb = clave(buscado.modelo);
  const ka = clave(delAuto.modelo);
  if (kb === ka) return true;
  // Los dos estan en la base de modelos: si son nombres distintos, son vehiculos distintos
  // (Gol no es Gol Trend, Onix no es Onix Plus, Siena no es Grand Siena). Solo los nombres
  // de familia genericos abarcan a los demas ("Tiggo" sin numero = cualquier Tiggo).
  if (buscado.conocido && delAuto.conocido) return esFamilia(marca, buscado.modelo, delAuto.modelo);
  // Alguno no esta en la base: se compara por PALABRAS enteras (nunca letras sueltas),
  // asi "Gol" no es "Golf" y "208" no es "2008".
  const pb = palabras(buscado.modelo);
  const pa = palabras(delAuto.modelo);
  const [corto, largo] = pb.length <= pa.length ? [pb, pa] : [pa, pb];
  if (corto.length && corto.length < largo.length) {
    const alPrincipio = corto.every((w, n) => largo[n] === w);
    const alFinal = corto.every((w, n) => largo[largo.length - corto.length + n] === w);
    if (alPrincipio || alFinal) {
      const resto = (alPrincipio ? largo.slice(corto.length) : largo.slice(0, largo.length - corto.length)).join(' ');
      return !OTRO_VEHICULO.test(resto);
    }
  }
  // Modelo que no esta en la lista: alcanza con que la palabra buscada aparezca en el auto
  if (!delAuto.conocido) return textoAuto.split(/\s+/).map(clave).includes(kb);
  return false;
}

export function coincide(i, v) {
  return esComprador(i) && tieneBusqueda(i) && enStock(v) && coincideDatos(i, v);
}
// Combinaciones descartadas: no vuelven a mostrarse en ningun lado. En la base queda solo la marca,
// porque las coincidencias se calculan solas y sin ella volverian a aparecer como nuevas.
const memoDesc = { version: -1, claves: new Set() };
function descartada(comprador, tipo, id) {
  if (memoDesc.version !== versionDatos()) {
    memoDesc.version = versionDatos();
    memoDesc.claves = new Set(filas('oportunidades').filter(o => o.estado === 'descartada').map(o => o.clave));
  }
  return memoDesc.claves.has(`${comprador.id}:${tipo}:${id}`);
}
// Autos propios/consigna que le sirven (los de proveedores van aparte: autosDeProveedoresPara)
export const autosPara = i => filas('vehiculos').filter(v => !esDeProveedor(v) && coincide(i, v) && !descartada(i, 'v', v.id)).sort((a, b) => evaluar(i, b).puntaje - evaluar(i, a).puntaje);
export const autosDeProveedoresPara = i => filas('vehiculos').filter(v => esDeProveedor(v) && coincide(i, v) && !descartada(i, 'v', v.id)).sort((a, b) => evaluar(i, b).puntaje - evaluar(i, a).puntaje);
export const interesadosPara = v => filas('interesados').filter(i => interesadoActivo(i) && coincide(i, v) && !descartada(i, 'v', v.id)).sort((a, b) => evaluar(b, v).puntaje - evaluar(a, v).puntaje);
export const oferentesPara = i => (compradorActivo(i) ? filas('interesados').filter(o => oferenteActivo(o) && o.id !== i.id && coincideDatos(i, autoDeOferente(o)) && !descartada(i, 'o', o.id))
  .sort((a, b) => evaluar(i, autoDeOferente(b)).puntaje - evaluar(i, autoDeOferente(a)).puntaje) : []);
export const compradoresPara = o => (esOferente(o) ? filas('interesados').filter(i => compradorActivo(i) && i.id !== o.id && coincideDatos(i, autoDeOferente(o)) && !descartada(i, 'o', o.id))
  .sort((a, b) => evaluar(b, autoDeOferente(o)).puntaje - evaluar(a, autoDeOferente(o)).puntaje) : []);

// ---------------------------------------------------------------------
// Oportunidades: comprador <-> auto en stock, o comprador <-> quien vende.
// Se calculan en el momento; en la tabla "oportunidades" solo queda lo que el
// vendedor hizo (estado y notas). Sin fila = nueva.
// ---------------------------------------------------------------------
export function armarOportunidad(c, { vehiculo, oferente }) {
  const clave = vehiculo ? `${c.id}:v:${vehiculo.id}` : `${c.id}:o:${oferente.id}`;
  const fila = filas('oportunidades').find(x => x.clave === clave);
  const ev = evaluar(c, vehiculo || autoDeOferente(oferente));
  return { clave, comprador: c, vehiculo, oferente, estado: fila?.estado || 'nueva', notas: fila?.notas || '', fila, ev };
}
// de: 'propios' (stock propio y consigna + particulares que venden), 'proveedores' (solo autos de proveedores) o 'todas'
// Se recalcula solo si cambiaron los datos (la usan el menu, el panel, las listas y los avisos)
const memoOps = { version: -1, porDe: {} };
export function oportunidades({ de = 'propios' } = {}) {
  if (memoOps.version !== versionDatos()) { memoOps.version = versionDatos(); memoOps.porDe = {}; }
  memoOps.porDe[de] ||= calcularOportunidades(de);
  return [...memoOps.porDe[de]];
}
function calcularOportunidades(de) {
  const lista = [];
  const stock = filas('vehiculos').filter(v => enStock(v) && (de === 'todas' || (de === 'proveedores') === esDeProveedor(v)));
  const oferentes = de === 'proveedores' ? [] : filas('interesados').filter(oferenteActivo);
  for (const c of filas('interesados').filter(compradorActivo)) {
    for (const v of stock) if (coincideDatos(c, v) && !descartada(c, 'v', v.id)) lista.push(armarOportunidad(c, { vehiculo: v }));
    for (const o of oferentes) if (o.id !== c.id && coincideDatos(c, autoDeOferente(o)) && !descartada(c, 'o', o.id)) lista.push(armarOportunidad(c, { oferente: o }));
  }
  // Primero las que coinciden en mas cosas
  return lista.sort((a, b) => b.ev.puntaje - a.ev.puntaje);
}
// La otra persona a contactar (consignante o particular). Si el auto es propio, no hay.
export function contraparte(op) {
  if (op.oferente) return { nombre: op.oferente.nombre || 'Quien vende', telefono: op.oferente.telefono, tipo: 'Quiere vender', id: op.oferente.id };
  const v = op.vehiculo;
  if (v.tenencia === 'consigna') return { nombre: v.titular || 'Consignante', telefono: v.consignante_contacto, tipo: 'Consignante' };
  if (esDeProveedor(v)) {
    const p = proveedorDe(v);
    return { nombre: p?.nombre || 'Proveedor', telefono: p?.telefono || '', tipo: 'Proveedor', proveedorId: p?.id };
  }
  return null;
}
export const autoDeOportunidad = op => op.vehiculo || autoDeOferente(op.oferente);
export function responsablesDe(op) {
  return [...new Set([op.comprador.vendedor_id, op.oferente?.vendedor_id].filter(Boolean))];
}
// Responsable del auto: la persona del equipo a quien preguntarle por ese vehiculo, sin llamar al dueño.
// En un auto de un particular (todavia no esta en stock) es el vendedor que atiende a ese particular.
// Los autos propios y los de proveedores no llevan responsable: solo los que estan en consigna.
export function responsableDelAuto({ vehiculo, oferente }) {
  if (vehiculo) return llevaResponsable(vehiculo) ? datosMiembro(vehiculo.responsable_id) : null;
  return oferente ? datosMiembro(oferente.vendedor_id) : null;
}
export const llevaResponsable = v => v.tenencia === 'consigna';
const datosMiembro = id => {
  const m = id && filas('miembros').find(x => x.user_id === id);
  return m ? { id, nombre: `${m.nombre || m.email}${m.activo ? '' : ' (ya no está activo)'}` } : null;
};
// Opciones para elegir a una persona del equipo (si la elegida ya no esta activa, se sigue viendo)
export const opcionesEquipo = (actual = null, vacio = '— Sin asignar —') => ({
  '': vacio,
  ...Object.fromEntries(filas('miembros').filter(m => m.activo || m.user_id === actual).map(m => [m.user_id, datosMiembro(m.user_id).nombre])),
});
// Sin responsable asignado, la oportunidad es de todos
export function esMia(op, userId) {
  const r = responsablesDe(op);
  return !r.length || r.includes(userId);
}

// Guarda estado, notas o el aviso de una oportunidad (crea la fila si todavia no existe)
export function guardarOportunidad(clave, cambios) {
  if (filas('oportunidades').some(o => o.clave === clave)) {
    guardar('oportunidades', { clave, ...cambios });
    return;
  }
  const op = oportunidades({ de: 'todas' }).find(o => o.clave === clave);
  if (!op) return;
  guardar('oportunidades', {
    clave, comprador_id: op.comprador.id, vehiculo_id: op.vehiculo?.id || null, oferente_id: op.oferente?.id || null,
    estado: op.estado, notas: op.notas, ...cambios,
  });
}

// Al escribirle por una combinacion con fecha cumplida (hoy o antes), la fecha queda hecha
export function cumplirFechaOportunidad(clave) {
  const f = filas('oportunidades').find(o => o.clave === clave);
  if (f?.proximo_contacto && f.proximo_contacto <= hoy()) guardar('oportunidades', { clave, proximo_contacto: null });
}

// Control para los administradores: ¿el vendedor la vio y la atendio el mismo dia que se cargo?
// "Cargada" = cuando se cargo el ultimo de los dos (comprador, o auto / quien vende).
export function controlOportunidad(op) {
  const otro = op.vehiculo || op.oferente;
  const cargada = [op.comprador.creado, otro?.creado].filter(Boolean).sort().pop() || null;
  const dia = cargada ? diaLocal(cargada) : null;
  const desde = config('control_oportunidades_desde');
  const avisado = op.fila?.avisado || null;
  const contactado = op.fila?.contactado || null;
  const demora = ts => (ts && dia ? Math.max(0, diasEntre(dia, diaLocal(ts))) : null);
  return {
    cargada, avisado, contactado, avisadoA: op.fila?.avisado_a || null,
    // Se cargo antes de que existiera este control: no se puede saber cuando la vio
    anterior: Boolean(desde && dia && dia < desde),
    diasAviso: demora(avisado), diasContacto: demora(contactado),
  };
}

// ---------------------------------------------------------------------
// Catalogo y textos para publicar
// ---------------------------------------------------------------------
export function linkCatalogo(vehiculoId) {
  const base = new URL('catalogo.html', location.href);
  const p = [];
  if (/[?&]demo\b/.test(location.search)) p.push('demo');
  if (vehiculoId) p.push(`auto=${vehiculoId}`);
  return base.origin + base.pathname + (p.length ? `?${p.join('&')}` : '');
}

function lineasAuto(v) {
  const l = [];
  if (v.anio) l.push(`Año: ${v.anio}`);
  if (v.km != null && v.km !== '') l.push(`Kilometraje: ${fmtKm(v.km)}`);
  const motor = [v.combustible, v.transmision].filter(Boolean).join(' · ');
  if (motor) l.push(`Motor: ${motor}`);
  if (v.color) l.push(`Color: ${v.color}`);
  return l;
}
const precioTexto = v => (v.precio_consultar || v.precio == null ? 'Consultar' : fmtPlata(v.precio, v.moneda));

export function tituloPublicacion(v) {
  return [v.marca, v.modelo, v.version, v.anio].filter(Boolean).join(' ').slice(0, 60);
}
// MercadoLibre no permite telefonos ni links en la descripcion
export function textoMercadoLibre(v) {
  return [
    tituloPublicacion(v), '',
    ...lineasAuto(v), '',
    v.descripcion || '',
    '', v.tenencia === 'consigna' ? '' : 'Recibimos tu usado. Consultá financiación.',
  ].filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n').trim();
}
export function textoMarketplace(v) {
  const wa = config('whatsapp');
  const dir = config('direccion');
  return [
    tituloPublicacion(v),
    `Precio: ${precioTexto(v)}`, '',
    ...lineasAuto(v), '',
    v.descripcion || '', '',
    dir ? `Dirección: ${dir}` : '',
    wa ? `WhatsApp: ${wa}` : '',
    v.publicado ? `Más fotos: ${linkCatalogo(v.id)}` : '',
  ].filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n').trim();
}
export function textoParaInteresado(i, autos) {
  const nombre = (i.nombre || '').split(' ')[0];
  const lista = autos.map(v => `• ${nombreVehiculo(v)}${v.km != null ? ` · ${fmtKm(v.km)}` : ''} · ${precioTexto(v)}${v.publicado ? `\n  ${linkCatalogo(v.id)}` : ''}`).join('\n');
  return `Hola${nombre ? ' ' + nombre : ''}! Te escribo de ${config('nombre') || 'la concesionaria'}. ` +
    `Entró ${autos.length > 1 ? 'algo' : 'un auto'} que puede interesarte:\n\n${lista}\n\n¿Querés venir a verlo?`;
}

// Segundo contacto en adelante: no repetir el primer mensaje
export function textoSeguimiento(i, auto) {
  const nombre = (i.nombre || '').split(' ')[0];
  return `Hola${nombre ? ' ' + nombre : ''}! ¿Cómo estás? Te escribo de nuevo de ${config('nombre') || 'la concesionaria'} por el ${nombreVehiculo(auto)}. ` +
    '¿Pudiste pensarlo? Si querés coordinamos para que lo veas.';
}
// Cuando no hay autos que coincidan: saber si sigue en la busqueda (o si sigue vendiendo)
export function textoSigueBuscando(i) {
  const nombre = (i.nombre || '').split(' ')[0];
  const hola = `Hola${nombre ? ' ' + nombre : ''}! ¿Cómo estás? Te escribo de ${config('nombre') || 'la concesionaria'}. `;
  if (esOferente(i)) {
    const auto = autoDeOferente(i);
    return `${hola}¿Seguís vendiendo ${auto.marca || auto.modelo ? `tu ${nombreVehiculo(auto)}` : 'tu auto'}?`;
  }
  const mm = [i.b_marca, i.b_modelo].filter(Boolean).join(' ');
  return `${hola}¿Seguís buscando ${mm ? `un ${mm}` : 'auto'}? Si cambió algo de lo que querés, contame y te aviso apenas entre uno.`;
}
export function textoSeguimientoQuienVende(nombreDueño, auto) {
  const nombre = (nombreDueño || '').split(' ')[0];
  return `Hola${nombre ? ' ' + nombre : ''}! Te escribo de nuevo de ${config('nombre') || 'la concesionaria'} por tu ${nombreVehiculo(auto)}. ` +
    '¿Lo seguís vendiendo? Seguimos con el cliente interesado.';
}
// Al comprador, por un auto que ofrece un particular (sin dar datos del dueño)
export function textoCompradorOferta(c, o) {
  const nombre = (c.nombre || '').split(' ')[0];
  return `Hola${nombre ? ' ' + nombre : ''}! Te escribo de ${config('nombre') || 'la concesionaria'}. ` +
    `Nos ofrecieron un ${textoOferta(o).replace(/ · pide .*/, '')} que coincide con lo que buscás. ¿Te interesa que lo veamos?`;
}
// Al proveedor: confirmar que el auto sigue disponible para un cliente nuestro
export function textoParaProveedor(p, auto) {
  return `Hola${p?.contacto ? ' ' + p.contacto.split(' ')[0] : ''}! Te escribo de ${config('nombre') || 'la concesionaria'}. ` +
    `Tengo un cliente para el ${nombreVehiculo(auto)}${auto.dominio ? ` (${fmtDominio(auto.dominio)})` : ''}. ¿Sigue disponible? ¿Cuándo lo podemos ver?`;
}
// A quien vende (consignante o particular): hay un comprador para su auto
export function textoParaQuienVende(nombreDueño, auto) {
  const nombre = (nombreDueño || '').split(' ')[0];
  return `Hola${nombre ? ' ' + nombre : ''}! Te escribo de ${config('nombre') || 'la concesionaria'}. ` +
    `Tenemos un cliente interesado en un auto como tu ${nombreVehiculo(auto)}. ¿Lo seguís vendiendo? Coordinemos para mostrarlo.`;
}
