import { filas, guardar } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, fmtKm, fmtPlata, normDominio, dominioValido, dialogo, uuid, aCSV, descargarBlob, hoy, normTexto, aviso } from '../util.js';
import { TIPOS } from '../constantes.js';
import { estadoVehiculo, nombreVehiculo, resumenDocs, vehiculoPorDominio, interesadosPara } from '../negocio.js';
import { insignia, fmtDominio, fotosDe } from '../componentes.js';
import { app } from '../estado-app.js';

const filtro = { texto: '', estado: 'stock' };

export default function vehiculos(cont) {
  cont.innerHTML = `
    <div class="cabecera">
      <h1>Vehículos</h1>
      <div class="acciones">
        <button class="btn" id="csv">${icono('descargar')} CSV</button>
        <button class="btn btn-primario" id="nuevo">+ Cargar vehículo</button>
      </div>
    </div>
    <div class="filtros">
      <input type="search" id="buscar" placeholder="Buscar por dominio, marca o modelo" value="${esc(filtro.texto)}" aria-label="Buscar">
      <select id="estado" aria-label="Mostrar">
        <option value="stock">En stock</option><option value="vendido">Vendidos</option>
        <option value="archivado">Archivados</option><option value="todos">Todos</option>
      </select>
    </div>
    <div id="lista"></div>`;
  cont.querySelector('#estado').value = filtro.estado;

  const lista = cont.querySelector('#lista');
  const dibujar = () => {
    const t = normTexto(filtro.texto);
    const d = normDominio(filtro.texto);
    const vs = filas('vehiculos')
      .filter(v => filtro.estado === 'todos' || estadoVehiculo(v).clave === filtro.estado)
      .filter(v => !t || (d && normDominio(v.dominio).includes(d)) || normTexto(`${v.marca} ${v.modelo} ${v.version} ${v.anio || ''}`).includes(t))
      .sort((a, b) => (a.creado < b.creado ? 1 : -1));
    if (!vs.length) {
      lista.innerHTML = `<p class="vacio">${filas('vehiculos').length ? 'No hay vehículos con ese filtro.' : 'Todavía no hay vehículos. Tocá "+ Cargar vehículo".'}</p>`;
      return;
    }
    lista.innerHTML = `<div class="tarjetas">${vs.map(v => {
      const e = estadoVehiculo(v);
      const r = resumenDocs(v.id);
      const foto = fotosDe(v.id)[0];
      const nInt = e.clave === 'stock' ? interesadosPara(v).length : 0;
      return `<a class="tarjeta auto" href="#/vehiculo/${v.id}">
        <div class="auto-foto">${foto ? `<img src="${esc(app.motor.urlPublica('fotos', foto.path))}" alt="" loading="lazy">` : icono('auto', 'ic-vacio')}</div>
        <div class="auto-info">
          <strong>${esc(nombreVehiculo(v))}</strong>
          <div class="dominio">${esc(fmtDominio(v.dominio) || 'Sin dominio')}</div>
          <div class="chico">${[fmtKm(v.km), v.precio_consultar ? 'Consultar' : fmtPlata(v.precio, v.moneda)].filter(Boolean).map(esc).join(' · ')}</div>
          <div class="insignias">
            ${insignia(e.texto, e.clave)}
            ${v.tenencia === 'consigna' ? insignia('Consigna', 'consigna') : ''}
            ${v.publicado && e.clave === 'stock' ? insignia('En catálogo', 'publicado') : ''}
            ${v.ml_estado === 'publicado' ? insignia('ML', 'ml') : ''}
            ${v.mp_estado === 'publicado' ? insignia('Marketplace', 'mp') : ''}
            ${insignia(`Papeles ${r.ok}/${r.total}`, r.completo ? 'ok' : 'pendiente')}
            ${nInt ? insignia(`${nInt} interesado${nInt > 1 ? 's' : ''}`, 'bueno') : ''}
          </div>
        </div>
      </a>`;
    }).join('')}</div>`;
  };

  cont.querySelector('#buscar').addEventListener('input', e => { filtro.texto = e.target.value; dibujar(); });
  cont.querySelector('#estado').addEventListener('change', e => { filtro.estado = e.target.value; dibujar(); });
  cont.querySelector('#nuevo').onclick = () => nuevoVehiculo();
  cont.querySelector('#csv').onclick = () => exportarCSV();
  dibujar();
  return { actualizar: dibujar };
}

export async function nuevoVehiculo(datos = {}) {
  const r = await dialogo({
    titulo: 'Cargar vehículo',
    aceptar: 'Cargar',
    campos: [
      { nombre: 'dominio', etiqueta: 'Dominio (patente)', valor: datos.dominio || '', placeholder: 'AB123CD o ABC123', ayuda: 'Si es 0 km y todavía no tiene, dejalo vacío.' },
      { nombre: 'tipo', etiqueta: 'Tipo', tipo: 'select', opciones: TIPOS, valor: 'auto' },
      { nombre: 'marca', etiqueta: 'Marca', valor: datos.marca || '' },
      { nombre: 'modelo', etiqueta: 'Modelo', valor: datos.modelo || '' },
      { nombre: 'anio', etiqueta: 'Año', tipo: 'number', valor: datos.anio || '' },
    ],
  });
  if (!r) return null;
  const dominio = normDominio(r.dominio);
  if (dominio) {
    const existe = vehiculoPorDominio(dominio);
    if (existe) {
      location.hash = `#/vehiculo/${existe.id}`;
      return existe;
    }
  }
  const v = {
    id: uuid(), dominio, tipo: r.tipo, marca: r.marca, modelo: r.modelo, anio: r.anio ? Number(r.anio) : null,
    creado: new Date().toISOString(), tenencia: 'propio', moneda: 'ARS', publicado: false, archivado: false,
    ml_estado: 'no', mp_estado: 'no', precio_consultar: false,
  };
  guardar('vehiculos', v);
  if (dominio && !dominioValido(dominio)) {
    setTimeout(() => aviso('Ojo: el dominio no tiene formato de patente argentina. Revisalo.', 'info', 6000), 300);
  }
  location.hash = `#/vehiculo/${v.id}`;
  return v;
}

function exportarCSV() {
  const vs = filas('vehiculos');
  const blob = aCSV(vs, [
    ['dominio', 'Dominio'], [v => TIPOS[v.tipo], 'Tipo'], ['marca', 'Marca'], ['modelo', 'Modelo'], ['version', 'Versión'],
    ['anio', 'Año'], ['km', 'Km'], ['color', 'Color'], ['combustible', 'Combustible'], ['transmision', 'Transmisión'],
    [v => estadoVehiculo(v).texto, 'Estado'], ['tenencia', 'Tenencia'], ['titular', 'Titular / consignante'],
    ['consignante_contacto', 'Contacto consignante'], ['precio', 'Precio'], ['moneda', 'Moneda'],
    [v => (v.publicado ? 'Sí' : 'No'), 'En catálogo'], ['ml_estado', 'MercadoLibre'], ['mp_estado', 'Marketplace'],
    [v => { const r = resumenDocs(v.id); return `${r.ok}/${r.total}`; }, 'Papeles listos'], ['notas', 'Notas'],
  ]);
  descargarBlob(blob, `vehiculos-${hoy()}.csv`);
}

