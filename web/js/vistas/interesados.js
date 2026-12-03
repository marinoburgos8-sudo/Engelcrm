import { filas, guardar } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, normTexto, fmtFecha, hoy, dialogo, uuid, aCSV, descargarBlob, linkWhatsApp, diasHasta } from '../util.js';
import { INTERESADO_TIPOS, ORIGENES, estadoInteresado } from '../constantes.js';
import {
  textoBusqueda, textoOferta, autosPara, oferentesPara, compradoresPara, interesadoActivo, tieneBusqueda, esOferente,
} from '../negocio.js';
import { insignia } from '../componentes.js';
import { app } from '../estado-app.js';

const filtro = { texto: '', estado: 'activos', tipo: 'todos' };

// Cuantas coincidencias tiene (autos/vendedores para un comprador, compradores para quien vende)
export function cantidadCoincidencias(i) {
  if (!interesadoActivo(i)) return 0;
  return esOferente(i) ? (i.vehiculo_id ? 0 : compradoresPara(i).length) : autosPara(i).length + oferentesPara(i).length;
}

export default function interesados(cont, [estado] = []) {
  if (estado) { filtro.estado = estado; filtro.tipo = 'todos'; filtro.texto = ''; }
  cont.innerHTML = `
    <div class="cabecera">
      <h1>Interesados</h1>
      <div class="acciones">
        <button class="btn" id="csv">${icono('descargar')} CSV</button>
        <button class="btn btn-primario" id="nuevo">+ Nuevo interesado</button>
      </div>
    </div>
    <p class="chico">Gente que <b>quiere comprar</b> (y qué busca) o que <b>quiere vender / dejar en consigna</b> (y qué auto tiene).
      Cuando coinciden, aparece una <a href="#/oportunidades">oportunidad</a> y se le avisa al vendedor responsable.</p>
    <nav class="pestanas" id="tipos">
      <a href="#" data-tipo="todos">Todos</a><a href="#" data-tipo="compra">Quieren comprar</a><a href="#" data-tipo="vende">Quieren vender</a>
    </nav>
    <div class="filtros">
      <input type="search" id="buscar" placeholder="Buscar por nombre, teléfono o auto" value="${esc(filtro.texto)}" aria-label="Buscar">
      <select id="estado" aria-label="Mostrar">
        <option value="activos">Activos</option>
        <option value="coinciden">Con coincidencias</option>
        <option value="hoy">Para contactar hoy</option>
        <option value="mios">Míos</option>
        <option value="cerrados">Cerrados</option>
        <option value="perdido">Perdidos</option>
        <option value="todos">Todos</option>
      </select>
    </div>
    <div id="lista"></div>`;
  cont.querySelector('#estado').value = filtro.estado;
  const lista = cont.querySelector('#lista');
  const pestanas = () => cont.querySelectorAll('#tipos a').forEach(a => a.classList.toggle('activa', a.dataset.tipo === filtro.tipo));

  const dibujar = () => {
    const t = normTexto(filtro.texto);
    const is = filas('interesados')
      .filter(i => filtro.tipo === 'todos' || (i.tipo || 'compra') === filtro.tipo)
      .filter(i => {
        switch (filtro.estado) {
          case 'todos': return true;
          case 'activos': return interesadoActivo(i);
          case 'coinciden': return cantidadCoincidencias(i) > 0;
          case 'hoy': return interesadoActivo(i) && i.proximo_contacto && i.proximo_contacto <= hoy();
          case 'mios': return interesadoActivo(i) && i.vendedor_id === app.usuario.userId;
          case 'cerrados': return i.estado === 'compro';
          default: return i.estado === filtro.estado;
        }
      })
      .filter(i => !t || normTexto(`${i.nombre} ${i.telefono} ${i.email} ${textoBusqueda(i)} ${textoOferta(i)} ${i.notas}`).includes(t))
      .sort((a, b) => (a.creado < b.creado ? 1 : -1));
    if (!is.length) {
      lista.innerHTML = `<p class="vacio">${filas('interesados').length ? 'No hay interesados con ese filtro.' : 'Todavía no hay interesados. Tocá "+ Nuevo interesado".'}</p>`;
      return;
    }
    lista.innerHTML = `<div class="tarjeta" style="padding-top:6px;padding-bottom:6px"><ul class="lista-filas">${is.map(i => {
      const n = cantidadCoincidencias(i);
      const vende = esOferente(i);
      const dias = diasHasta(i.proximo_contacto);
      const meta = [estadoInteresado(i), ORIGENES[i.origen] || i.origen].filter(Boolean);
      return `<li class="fila-persona">
        <div class="crece">
          <div class="persona-cab"><a class="persona-nombre" href="#/interesado/${i.id}">${esc(i.nombre || 'Sin nombre')}</a>
            ${insignia(vende ? 'Vende' : 'Compra', vende ? 'violeta' : 'stock')}</div>
          <div class="persona-busca">${vende ? `Ofrece: ${esc(textoOferta(i))}` : `Busca: ${esc(textoBusqueda(i))}`}</div>
          <div class="persona-meta">${meta.map(esc).join(' · ')}${i.proximo_contacto && interesadoActivo(i)
            ? ` · <span class="${dias <= 0 ? 'rojo' : ''}">Contactar ${dias === 0 ? 'hoy' : dias < 0 ? `desde el ${fmtFecha(i.proximo_contacto)}` : `el ${fmtFecha(i.proximo_contacto)}`}</span>` : ''}</div>
        </div>
        <div class="persona-acc">
          ${n ? insignia(`${n} coincidencia${n > 1 ? 's' : ''}`, 'bueno') : ''}
          ${i.telefono ? `<a class="btn btn-chico btn-wa-suave" href="${esc(linkWhatsApp(i.telefono))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
        </div>
      </li>`;
    }).join('')}</ul></div>`;
  };

  cont.querySelector('#tipos').addEventListener('click', e => {
    const a = e.target.closest('[data-tipo]');
    if (!a) return;
    e.preventDefault();
    filtro.tipo = a.dataset.tipo;
    pestanas();
    dibujar();
  });
  cont.querySelector('#buscar').addEventListener('input', e => { filtro.texto = e.target.value; dibujar(); });
  cont.querySelector('#estado').addEventListener('change', e => { filtro.estado = e.target.value; dibujar(); });
  cont.querySelector('#nuevo').onclick = () => nuevoInteresado(filtro.tipo === 'vende' ? 'vende' : 'compra');
  cont.querySelector('#csv').onclick = exportarCSV;
  pestanas();
  dibujar();
  return { actualizar: dibujar };
}

export async function nuevoInteresado(tipo = 'compra') {
  const r = await dialogo({
    titulo: 'Nuevo interesado',
    aceptar: 'Crear',
    campos: [
      { nombre: 'tipo', etiqueta: '¿Qué quiere hacer?', tipo: 'select', opciones: INTERESADO_TIPOS, valor: tipo },
      { nombre: 'nombre', etiqueta: 'Nombre', requerido: true },
      { nombre: 'telefono', etiqueta: 'Teléfono / WhatsApp', tipo: 'tel' },
      { nombre: 'origen', etiqueta: '¿De dónde vino?', tipo: 'select', opciones: ORIGENES, valor: 'salon' },
    ],
  });
  if (!r) return;
  const id = uuid();
  guardar('interesados', {
    id, tipo: r.tipo, nombre: r.nombre, telefono: r.telefono, origen: r.origen, estado: 'nuevo',
    vendedor_id: app.usuario.userId, b_moneda: 'ARS', v_moneda: 'ARS', v_tipo: 'auto', creado: new Date().toISOString(),
  });
  location.hash = `#/interesado/${id}`;
}

function exportarCSV() {
  const blob = aCSV(filas('interesados'), [
    [i => (esOferente(i) ? 'Vende' : 'Compra'), 'Tipo'], ['nombre', 'Nombre'], ['telefono', 'Teléfono'], ['email', 'Email'],
    [i => ORIGENES[i.origen], 'Origen'], [i => estadoInteresado(i), 'Estado'], ['proximo_contacto', 'Próximo contacto'],
    [i => (esOferente(i) ? textoOferta(i) : tieneBusqueda(i) ? textoBusqueda(i) : ''), 'Busca / ofrece'],
    [i => cantidadCoincidencias(i), 'Coincidencias'], ['notas', 'Notas'],
  ]);
  descargarBlob(blob, `interesados-${hoy()}.csv`);
}
