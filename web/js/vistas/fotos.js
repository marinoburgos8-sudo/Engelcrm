// Fotos de varios autos juntos: prompt para bajarlas de los avisos y subida de todas las carpetas (o un ZIP).
import { filas, guardar, config, porId } from '../datos.js';
import { esc, copiar, aviso, fmtKm, cargarJSZip, enParalelo } from '../util.js';
import { enStockPropio, etiquetaVehiculo, nombreVehiculo } from '../negocio.js';
import { fotosDe, subirFoto } from '../componentes.js';
import { explicarError } from '../db.js';
import { icono } from '../iconos.js';
import { app } from '../estado-app.js';
import { agruparFotos, promptFotos } from '../fotos-lote.js';

const TIPOS = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif' };
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export default function fotos(cont) {
  const autos = () => filas('vehiculos').filter(enStockPropio).sort((a, b) => (a.creado < b.creado ? 1 : -1));
  const sinFotos = () => autos().filter(v => !fotosDe(v.id).length);
  let grupos = [];
  let miniaturas = [];
  let subiendo = false;

  cont.innerHTML = `
    <a class="volver" href="#/catalogo">${icono('atras')} Catálogo</a>
    <h1>Fotos de varios autos</h1>
    <section class="tarjeta">
      <h2>1. Bajá las fotos de tus avisos</h2>
      <ol class="pasos">
        <li>Tocá <b>Copiar prompt de fotos</b> y pegalo en la IA que usás. Tiene que poder abrir tus avisos y descargar archivos.</li>
        <li>Te da un <b>ZIP</b> o una carpeta, con las fotos de cada auto separadas.</li>
      </ol>
      <div id="fl-links"></div>
      <div class="campo fl-cuantos"><label for="fl-cuantos">Autos sin fotos</label><select id="fl-cuantos"></select></div>
      <div class="acciones separado"><button type="button" class="btn btn-primario" id="fl-copiar">Copiar prompt de fotos</button></div>
      <details class="separado"><summary>Ver el prompt</summary><textarea id="fl-prompt" rows="14" readonly aria-label="Prompt de fotos"></textarea></details>
    </section>
    <section class="tarjeta">
      <h2>2. Subilas todas juntas</h2>
      <p class="chico">Nada se sube hasta que lo confirmes. También sirven carpetas armadas por vos, con la patente en el nombre.</p>
      <div class="acciones">
        <label class="btn">${icono('subir')} Elegir ZIP o fotos<input type="file" id="fl-archivos" accept=".zip,application/zip,image/*" multiple hidden></label>
        <label class="btn">${icono('subir')} Elegir carpeta<input type="file" id="fl-carpeta" webkitdirectory hidden></label>
      </div>
      <div id="fl-previa" role="status"></div>
    </section>`;
  const $ = s => cont.querySelector(s);

  // ---- Prompt ----
  const dibujarPrompt = () => {
    const faltan = sinFotos();
    const antes = $('#fl-cuantos').value;
    $('#fl-cuantos').innerHTML = !faltan.length ? '<option value="0">Todos los autos ya tienen fotos</option>'
      : `${faltan.length > 3 ? '<option value="3">Probar primero con 3</option>' : ''}<option value="todos">Todos (${faltan.length})</option>`;
    if ([...$('#fl-cuantos').options].some(o => o.value === antes)) $('#fl-cuantos').value = antes;
    $('#fl-copiar').disabled = !faltan.length;
    const cuantos = $('#fl-cuantos').value;
    $('#fl-prompt').value = faltan.length ? promptFotos(cuantos === 'todos' ? faltan : faltan.slice(0, Number(cuantos)), config('avisos_ml'), config('avisos_mp')) : '';
    const sinLink = [['avisos_ml', 'MercadoLibre'], ['avisos_mp', 'Marketplace']].filter(([c]) => !config(c)).map(x => x[1]);
    $('#fl-links').innerHTML = sinLink.length ? `<p class="nota">Falta guardar el link de ${sinLink.join(' y de ')}. ${app.esAdmin
      ? 'Se carga en <a href="#/importar">Importar vehículos</a>.' : 'Lo carga un administrador en Ajustes.'} Si no, completalo donde dice [PEGAR LINK].</p>` : '';
  };
  $('#fl-cuantos').addEventListener('change', dibujarPrompt);
  $('#fl-copiar').onclick = async () => {
    if (await copiar($('#fl-prompt').value)) aviso('Prompt copiado. Pegalo en la IA.');
    else aviso('No se pudo copiar. Abrí "Ver el prompt" y copialo de ahí.', 'error');
  };

  // ---- Leer lo elegido: fotos sueltas, una carpeta o un ZIP ----
  const leer = async files => {
    const leidas = [];
    for (const f of files) {
      if (!/\.zip$/i.test(f.name)) { leidas.push({ ruta: f.webkitRelativePath || f.name, abrir: async () => f }); continue; }
      const JSZip = await cargarJSZip();
      const zip = await JSZip.loadAsync(f);
      for (const z of Object.values(zip.files)) {
        if (z.dir) continue;
        const nombre = z.name.split('/').pop();
        const tipo = TIPOS[nombre.split('.').pop().toLowerCase()];
        if (tipo) leidas.push({ ruta: z.name, abrir: async () => new File([await z.async('blob')], nombre, { type: tipo }) });
      }
    }
    return leidas;
  };
  const elegir = async e => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length || subiendo) return;
    $('#fl-previa').innerHTML = '<p class="chico">Leyendo las fotos…</p>';
    try {
      grupos = agruparFotos(await leer(files), autos());
    } catch (err) {
      grupos = [];
      $('#fl-previa').innerHTML = `<p class="error">No pude leer el archivo: ${esc(explicarError(err))}</p>`;
      return;
    }
    // Los que ya tienen fotos vienen sin tildar, para no repetirlas
    for (const g of grupos) { g.auto = g.vehiculo?.id || ''; g.subir = !!g.auto && !fotosDe(g.auto).length; }
    dibujarPrevia();
  };
  $('#fl-archivos').addEventListener('change', elegir);
  $('#fl-carpeta').addEventListener('change', elegir);

  // ---- Vista previa ----
  const elegidos = () => grupos.filter(g => g.subir && g.auto);
  const soltarMiniaturas = () => { miniaturas.forEach(u => URL.revokeObjectURL(u)); miniaturas = []; };
  const textoAuto = v => [etiquetaVehiculo(v), fmtKm(v.km), v.color].filter(Boolean).join(' · ');
  const dibujarPrevia = () => {
    soltarMiniaturas();
    if (!grupos.length) { $('#fl-previa').innerHTML = '<p class="error">No encontré fotos JPG, PNG o WEBP en lo que elegiste.</p>'; return; }
    const lista = autos();
    const sinAuto = grupos.filter(g => !g.auto).length;
    $('#fl-previa').innerHTML = `
      <h3>Revisá antes de subir</h3>
      ${sinAuto ? `<p class="nota">${plural(sinAuto, 'carpeta no dice', 'carpetas no dicen')} de qué auto es. Elegilo en la lista o dejala sin subir.</p>` : ''}
      <ul class="lista-simple fl-lista">${grupos.map((g, i) => `<li data-g="${i}">
        <span class="fl-mini">${icono('foto')}</span>
        <div class="fl-datos">
          <div class="campo"><label for="fl-auto-${i}">${esc(g.nombre)} · ${plural(g.fotos.length, 'foto', 'fotos')}</label>
            <select id="fl-auto-${i}" data-auto><option value="">— Elegí el auto —</option>${lista.map(v => `<option value="${v.id}" ${v.id === g.auto ? 'selected' : ''}>${esc(textoAuto(v))}</option>`).join('')}</select></div>
          <label class="check"><input type="checkbox" data-subir> Subir estas fotos</label>
          <small class="naranja" data-aviso></small>
        </div></li>`).join('')}</ul>
      <label class="check separado"><input type="checkbox" id="fl-publicar"> Mostrar estos autos en el catálogo cuando terminen de subir</label>
      <div class="acciones separado"><button type="button" class="btn btn-primario" id="fl-subir"></button></div>
      <div id="fl-avance"></div>`;
    refrescar();
    // La primera foto de cada carpeta, para comprobar de un vistazo que es ese auto
    grupos.forEach(async (g, i) => {
      try {
        const url = URL.createObjectURL(await g.fotos[0].abrir());
        const mini = $(`[data-g="${i}"] .fl-mini`);
        if (!mini || grupos[i] !== g) { URL.revokeObjectURL(url); return; }
        miniaturas.push(url);
        const img = document.createElement('img');
        img.alt = '';
        img.onload = () => mini.replaceChildren(img);
        img.src = url;
      } catch { /* sin miniatura: queda el dibujo */ }
    });
  };
  const refrescar = () => {
    const repetidos = new Set();
    grupos.forEach((g, i) => {
      const li = $(`[data-g="${i}"]`);
      const ya = g.auto ? fotosDe(g.auto).length : 0;
      const otra = g.auto && g.subir && repetidos.has(g.auto);
      if (g.auto && g.subir) repetidos.add(g.auto);
      li.querySelector('[data-subir]').checked = g.subir;
      li.querySelector('[data-subir]').disabled = !g.auto;
      li.querySelector('[data-aviso]').textContent = otra ? 'Otra carpeta de la lista va al mismo auto.'
        : ya ? `Este auto ya tiene ${plural(ya, 'foto', 'fotos')}: si las subís, se suman.` : '';
    });
    const n = elegidos().reduce((s, g) => s + g.fotos.length, 0);
    $('#fl-subir').disabled = !n;
    $('#fl-subir').textContent = n ? `Subir ${plural(n, 'foto', 'fotos')} de ${plural(new Set(elegidos().map(g => g.auto)).size, 'auto', 'autos')}` : 'Subir fotos';
  };
  $('#fl-previa').addEventListener('change', e => {
    const g = grupos[e.target.closest('[data-g]')?.dataset.g];
    if (!g) return;
    if (e.target.matches('[data-auto]')) { g.auto = e.target.value; g.subir = !!g.auto && !fotosDe(g.auto).length; }
    if (e.target.matches('[data-subir]')) g.subir = e.target.checked;
    refrescar();
  });

  // ---- Subir ----
  const huella = async f => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()))].join();
  const cerrar = e => { e.preventDefault(); e.returnValue = ''; };
  $('#fl-previa').addEventListener('click', async e => {
    if (!e.target.closest('#fl-subir') || subiendo) return;
    const publicar = $('#fl-publicar').checked;
    const lista = elegidos();
    const siguiente = new Map(); // auto -> lugar de la proxima foto
    const tareas = lista.flatMap(g => g.fotos.map(foto => {
      const orden = siguiente.get(g.auto) ?? Math.max(-1, ...fotosDe(g.auto).map(f => f.orden)) + 1;
      siguiente.set(g.auto, orden + 1);
      return { auto: g.auto, foto, orden };
    }));
    subiendo = true;
    for (const el of cont.querySelectorAll('#fl-previa input, #fl-previa select, #fl-subir, #fl-archivos, #fl-carpeta')) el.disabled = true;
    window.addEventListener('beforeunload', cerrar);
    let hechas = 0;
    let repetidas = 0;
    const listas = new Map(); // auto -> cuantas se subieron
    const fallidas = [];
    const vistas = new Set();
    const pintar = () => {
      const el = $('#fl-avance');
      if (el) el.innerHTML = `<p><b>Subiendo ${hechas} de ${tareas.length}</b>. No cierres esta página.</p><progress class="barra-avance" max="${tareas.length}" value="${hechas}"></progress>`;
    };
    pintar();
    try {
      await enParalelo(tareas, 3, async t => {
        try {
          const f = await t.foto.abrir();
          const k = `${t.auto}:${await huella(f)}`;
          if (vistas.has(k)) repetidas++;
          else {
            vistas.add(k);
            await subirFoto(t.auto, f, t.orden);
            listas.set(t.auto, (listas.get(t.auto) || 0) + 1);
          }
        } catch (err) {
          fallidas.push(`${t.foto.ruta} (${explicarError(err)})`);
        }
        hechas++;
        pintar();
      });
    } finally {
      subiendo = false;
      window.removeEventListener('beforeunload', cerrar);
    }
    if (publicar) for (const id of listas.keys()) if (porId('vehiculos', id)) guardar('vehiculos', { id, publicado: true });
    const total = [...listas.values()].reduce((s, n) => s + n, 0);
    aviso(`Fotos: ${plural(total, 'subida', 'subidas')} de ${tareas.length}`, fallidas.length ? 'error' : 'ok');
    grupos = [];
    soltarMiniaturas();
    if (!cont.contains($('#fl-previa'))) return; // se fue a otra pantalla mientras subian
    $('#fl-archivos').disabled = $('#fl-carpeta').disabled = false;
    $('#fl-previa').innerHTML = `<div class="nota ${fallidas.length ? '' : 'bueno'}"><b>Se ${total === 1 ? 'subió 1 foto' : `subieron ${total} fotos`} de ${plural(listas.size, 'auto', 'autos')}.</b>
      ${repetidas ? `<br>${plural(repetidas, 'estaba repetida', 'estaban repetidas')} y no se ${repetidas === 1 ? 'subió' : 'subieron'}.` : ''}
      ${publicar && listas.size ? '<br>Ya se muestran en el catálogo.' : ''}</div>
      ${fallidas.length ? `<p class="error">No se pudieron subir:</p><ul class="chico">${fallidas.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <ul class="lista-simple">${[...listas].map(([id, n]) => `<li><a href="#/vehiculo/${esc(id)}/publicar">${esc(nombreVehiculo(porId('vehiculos', id)))}</a> <small>${plural(n, 'foto', 'fotos')}</small></li>`).join('')}</ul>
      <div class="acciones separado"><a class="btn" href="#/catalogo">Ver Catálogo</a></div>`;
    dibujarPrompt();
  });

  dibujarPrompt();
  return { actualizar(tabla) { if (['vehiculos', 'fotos', 'ventas', 'config'].includes(tabla) && !subiendo) dibujarPrompt(); } };
}
