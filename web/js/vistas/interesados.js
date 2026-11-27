import { filas, guardar } from '../datos.js';
import { esc, normTexto, fmtFecha, hoy, dialogo, uuid, aCSV, descargarBlob, linkWhatsApp, diasHasta } from '../util.js';
import { INTERESADO_ESTADOS, ORIGENES } from '../constantes.js';
import { textoBusqueda, autosPara, interesadoActivo, tieneBusqueda } from '../negocio.js';
import { insignia } from '../componentes.js';

const filtro = { texto: '', estado: 'activos' };

export default function interesados(cont) {
  cont.innerHTML = `
    <div class="cabecera">
      <h1>Interesados</h1>
      <div class="acciones">
        <button class="btn" id="csv">⬇ CSV</button>
        <button class="btn btn-primario" id="nuevo">+ Nuevo interesado</button>
      </div>
    </div>
    <p class="chico">Clientes que buscan un auto. Cargá lo que buscan (marca, año, km, color… todo opcional) y el sistema avisa cuando entra algo que coincide.</p>
    <div class="filtros">
      <input type="search" id="buscar" placeholder="Buscar por nombre, teléfono o lo que busca" value="${esc(filtro.texto)}" aria-label="Buscar">
      <select id="estado" aria-label="Mostrar">
        <option value="activos">Activos</option>
        <option value="coinciden">Con autos que coinciden</option>
        <option value="hoy">Para contactar hoy</option>
        ${Object.entries(INTERESADO_ESTADOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}
        <option value="todos">Todos</option>
      </select>
    </div>
    <div id="lista"></div>`;
  cont.querySelector('#estado').value = filtro.estado;
  const lista = cont.querySelector('#lista');

  const dibujar = () => {
    const t = normTexto(filtro.texto);
    const is = filas('interesados')
      .filter(i => {
        switch (filtro.estado) {
          case 'todos': return true;
          case 'activos': return interesadoActivo(i);
          case 'coinciden': return interesadoActivo(i) && autosPara(i).length > 0;
          case 'hoy': return interesadoActivo(i) && i.proximo_contacto && i.proximo_contacto <= hoy();
          default: return i.estado === filtro.estado;
        }
      })
      .filter(i => !t || normTexto(`${i.nombre} ${i.telefono} ${i.email} ${textoBusqueda(i)} ${i.notas}`).includes(t))
      .sort((a, b) => (a.creado < b.creado ? 1 : -1));
    if (!is.length) {
      lista.innerHTML = `<p class="vacio">${filas('interesados').length ? 'No hay interesados con ese filtro.' : 'Todavía no hay interesados. Tocá "+ Nuevo interesado".'}</p>`;
      return;
    }
    lista.innerHTML = `<ul class="lista-filas">${is.map(i => {
      const n = interesadoActivo(i) ? autosPara(i).length : 0;
      const dias = diasHasta(i.proximo_contacto);
      return `<li>
        <div class="crece">
          <a href="#/interesado/${i.id}"><strong>${esc(i.nombre || 'Sin nombre')}</strong></a>
          ${insignia(INTERESADO_ESTADOS[i.estado], i.estado)} ${insignia(ORIGENES[i.origen] || i.origen, 'gris')}
          ${n ? insignia(`${n} auto${n > 1 ? 's' : ''} coincide${n > 1 ? 'n' : ''}`, 'bueno') : ''}
          <br><small>Busca: ${esc(textoBusqueda(i))}</small>
          ${i.proximo_contacto && interesadoActivo(i) ? `<br><small class="${dias <= 0 ? 'rojo' : ''}">Contactar: ${fmtFecha(i.proximo_contacto)}</small>` : ''}
        </div>
        ${i.telefono ? `<a class="btn btn-wa btn-chico" href="${esc(linkWhatsApp(i.telefono))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      </li>`;
    }).join('')}</ul>`;
  };

  cont.querySelector('#buscar').addEventListener('input', e => { filtro.texto = e.target.value; dibujar(); });
  cont.querySelector('#estado').addEventListener('change', e => { filtro.estado = e.target.value; dibujar(); });
  cont.querySelector('#nuevo').onclick = nuevoInteresado;
  cont.querySelector('#csv').onclick = exportarCSV;
  dibujar();
  return { actualizar: dibujar };
}

async function nuevoInteresado() {
  const r = await dialogo({
    titulo: 'Nuevo interesado',
    aceptar: 'Crear',
    campos: [
      { nombre: 'nombre', etiqueta: 'Nombre', requerido: true },
      { nombre: 'telefono', etiqueta: 'Teléfono / WhatsApp', tipo: 'tel' },
      { nombre: 'origen', etiqueta: '¿De dónde vino?', tipo: 'select', opciones: ORIGENES, valor: 'salon' },
    ],
  });
  if (!r) return;
  const id = uuid();
  guardar('interesados', {
    id, nombre: r.nombre, telefono: r.telefono, origen: r.origen, estado: 'nuevo',
    b_moneda: 'ARS', creado: new Date().toISOString(),
  });
  location.hash = `#/interesado/${id}`;
}

function exportarCSV() {
  const blob = aCSV(filas('interesados'), [
    ['nombre', 'Nombre'], ['telefono', 'Teléfono'], ['email', 'Email'], [i => ORIGENES[i.origen], 'Origen'],
    [i => INTERESADO_ESTADOS[i.estado], 'Estado'], ['proximo_contacto', 'Próximo contacto'],
    [i => (tieneBusqueda(i) ? textoBusqueda(i) : ''), 'Busca'], [i => autosPara(i).length, 'Autos que coinciden'], ['notas', 'Notas'],
  ]);
  descargarBlob(blob, `interesados-${hoy()}.csv`);
}
