import { filas, guardar } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, normTexto, encuentra, fmtFecha, hoy, diaLocal, dialogo, uuid, aCSV, descargarBlob, linkWhatsApp } from '../util.js';
import { INTERESADO_TIPOS, ORIGENES, estadoInteresado } from '../constantes.js';
import {
  textoBusqueda, textoOferta, autosPara, oferentesPara, compradoresPara, interesadoActivo, tieneBusqueda, esOferente, interesadoPorTelefono,
} from '../negocio.js';
import { insignia, revisarHTML, enlazarRevisar } from '../componentes.js';
import { revisarInteresado } from '../revisar.js';
import { filtroVisibles, ultimoContacto, MEDIOS } from '../contactos.js';
import { app } from '../estado-app.js';
import { fechasDeContacto, cuandoContactar } from '../agenda.js';

const filtro = { texto: '', estado: 'activos', tipo: 'todos' };

// Cuantas coincidencias tiene (autos/vendedores para un comprador, compradores para quien vende)
export function cantidadCoincidencias(i) {
  if (!interesadoActivo(i)) return 0;
  if (esOferente(i)) return i.vehiculo_id ? 0 : compradoresPara(i).length;
  return autosPara(i).length + oferentesPara(i).length;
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
        <option value="revisar">Datos para revisar</option>
        <option value="cerrados">Cerrados</option>
        <option value="perdido">Perdidos</option>
        <option value="descartados">Descartados</option>
        <option value="todos">Todos</option>
      </select>
    </div>
    <div id="lista"></div>`;
  cont.querySelector('#estado').value = filtro.estado;
  const lista = cont.querySelector('#lista');
  const pestanas = () => cont.querySelectorAll('#tipos a').forEach(a => a.classList.toggle('activa', a.dataset.tipo === filtro.tipo));

  const dibujar = () => {
    // Los descartados no se ven hasta que aparezca una coincidencia nueva
    const { visible, volvio } = filtroVisibles();
    const fechas = fechasDeContacto();
    const paraRevisar = filas('interesados').filter(i => visible(i) && revisarInteresado(i).length);
    cont.querySelector('option[value=revisar]').textContent = `Datos para revisar${paraRevisar.length ? ` (${paraRevisar.length})` : ''}`;
    const is = filas('interesados')
      .filter(i => filtro.tipo === 'todos' || (i.tipo || 'compra') === filtro.tipo)
      .filter(i => {
        switch (filtro.estado) {
          case 'todos': return true;
          case 'activos': return visible(i);
          case 'coinciden': return visible(i) && cantidadCoincidencias(i) > 0;
          case 'hoy': return visible(i) && fechas.has(i.id) && fechas.get(i.id) <= hoy();
          case 'mios': return visible(i) && i.vendedor_id === app.usuario.userId;
          case 'revisar': return paraRevisar.includes(i);
          case 'descartados': return Boolean(i.descartado) && !volvio(i);
          case 'cerrados': return i.estado === 'compro';
          default: return i.estado === filtro.estado;
        }
      })
      .filter(i => encuentra(filtro.texto, `${i.nombre} ${i.telefono} ${i.email} ${textoBusqueda(i)} ${textoOferta(i)} ${i.notas}`, i.telefono))
      // Por cercania: primero la fecha de contacto mas proxima (las vencidas arriba); sin fecha, al final
      .sort((a, b) => (fechas.get(a.id) || '9999').localeCompare(fechas.get(b.id) || '9999') || (a.creado < b.creado ? 1 : -1));
    if (!is.length) {
      lista.innerHTML = `<p class="vacio">${filas('interesados').length ? 'No hay interesados con ese filtro.' : 'Todavía no hay interesados. Tocá "+ Nuevo interesado".'}</p>`;
      return;
    }
    lista.innerHTML = `<div class="tarjeta tarjeta-compacta"><ul class="lista-filas">${is.map(i => {
      const n = cantidadCoincidencias(i);
      const vende = esOferente(i);
      const fecha = interesadoActivo(i) ? fechas.get(i.id) : null;
      const cuando = fecha ? cuandoContactar(fecha) : null;
      const meta = [i.descartado && !volvio(i) ? `Descartado el ${fmtFecha(diaLocal(i.descartado))}` : estadoInteresado(i), ORIGENES[i.origen] || i.origen].filter(Boolean);
      const u = ultimoContacto(i.id);
      const ultimo = u ? `Último contacto ${fmtFecha(u.fecha).slice(0, 5)}${u.nota ? `: “${u.nota}”` : ` por ${MEDIOS[u.medio] || u.medio}`}` : '';
      // Fecha para contactar: siempre en el mismo lugar; si no tiene, se ofrece agendarla
      const chipFecha = cuando
        ? `<a class="chip-contacto ${cuando.clave}" href="#/interesado/${esc(i.id)}" title="Fecha para volver a contactar">${icono('calendario')}<span><small>Contactar</small>${esc(cuando.texto)}</span></a>`
        : interesadoActivo(i) ? `<a class="chip-contacto sin-fecha" href="#/interesado/${esc(i.id)}">${icono('calendario')}<span><small>Sin fecha</small>Agendar</span></a>` : '';
      return `<li class="fila-persona" data-id="${esc(i.id)}">
        <div class="persona-info">
          <div class="persona-cab"><a class="persona-nombre" href="#/interesado/${i.id}">${esc(i.nombre || 'Sin nombre')}</a>
            ${insignia(vende ? 'Vende' : 'Compra', vende ? 'violeta' : 'stock')}${volvio(i) ? insignia('Volvió: coincidencia nueva', 'pendiente') : ''}</div>
          <div class="persona-busca">${vende ? `Ofrece: ${esc(textoOferta(i))}` : `Busca: ${esc(textoBusqueda(i))}`}</div>
          <div class="persona-meta">${[...meta, ultimo].filter(Boolean).map(esc).join(' · ')}</div>
          ${filtro.estado === 'revisar' ? revisarHTML(revisarInteresado(i)) : ''}
        </div>
        <div class="persona-lado">
          ${chipFecha}
          <div class="persona-acc">
            ${n ? `<a class="persona-coinc" href="#/interesado/${esc(i.id)}">${n} coincidencia${n > 1 ? 's' : ''}</a>` : '<span class="persona-coinc sin">Sin coincidencias</span>'}
            ${i.telefono ? `<a class="btn btn-chico btn-wa-suave" data-contacto="${esc(i.id)}" href="${esc(linkWhatsApp(i.telefono))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
          </div>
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
  enlazarRevisar(lista, 'interesados', revisarInteresado);
  cont.querySelector('#nuevo').onclick = () => nuevoInteresado(filtro.tipo === 'vende' ? 'vende' : 'compra');
  cont.querySelector('#csv').onclick = exportarCSV;
  pestanas();
  dibujar();
  return { actualizar: dibujar };
}

// Al cargar uno nuevo: si ya hay una ficha con ese telefono (o ese nombre y apellido), se avisa. Puede ser a proposito
// (la misma persona que vende su auto y compra otro), por eso no traba.
function avisarSiYaEsta(form) {
  const { nombre, telefono } = form.elements;
  const nota = Object.assign(document.createElement('p'), { className: 'nota', hidden: true });
  telefono.closest('.campo').after(nota);
  const mirar = () => {
    const mismo = t => normTexto(t).replace(/\s+/g, ' ');
    const n = mismo(nombre.value);
    const ya = interesadoPorTelefono(telefono.value) || (n.includes(' ') && filas('interesados').find(i => mismo(i.nombre) === n));
    nota.hidden = !ya;
    if (ya) nota.innerHTML = `<b>${esc(ya.nombre || 'Sin nombre')}</b> ya está cargado (${esc(INTERESADO_TIPOS[ya.tipo || 'compra'].toLowerCase())}, ${esc(estadoInteresado(ya).toLowerCase())}). <button type="button" class="btn btn-chico" data-ver="${esc(ya.id)}">Abrir su ficha</button>`;
  };
  form.addEventListener('input', mirar);
  nota.addEventListener('click', e => {
    const b = e.target.closest('[data-ver]');
    if (!b) return;
    form.closest('dialog').close();
    location.hash = `#/interesado/${b.dataset.ver}`;
  });
}

export async function nuevoInteresado(tipo = 'compra') {
  const r = await dialogo({
    titulo: 'Nuevo interesado',
    aceptar: 'Crear',
    alAbrir: avisarSiYaEsta,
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
    [i => cantidadCoincidencias(i), 'Coincidencias'], [i => ultimoContacto(i.id)?.fecha || '', 'Último contacto'],
    [i => ultimoContacto(i.id)?.nota || '', 'En qué terminó'], [i => (i.descartado ? 'Sí' : ''), 'Descartado'], ['notas', 'Notas'],
  ]);
  descargarBlob(blob, `interesados-${hoy()}.csv`);
}
