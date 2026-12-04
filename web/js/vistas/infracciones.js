import { filas, guardar, borrar, porId } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, normDominio, uuid, copiar, aviso, confirmar, $$, urlSegura } from '../util.js';
import { INFRACCION_ESTADOS } from '../constantes.js';
import { dominioHTML, vehiculoPorDominio, nombreVehiculo } from '../negocio.js';
import { camposHTML, enlazar, buscadorDominio, redibujarSiLibre, insignia } from '../componentes.js';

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
      <h2>Cargar infracciones</h2>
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
  cont.querySelector('#form-nueva').onsubmit = e => {
    e.preventDefault();
    const dominio = normDominio(cont.querySelector('#n-dom').value);
    if (!dominio) { aviso('Falta el dominio', 'error'); return; }
    guardar('infracciones', {
      id: uuid(), dominio, municipio: cont.querySelector('#n-mun').value.trim(),
      cantidad: Math.max(1, Number(cont.querySelector('#n-cant').value) || 1), estado: cont.querySelector('#n-est').value,
      responsable: cont.querySelector('#n-resp').value.trim(), detalles: '', creado: new Date().toISOString(),
    });
    cont.querySelector('#n-mun').value = '';
    cont.querySelector('#n-cant').value = '1';
    aviso('Infracciones cargadas');
  };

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
            { c: 'cantidad', e: 'Cantidad', tipo: 'num' },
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
