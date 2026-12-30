import { filas, guardar, borrar, porId } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, normDominio, normTexto, dominioValido, uuid, copiar, aviso, confirmar, $$, urlSegura } from '../util.js';
import { INFRACCION_ESTADOS } from '../constantes.js';
import { dominioHTML, vehiculoPorDominio, nombreVehiculo } from '../negocio.js';
import { camposHTML, enlazar, buscadorDominio, redibujarSiLibre, insignia } from '../componentes.js';
import { analizarArchivo, aplicarPlan, explicarLectura, esPDF } from '../multas-carga.js';
import { planCarga, textoARBA } from '../multas-pdf.js';

const filtro = { estado: 'pendientes', texto: '' };
const abiertos = new Set();

export default function infracciones(cont, [dominioIni = '']) {
  const dIni = normDominio(decodeURIComponent(dominioIni));
  if (dIni) filtro.texto = dIni;
  cont.innerHTML = `
    <h1>Infracciones</h1>
    <section class="tarjeta">
      <h2>Consultar multas</h2>
      <p class="chico">"Consultar" copia el dominio y abre la página: pegalo ahí (casi todas piden captcha, por eso no se puede hacer solo).</p>
      <div class="campo"><label for="dom-consulta">Dominio a consultar</label><input id="dom-consulta" value="${esc(dIni)}" placeholder="AB123CD"></div>
      <div class="botonera" id="municipios"></div>
    </section>
    <section class="tarjeta">
      <h2>Leer multas desde un PDF</h2>
      <p class="chico">Elegí uno o varios PDF de multas (los que descargás de la página de consulta o te manda el gestor). Se leen acá mismo, sin mandarlos a ningún lado,
        y te muestra lo que encontró para que lo revises antes de cargarlo. Si el PDF no dice la patente, se usa la del nombre del archivo (ej. <code>AB123CD - multas.pdf</code>) o la que pongas acá.</p>
      <div class="fila-ml">
        <div class="campo"><label for="pdf-dom">Dominio (si el PDF no lo dice)</label><input id="pdf-dom" value="${esc(dIni)}" placeholder="AB123CD"></div>
        <label class="btn btn-primario">${icono('adjunto')} Elegir PDF<input type="file" id="pdf-multas" accept="application/pdf,.pdf" multiple hidden></label>
      </div>
      <div id="vista-pdf"></div>
    </section>
    <section class="tarjeta">
      <h2>Cargar infracciones a mano</h2>
      <form id="form-nueva" class="grilla">
        <div class="campo"><label for="n-dom">Dominio</label><input id="n-dom" value="${esc(dIni)}" required></div>
        <div class="campo"><label for="n-mun">Municipio / jurisdicción</label><input id="n-mun" list="lista-mun"><datalist id="lista-mun"></datalist></div>
        <div class="campo"><label for="n-cant">Cantidad</label><input id="n-cant" type="number" min="1" value="1"></div>
        <div class="campo"><label for="n-est">Estado</label><select id="n-est">${Object.entries(INFRACCION_ESTADOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>
        <div class="campo"><label for="n-resp">Quién las resuelve</label><input id="n-resp" placeholder="Ej: gestor, cliente, nosotros"></div>
        <div class="campo"><button class="btn btn-primario" type="submit">+ Agregar</button></div>
      </form>
    </section>
    <div class="filtros">
      <input type="search" id="buscar" placeholder="Buscar dominio" value="${esc(filtro.texto)}" aria-label="Buscar dominio">
      <select id="estado" aria-label="Mostrar"><option value="pendientes">Sin resolver</option><option value="todas">Todas</option></select>
    </div>
    <div id="lista"></div>`;
  cont.querySelector('#estado').value = filtro.estado;

  const municipios = () => {
    const ms = [...filas('municipios')].sort((a, b) => a.orden - b.orden);
    cont.querySelector('#municipios').innerHTML = ms.length
      ? ms.map(m => `<button class="btn" data-url="${esc(m.url)}">${icono('buscar')} ${esc(m.nombre)}</button>`).join('')
      : '<p class="chico">No hay páginas cargadas. Un administrador las agrega en Ajustes.</p>';
    const nombres = new Set([...ms.map(m => m.nombre), ...filas('infracciones').map(i => i.municipio)].filter(Boolean));
    cont.querySelector('#lista-mun').innerHTML = [...nombres].map(n => `<option value="${esc(n)}">`).join('');
  };
  cont.querySelector('#municipios').addEventListener('click', async e => {
    const b = e.target.closest('[data-url]');
    if (!b) return;
    const d = normDominio(cont.querySelector('#dom-consulta').value);
    const url = urlSegura(b.dataset.url);
    if (url) window.open(url, '_blank', 'noopener');
    if (d && (await copiar(d))) aviso(`Dominio ${d} copiado: pegalo en la página`);
  });

  buscadorDominio(cont.querySelector('#n-dom'));
  buscadorDominio(cont.querySelector('#dom-consulta'));
  cont.querySelector('#form-nueva').onsubmit = async e => {
    e.preventDefault();
    const dominio = normDominio(cont.querySelector('#n-dom').value);
    if (!dominio) { aviso('Falta el dominio', 'error'); return; }
    const municipio = cont.querySelector('#n-mun').value.trim();
    const cantidad = Math.max(1, Math.round(Number(cont.querySelector('#n-cant').value)) || 1);
    const estado = cont.querySelector('#n-est').value;
    const responsable = cont.querySelector('#n-resp').value.trim();
    // Las mismas cargadas dos veces se contarian dobles
    const sinResolver = x => x === 'impaga' || x === 'en_gestion';
    const ya = sinResolver(estado) && filas('infracciones').find(i => i.dominio === dominio && sinResolver(i.estado) && normTexto(i.municipio) === normTexto(municipio));
    if (ya) {
      if (!await confirmar(`${dominio} ya tiene ${ya.cantidad} sin resolver${municipio ? ` en ${municipio}` : ''}. ¿Le sumo ${cantidad} más?`, `Sí, quedan ${ya.cantidad + cantidad}`)) return;
      guardar('infracciones', { id: ya.id, cantidad: ya.cantidad + cantidad, ...(responsable && { responsable }) });
    } else {
      guardar('infracciones', { id: uuid(), dominio, municipio, cantidad, estado, responsable, detalles: '', creado: new Date().toISOString() });
    }
    cont.querySelector('#n-mun').value = '';
    cont.querySelector('#n-cant').value = '1';
    if (dominioValido(dominio)) aviso('Infracciones cargadas');
    else aviso(`Infracciones cargadas. Ojo: ${dominio} no parece una patente argentina, revisala.`, 'info', 7000);
  };

  // ---- Lectura de PDF ----
  const vistaPdf = cont.querySelector('#vista-pdf');
  let leidas = [];
  cont.querySelector('#pdf-multas').addEventListener('change', async e => {
    const files = [...e.target.files].filter(esPDF);
    e.target.value = '';
    if (!files.length) { aviso('Elegí archivos PDF', 'error'); return; }
    vistaPdf.innerHTML = '<p class="chico">Leyendo…</p>';
    const dom = normDominio(cont.querySelector('#pdf-dom').value);
    const res = [];
    for (const f of files) res.push(await analizarArchivo(f, dom));
    leidas = res.flatMap(r => r.grupos.map(g => ({ ...g, jurisdiccion: g.jurisdiccion === 'Sin jurisdicción' ? '' : g.jurisdiccion, archivo: r.archivo, incluir: true })));
    const problemas = res.map(r => [r.archivo, explicarLectura(r) || (r.arba ? textoARBA(r.arba) : '')]).filter(([, m]) => m);
    dibujarPdf(problemas);
  });
  const dibujarPdf = (problemas = []) => {
    const plan = planCarga(leidas.map(g => ({ ...g, dominio: normDominio(g.dominio) })), filas('infracciones'), '');
    const valida = (g, i) => g.incluir && normDominio(g.dominio) && g.jurisdiccion.trim() && plan[i];
    const n = leidas.filter(valida).length;
    vistaPdf.innerHTML = `${problemas.map(([a, m]) => `<p class="nota"><b>${esc(a)}:</b> ${esc(m)}</p>`).join('')}
      ${leidas.length ? `<p class="chico">Revisá y corregí lo que haga falta. Si ya hay una sin resolver del mismo dominio y jurisdicción, se actualiza (no se duplica).</p>
      <div class="tabla-cont"><table class="tabla tabla-ml tabla-multas-pdf">
        <thead><tr><th>Cargar</th><th>Dominio</th><th>Jurisdicción</th><th>Cantidad</th><th>Actas</th><th></th></tr></thead>
        <tbody>${leidas.map((g, i) => `<tr data-i="${i}">
          <td data-e="Cargar"><input type="checkbox" data-k="incluir" ${g.incluir ? 'checked' : ''} aria-label="Cargar esta fila"></td>
          <td data-e="Dominio"><input data-k="dominio" value="${esc(g.dominio)}" placeholder="Falta" aria-label="Dominio"></td>
          <td data-e="Jurisdicción"><input data-k="jurisdiccion" value="${esc(g.jurisdiccion)}" list="lista-mun" placeholder="Falta" aria-label="Jurisdicción"></td>
          <td data-e="Cantidad">${g.cantidad ? `<input data-k="cantidad" type="number" min="1" value="${g.cantidad}" aria-label="Cantidad">` : '0'}</td>
          <td data-e="Actas"><small class="chico">${g.arba ? esc(textoARBA(g.arba)) : esc(g.actas.slice(0, 4).map(a => [a.nro && `Acta ${a.nro}`, a.fecha, a.monto].filter(Boolean).join(' · ')).join(' / '))}${g.actas.length > 4 ? ' …' : ''}</small>
            <small class="chico">${esc(g.archivo)}</small></td>
          <td>${!normDominio(g.dominio) || !g.jurisdiccion.trim() ? insignia('Completá', 'impaga')
            : !plan[i] ? insignia('Sin deuda', 'ok') : plan[i].salda ? insignia('Se marca pagada', 'bueno')
              : plan[i].nuevo ? insignia('Nueva', 'bueno') : insignia(`Actualiza (tenía ${plan[i].antes})`, 'gris')}</td>
        </tr>`).join('')}</tbody></table></div>
      <div class="acciones">${n ? `<button type="button" class="btn btn-primario" id="cargar-pdf">Cargar ${n} fila${n === 1 ? '' : 's'}</button>` : ''}
        <button type="button" class="btn" id="descartar-pdf">Descartar</button></div>` : ''}`;
  };
  vistaPdf.addEventListener('change', e => {
    const tr = e.target.closest('tr[data-i]');
    if (!tr) return;
    const g = leidas[tr.dataset.i];
    const k = e.target.dataset.k;
    g[k] = k === 'incluir' ? e.target.checked : k === 'cantidad' ? Math.max(1, Number(e.target.value) || 1) : k === 'dominio' ? normDominio(e.target.value) : e.target.value.trim();
    dibujarPdf();
  });
  vistaPdf.addEventListener('click', e => {
    if (e.target.closest('#descartar-pdf')) { leidas = []; vistaPdf.innerHTML = ''; return; }
    if (!e.target.closest('#cargar-pdf')) return;
    const elegidas = leidas.filter(g => g.incluir && normDominio(g.dominio) && g.jurisdiccion.trim())
      .map(g => ({ ...g, dominio: normDominio(g.dominio), jurisdiccion: g.jurisdiccion.trim() }));
    // Cada archivo deja su nombre en los detalles
    let n = 0;
    for (const archivo of new Set(elegidas.map(g => g.archivo))) {
      const plan = planCarga(elegidas.filter(g => g.archivo === archivo), filas('infracciones'), archivo).filter(Boolean);
      aplicarPlan(plan);
      n += plan.length;
    }
    aviso(`Listo: ${n} fila${n === 1 ? '' : 's'} cargada${n === 1 ? '' : 's'} en Infracciones`);
    leidas = [];
    vistaPdf.innerHTML = '';
  });
  buscadorDominio(cont.querySelector('#pdf-dom'));

  const lista = cont.querySelector('#lista');
  const dibujar = () => {
    const d = normDominio(filtro.texto);
    const pend = i => i.estado === 'impaga' || i.estado === 'en_gestion';
    const todas = filas('infracciones').filter(i => !d || i.dominio.includes(d));
    const grupos = {};
    for (const i of todas) (grupos[i.dominio] ??= []).push(i);
    const dominios = Object.keys(grupos)
      .filter(k => filtro.estado === 'todas' || grupos[k].some(pend))
      .sort();
    if (!dominios.length) {
      lista.innerHTML = `<p class="vacio">${filas('infracciones').length ? 'No hay infracciones con ese filtro.' : 'No hay infracciones cargadas.'}</p>`;
      return;
    }
    lista.innerHTML = dominios.map(dom => {
      const items = grupos[dom].sort((a, b) => a.municipio.localeCompare(b.municipio));
      const v = vehiculoPorDominio(dom);
      const total = items.filter(pend).reduce((a, i) => a + i.cantidad, 0);
      return `<section class="tarjeta grupo-multas">
        <h2>${dominioHTML(dom)} ${v ? `<small><a href="#/vehiculo/${v.id}">${esc(nombreVehiculo(v))}</a></small>` : ''}
          ${total ? insignia(`${total} sin resolver`, 'impaga') : insignia('Resueltas', 'ok')}</h2>
        ${items.map(i => `<div class="fila-multa" data-id="${i.id}">
          ${camposHTML(i, [
            { c: 'municipio', e: 'Municipio' },
            { c: 'cantidad', e: 'Cantidad', tipo: 'num', obligatorio: true },
            { c: 'estado', e: 'Estado', tipo: 'select', opciones: INFRACCION_ESTADOS },
            { c: 'responsable', e: 'Quién las resuelve' },
          ])}
          <div class="acciones">
            <button class="btn btn-chico" data-detalles>${abiertos.has(i.id) ? 'Ocultar detalles' : `Ver detalles${i.detalles ? ' •' : ''}`}</button>
            <button class="btn btn-chico btn-peligro" data-borrar>Borrar</button>
          </div>
          <div class="detalles" ${abiertos.has(i.id) ? '' : 'hidden'}>${camposHTML(i, [{ c: 'detalles', e: 'Detalles (actas, fechas, montos, gestiones…)', tipo: 'textarea', ancho: 'full' }])}</div>
        </div>`).join('')}
      </section>`;
    }).join('');
    for (const f of $$('.fila-multa', lista)) enlazar(f, 'infracciones', { id: f.dataset.id });
  };
  lista.addEventListener('click', async e => {
    const fila = e.target.closest('.fila-multa');
    if (!fila) return;
    const id = fila.dataset.id;
    if (e.target.closest('[data-detalles]')) {
      if (abiertos.has(id)) abiertos.delete(id); else abiertos.add(id);
      const det = fila.querySelector('.detalles');
      det.hidden = !abiertos.has(id);
      e.target.textContent = abiertos.has(id) ? 'Ocultar detalles' : 'Ver detalles';
    }
    if (e.target.closest('[data-borrar]')) {
      const i = porId('infracciones', id);
      if (await confirmar(`¿Borrar las infracciones de ${i.municipio || 'este registro'} (${i.dominio})?`, 'Borrar')) borrar('infracciones', i);
    }
  });
  cont.querySelector('#buscar').addEventListener('input', e => { filtro.texto = e.target.value; dibujar(); });
  cont.querySelector('#estado').addEventListener('change', e => { filtro.estado = e.target.value; dibujar(); });

  municipios();
  dibujar();
  return {
    actualizar(tabla) {
      if (tabla === 'municipios') municipios();
      if (tabla === 'infracciones' || tabla === 'vehiculos') redibujarSiLibre(lista, dibujar);
    },
  };
}
