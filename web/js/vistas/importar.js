// Importar vehiculos (y ventas) desde el CRM viejo u otra planilla.
// Acepta CSV / TSV / JSON (archivo o texto pegado), detecta las columnas
// por su nombre y deja corregir la correspondencia antes de importar.
import { filas, guardar, porId } from '../datos.js';
import { esc, uuid, normDominio, normTexto, leerNum, aviso, hoy } from '../util.js';
import { vehiculoPorDominio, ventaActivaDe } from '../negocio.js';
import { icono } from '../iconos.js';
import { CODIGO_EXPORTAR } from '../exportar-viejo.js';
import { copiar } from '../util.js';

// Campo del CRM nuevo -> nombres de columna que suele tener (normalizados)
const CAMPOS = [
  { c: 'dominio', e: 'Dominio (patente)', s: ['dominio', 'patente', 'placa', 'matricula', 'dominio auto'] },
  { c: 'tipo', e: 'Tipo (auto/moto)', s: ['tipo', 'tipo vehiculo', 'tipo auto'] },
  { c: 'marca', e: 'Marca', s: ['marca', 'auto marca'] },
  { c: 'modelo', e: 'Modelo', s: ['modelo', 'auto modelo', 'vehiculo'] },
  { c: 'version', e: 'Versión', s: ['version'] },
  { c: 'anio', e: 'Año', s: ['anio', 'ano', 'año', 'year', 'auto anio', 'modelo anio'] },
  { c: 'km', e: 'Kilómetros', s: ['km', 'kms', 'kilometros', 'kilometraje'] },
  { c: 'color', e: 'Color', s: ['color'] },
  { c: 'combustible', e: 'Combustible', s: ['combustible'] },
  { c: 'transmision', e: 'Transmisión', s: ['transmision', 'caja'] },
  { c: 'tenencia', e: 'Tenencia (propio/consigna)', s: ['tenencia', 'propio consigna'] },
  { c: 'titular', e: 'Titular / consignante', s: ['titular', 'consignante', 'propietario', 'dueno', 'titular nombre', 'consignante nombre'] },
  { c: 'consignante_contacto', e: 'Contacto del consignante', s: ['consignante contacto', 'contacto consignante', 'telefono consignante', 'tel consignante'] },
  { c: 'precio', e: 'Precio', s: ['precio', 'precio venta', 'valor'] },
  { c: 'moneda', e: 'Moneda', s: ['moneda'] },
  { c: 'notas', e: 'Notas', s: ['notas', 'observaciones', 'obs', 'comentarios'] },
  // Venta (opcional)
  { c: 'cliente_nombre', e: 'Venta: cliente', s: ['cliente', 'cliente nombre', 'comprador', 'nombre cliente'], venta: true },
  { c: 'cliente_contacto', e: 'Venta: contacto del cliente', s: ['cliente contacto', 'contacto cliente', 'telefono cliente', 'contacto', 'telefono', 'tel'], venta: true },
  { c: 'fecha_venta', e: 'Venta: fecha de venta', s: ['fecha venta', 'fecha', 'fecha de venta'], venta: true },
  { c: 'fecha_entrega', e: 'Venta: fecha de entrega', s: ['fecha entrega', 'fecha estimada entrega', 'entrega', 'fecha de entrega'], venta: true },
  { c: 'estado_venta', e: 'Venta: estado', s: ['estado', 'estado venta'], venta: true },
  { c: 'vendedor', e: 'Venta: vendedor (nombre)', s: ['vendedor', 'vendedor nombre'], venta: true },
];

const norm = s => normTexto(s).replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------------
// Lectura de CSV / TSV / JSON
// ------------------------------------------------------------------
function leerCSV(texto) {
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
  return { columnas, datos: filasCSV.slice(1).map(f => Object.fromEntries(columnas.map((c, i) => [c, (f[i] ?? '').trim()]))) };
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

function adivinar(columnas) {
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
function fecha(v) {
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (m) {
    const a = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${a}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return null;
}
const tipo = v => {
  const n = norm(v);
  if (/moto/.test(n)) return 'moto';
  if (/camioneta|suv|pick/.test(n)) return 'camioneta';
  if (/utilitario|furgon/.test(n)) return 'utilitario';
  return 'auto';
};
const tenencia = v => (/consign/.test(norm(v)) ? 'consigna' : 'propio');
const moneda = v => (/us|dol|u\$s|u\$d/i.test(String(v)) || /\busd?\b|dolar/.test(norm(v)) ? 'USD' : 'ARS');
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

function convertir(dato, mapa) {
  const val = c => (mapa[c] ? String(dato[mapa[c]] ?? '').trim() : '');
  const anio = leerNum(val('anio'));
  const v = {
    dominio: normDominio(val('dominio')),
    tipo: mapa.tipo ? tipo(val('tipo')) : 'auto',
    marca: val('marca'), modelo: val('modelo'), version: val('version'),
    anio: anio && anio > 1900 && anio < 2100 ? anio : null,
    km: leerNum(val('km')),
    color: val('color'), combustible: val('combustible'), transmision: val('transmision'),
    tenencia: mapa.tenencia ? tenencia(val('tenencia')) : 'propio',
    titular: val('titular'), consignante_contacto: val('consignante_contacto'),
    precio: leerNum(val('precio')), moneda: mapa.moneda ? moneda(val('moneda')) : moneda(val('precio')),
    notas: val('notas'),
  };
  // "Renault Sandero 1.6" en una sola columna: separa la marca
  if (!v.marca && v.modelo.includes(' ')) {
    const dobles = ['mercedes benz', 'land rover', 'alfa romeo', 'aston martin', 'great wall'];
    const n = norm(v.modelo);
    const doble = dobles.find(d => n.startsWith(`${d} `));
    const corte = doble ? v.modelo.split(' ').slice(0, 2).join(' ').length : v.modelo.indexOf(' ');
    v.marca = v.modelo.slice(0, corte).trim();
    v.modelo = v.modelo.slice(corte).trim();
  }
  const conVenta = ['cliente_nombre', 'fecha_venta'].some(c => val(c));
  const venta = conVenta ? {
    cliente_nombre: val('cliente_nombre'), cliente_contacto: val('cliente_contacto'),
    fecha_venta: fecha(val('fecha_venta')) || hoy(), fecha_entrega: fecha(val('fecha_entrega')),
    estado: mapa.estado_venta ? estadoVenta(val('estado_venta')) : 'entregado',
    vendedor_id: vendedorId(val('vendedor')),
  } : null;
  return { v, venta };
}

// ------------------------------------------------------------------
// Pantalla
// ------------------------------------------------------------------
export default function importar(cont) {
  let leido = { columnas: [], datos: [] };
  let mapa = {};

  cont.innerHTML = `
    <a class="volver" href="#/ajustes">${icono('atras')} Ajustes</a>
    <h1>Importar vehículos</h1>
    <section class="tarjeta">
      <h2>Desde el CRM viejo (ej. Gala), sin poder descargar</h2>
      <ol class="pasos">
        <li>Tocá <b>Copiar código</b> (acá abajo).</li>
        <li>En otra pestaña de esta compu, abrí el CRM viejo y entrá a la <b>lista de vehículos</b> (stock). Si te deja elegir cuántos mostrar por página, poné el máximo.</li>
        <li>En esa pestaña apretá <b>F12</b> (en Mac: <b>Cmd + Option + J</b>) y elegí la pestaña <b>Console</b> (Consola).</li>
        <li>Hacé clic abajo de todo, pegá con <b>Ctrl + V</b> y apretá <b>Enter</b>. Si Chrome no te deja pegar, escribí <code>allow pasting</code> (o <code>permitir pegar</code>), Enter, y pegá de nuevo.</li>
        <li>Se descarga <b>autos-crm-viejo.tsv</b>. Si la lista tiene más páginas: pasá a la siguiente, volvé a la consola, apretá la <b>flecha arriba</b> y <b>Enter</b>. Se van juntando todos.</li>
        <li>Volvé acá, tocá <b>Elegir archivo</b> y elegí el <b>último</b> archivo descargado.</li>
      </ol>
      <p class="chico">El código solo lee la tabla que ves en pantalla (como copiarla a mano); no cambia nada del CRM viejo.</p>
      <div class="acciones"><button class="btn" id="copiar-codigo">Copiar código</button></div>
    </section>
    <section class="tarjeta">
      <h2>1. Elegí el archivo o pegá los datos</h2>
      <p class="chico">Sirve un archivo <b>CSV</b> (por ejemplo, el que descarga Supabase), un <b>JSON</b> (copia completa) o datos copiados de una planilla.</p>
      <div class="acciones">
        <label class="btn">${icono('descargar')} Elegir archivo<input type="file" id="archivo" accept=".csv,.tsv,.txt,.json,text/csv,application/json" hidden></label>
      </div>
      <div class="campo" style="margin-top:.8rem"><label for="pegar">…o pegá acá</label>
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
      <div class="tabla-cont"><table class="tabla" id="previa"></table></div>
      <div class="pila" style="margin-top:.8rem">
        <label class="check"><input type="checkbox" id="completar"> Si el dominio ya existe, completar los datos que le falten (no pisa lo ya cargado)</label>
        <label class="check"><input type="checkbox" id="ventas" checked> Crear también las ventas (cuando la fila tiene cliente o fecha de venta)</label>
      </div>
      <div class="acciones"><button class="btn btn-primario" id="importar">Importar</button></div>
      <p id="resultado" role="status"></p>
    </section>`;

  const $ = s => cont.querySelector(s);

  let listas = null;
  const elegirLista = nombre => {
    leido = aTabla(unir(nombre, listas));
    $('#leido').textContent = `Leí ${leido.datos.length} fila${leido.datos.length > 1 ? 's' : ''} de "${nombre}".`;
    mapa = adivinar(leido.columnas);
    dibujarMapa();
    previa();
  };
  $('#lista').addEventListener('change', e => elegirLista(e.target.value));

  const cargarTexto = texto => {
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

  const analizar = () => leido.datos.map(d => {
    const r = convertir(d, mapa);
    r.existe = r.v.dominio ? vehiculoPorDominio(r.v.dominio) : null;
    r.vacio = !r.v.dominio && !r.v.marca && !r.v.modelo;
    return r;
  });

  const previa = () => {
    const rs = analizar();
    const nuevos = rs.filter(r => !r.vacio && !r.existe).length;
    const existen = rs.filter(r => r.existe).length;
    const vacios = rs.filter(r => r.vacio).length;
    const conVenta = rs.filter(r => !r.vacio && r.venta).length;
    const repetidos = new Set();
    let dup = 0;
    for (const r of rs) { if (r.v.dominio) { if (repetidos.has(r.v.dominio)) dup++; repetidos.add(r.v.dominio); } }
    $('#resumen').innerHTML = `<ul class="lista-simple">
      <li><b>${nuevos}</b> vehículo${nuevos === 1 ? '' : 's'} nuevo${nuevos === 1 ? '' : 's'} para cargar</li>
      ${existen ? `<li><b>${existen}</b> ya existen en el CRM (por el dominio)</li>` : ''}
      ${conVenta ? `<li><b>${conVenta}</b> fila${conVenta === 1 ? '' : 's'} con datos de venta</li>` : ''}
      ${dup ? `<li class="naranja">${dup} dominio${dup === 1 ? '' : 's'} repetido${dup === 1 ? '' : 's'} en el archivo: se carga una sola vez</li>` : ''}
      ${vacios ? `<li class="naranja">${vacios} fila${vacios === 1 ? '' : 's'} sin dominio ni marca/modelo: se saltean</li>` : ''}
    </ul>`;
    const cols = ['dominio', 'marca', 'modelo', 'anio', 'km', 'tenencia', 'titular'];
    $('#previa').innerHTML = `<thead><tr><th></th>${cols.map(c => `<th>${esc(CAMPOS.find(f => f.c === c).e)}</th>`).join('')}<th>Venta</th></tr></thead>
      <tbody>${rs.slice(0, 8).map(r => `<tr>
        <td>${r.vacio ? '<span class="naranja">se saltea</span>' : r.existe ? 'ya existe' : 'nuevo'}</td>
        ${cols.map(c => `<td data-e="${esc(CAMPOS.find(f => f.c === c).e)}">${esc(r.v[c] ?? '')}</td>`).join('')}
        <td data-e="Venta">${r.venta ? esc(`${r.venta.cliente_nombre || 'sin nombre'} · ${r.venta.fecha_venta}`) : ''}</td>
      </tr>`).join('')}</tbody>`;
    $('#paso3').hidden = false;
    $('#importar').disabled = !rs.some(r => !r.vacio);
  };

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
  $('#copiar-codigo').onclick = async () => {
    if (await copiar(CODIGO_EXPORTAR)) aviso('Código copiado. Ahora pegalo en la consola del CRM viejo (paso 3 y 4).', 'ok', 6000);
    else aviso('No se pudo copiar. Probá de nuevo.', 'error');
  };

  $('#importar').onclick = () => {
    const completar = $('#completar').checked;
    const conVentas = $('#ventas').checked;
    const vistos = new Set();
    let creados = 0;
    let completados = 0;
    let ventas = 0;
    for (const r of analizar()) {
      if (r.vacio) continue;
      if (r.v.dominio) {
        if (vistos.has(r.v.dominio)) continue;
        vistos.add(r.v.dominio);
      }
      let id;
      if (r.existe) {
        id = r.existe.id;
        if (completar) {
          const faltan = {};
          for (const [k, val] of Object.entries(r.v)) {
            const actual = porId('vehiculos', id)[k];
            if ((actual === '' || actual === null || actual === undefined) && val !== '' && val !== null) faltan[k] = val;
          }
          if (Object.keys(faltan).length) { guardar('vehiculos', { id, ...faltan }); completados++; }
        }
      } else {
        id = uuid();
        guardar('vehiculos', { id, ...r.v, creado: new Date().toISOString() });
        creados++;
      }
      if (conVentas && r.venta && !ventaActivaDe(id)) {
        guardar('ventas', { id: uuid(), vehiculo_id: id, ...r.venta, interesado_id: null, notas: 'Importada del CRM anterior' });
        ventas++;
      }
    }
    $('#resultado').innerHTML = `<p class="nota bueno">Listo: ${creados} vehículo${creados === 1 ? '' : 's'} nuevo${creados === 1 ? '' : 's'}${completar ? `, ${completados} completado${completados === 1 ? '' : 's'}` : ''}${ventas ? ` y ${ventas} venta${ventas === 1 ? '' : 's'}` : ''}. Se están guardando (mirá el indicador "Guardado" arriba a la derecha). <a href="#/vehiculos">Ver vehículos</a></p>`;
    aviso('Importación hecha');
    previa();
  };
  return { actualizar() {} };
}
