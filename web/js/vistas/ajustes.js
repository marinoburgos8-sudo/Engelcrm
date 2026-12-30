import { filas, guardar, borrar, vaciarCola, TABLAS, config, porId } from '../datos.js';
import { icono } from '../iconos.js';
import { uuid, aviso, confirmar, debounce, descargarBlob, hoy, aCSV, sumarDias, $$ } from '../util.js';
import { DOC_ITEMS, DOC_ESTADOS } from '../constantes.js';
import { etiquetaVehiculo, tipoDeVehiculo } from '../negocio.js';
import { camposHTML, enlazar, redibujarSiLibre, revisarHTML, ordenarMarcaModelo } from '../componentes.js';
import { revisarTelefono } from '../revisar.js';
import { app } from '../estado-app.js';

export default function ajustes(cont) {
  cont.innerHTML = `
    <h1>Ajustes</h1>
    <section class="tarjeta"><h2>Datos de la concesionaria (se ven en el catálogo)</h2><div id="f-config"></div></section>
    <section class="tarjeta"><h2>Páginas para consultar multas</h2><div id="municipios"></div>
      <button class="btn" id="agregar-mun">+ Agregar página</button></section>
    <section class="tarjeta"><h2>Ordenar marca, modelo, versión y tipo</h2>
      <p class="chico">Para los vehículos cargados con todo junto en "Modelo" (ej. "Corolla XEI 2.0 CVT"): deja la marca bien escrita,
        el modelo base en "Modelo" y el resto en "Versión". También corrige el tipo de los que quedaron como "Auto" y por el modelo son
        moto, utilitario o camioneta (ej. Kangoo, Hilux, Wave). Así los interesados encuentran mejor los autos. No borra nada.</p>
      <button class="btn" id="ordenar">Ordenar vehículos cargados</button>
      <div id="ordenar-res" role="status"></div></section>
    <section class="tarjeta"><h2>Importar datos</h2>
      <p class="chico">Cargá los autos (y ventas) del CRM anterior o de una planilla: archivo CSV/JSON o datos copiados.</p>
      <a class="btn" href="#/importar">Importar vehículos</a></section>
    <section class="tarjeta"><h2>Copias de seguridad</h2>
      <p class="chico">Descargá una copia completa de los datos de vez en cuando y guardala en tu compu o en Google Drive. (Los archivos adjuntos y fotos quedan en Supabase.)</p>
      <div class="acciones">
        <button class="btn" id="copia">${icono('descargar')} Copia completa (JSON)</button>
        <button class="btn" id="csv-docs">${icono('descargar')} Documentación (CSV)</button>
      </div></section>
    ${app.motor.modo === 'demo' ? `<section class="tarjeta"><h2>Modo prueba</h2>
      <div class="acciones"><button class="btn" id="ejemplo">Cargar datos de ejemplo</button>
      <button class="btn btn-peligro" id="vaciar">Borrar todos los datos de prueba</button></div></section>` : ''}`;

  const fConfig = cont.querySelector('#f-config');
  const CONFIG = [
    { c: 'nombre', e: 'Nombre' },
    { c: 'whatsapp', e: 'WhatsApp para consultas', tipo: 'tel', ayuda: 'Con código de área, ej: 11 2345 6789' },
    { c: 'direccion', e: 'Dirección' },
    { c: 'instagram', e: 'Instagram', placeholder: '@engelautos' },
    { c: 'texto_catalogo', e: 'Texto de bienvenida del catálogo', tipo: 'textarea', ancho: 'full' },
  ];
  const dibujarConfig = () => {
    fConfig.innerHTML = camposHTML(Object.fromEntries(CONFIG.map(f => [f.c, config(f.c)])), CONFIG);
    // Cada ajuste es una fila de la tabla config (clave, valor)
    for (const el of $$('[data-c]', fConfig)) {
      const poner = () => {
        if (!el.dataset.sucio) return;
        delete el.dataset.sucio;
        guardar('config', { clave: el.dataset.c, valor: el.value.trim() });
      };
      const pronto = debounce(poner, 700);
      el.addEventListener('input', () => { el.dataset.sucio = '1'; pronto(); });
      el.addEventListener('blur', () => { poner(); revisarWhatsApp(); });
    }
    revisarWhatsApp();
  };
  // A este numero le escriben los clientes del catalogo: si esta incompleto, las consultas se pierden
  const revisarWhatsApp = () => {
    const el = fConfig.querySelector('[data-c=whatsapp]');
    el.closest('.campo').querySelector('.revisar')?.remove();
    el.closest('.campo').insertAdjacentHTML('beforeend', revisarHTML(revisarTelefono(el.value)));
  };

  const munCont = cont.querySelector('#municipios');
  const dibujarMun = () => {
    const ms = [...filas('municipios')].sort((a, b) => a.orden - b.orden);
    munCont.innerHTML = ms.map(m => `<div class="fila-mun" data-id="${m.id}">${camposHTML(m, [
      { c: 'nombre', e: 'Nombre' }, { c: 'url', e: 'Dirección de la página (https://…)' },
    ])}<button class="btn btn-chico btn-peligro" data-borrar>Quitar</button></div>`).join('') || '<p class="chico">No hay páginas.</p>';
    for (const f of $$('.fila-mun', munCont)) enlazar(f, 'municipios', { id: f.dataset.id });
  };
  munCont.addEventListener('click', async e => {
    const f = e.target.closest('.fila-mun');
    if (f && e.target.closest('[data-borrar]')) {
      const m = porId('municipios', f.dataset.id);
      if (await confirmar(`¿Quitar "${m.nombre}"?`, 'Quitar')) borrar('municipios', m);
    }
  });
  cont.querySelector('#agregar-mun').onclick = () => {
    guardar('municipios', { id: uuid(), nombre: 'Nueva página', url: 'https://', orden: filas('municipios').length + 1 });
  };

  cont.querySelector('#ordenar').onclick = () => {
    let n = 0;
    for (const v of filas('vehiculos')) {
      const o = ordenarMarcaModelo(v);
      const cambios = Object.fromEntries(Object.entries(o).filter(([k, x]) => (v[k] || '') !== x));
      // Tipo: los que quedaron como "Auto" y por el modelo son moto, utilitario o camioneta
      const tipo = tipoDeVehiculo({ ...v, ...o });
      if (tipo !== (v.tipo || 'auto')) cambios.tipo = tipo;
      if (Object.keys(cambios).length) { guardar('vehiculos', { id: v.id, ...cambios }); n++; }
    }
    for (const i of filas('interesados').filter(x => x.tipo === 'vende')) {
      const o = ordenarMarcaModelo({ marca: i.v_marca, modelo: i.v_modelo, version: i.v_version });
      const cambios = {};
      if ((i.v_marca || '') !== o.marca) cambios.v_marca = o.marca;
      if ((i.v_modelo || '') !== o.modelo) cambios.v_modelo = o.modelo;
      if ((i.v_version || '') !== o.version) cambios.v_version = o.version;
      if (Object.keys(cambios).length) { guardar('interesados', { id: i.id, ...cambios }); n++; }
    }
    cont.querySelector('#ordenar-res').innerHTML = n
      ? `<p class="nota bueno">Listo: se ordenaron ${n} registro${n === 1 ? '' : 's'}.</p>`
      : '<p class="nota bueno">Ya estaba todo ordenado.</p>';
  };

  cont.querySelector('#copia').onclick = async () => {
    const copia = { fecha: new Date().toISOString(), version: 1 };
    for (const t of TABLAS) copia[t] = filas(t);
    try { copia.auditoria = await app.motor.listar('auditoria', { orden: 'id', desc: true, limite: 5000 }); } catch { /* opcional */ }
    descargarBlob(new Blob([JSON.stringify(copia, null, 1)], { type: 'application/json' }), `engel-crm-copia-${hoy()}.json`);
  };
  cont.querySelector('#csv-docs').onclick = () => {
    const filasDocs = [];
    for (const v of filas('vehiculos')) {
      for (const [item, nombre] of Object.entries(DOC_ITEMS)) {
        const d = filas('documentos').find(x => x.vehiculo_id === v.id && x.item === item);
        filasDocs.push({ v: etiquetaVehiculo(v), dominio: v.dominio, item: nombre, estado: DOC_ESTADOS[d?.estado || 'faltante'],
          obs: d?.observaciones || '', arch: filas('archivos').filter(a => a.vehiculo_id === v.id && a.item === item).length });
      }
    }
    descargarBlob(aCSV(filasDocs, [['dominio', 'Dominio'], ['v', 'Vehículo'], ['item', 'Papel'], ['estado', 'Estado'], ['obs', 'Observaciones'], ['arch', 'Archivos']]), `documentacion-${hoy()}.csv`);
  };

  cont.querySelector('#ejemplo')?.addEventListener('click', () => { datosEjemplo(); aviso('Datos de ejemplo cargados'); });
  cont.querySelector('#vaciar')?.addEventListener('click', async () => {
    if (!(await confirmar('¿Borrar TODOS los datos de prueba de este navegador?', 'Borrar todo'))) return;
    app.motor.borrarTodo();
    vaciarCola();
    location.reload();
  });

  dibujarConfig();
  dibujarMun();
  return {
    actualizar(tabla) {
      if (tabla === 'config') redibujarSiLibre(fConfig, dibujarConfig);
      if (tabla === 'municipios') redibujarSiLibre(munCont, dibujarMun);
    },
  };
}

function datosEjemplo() {
  const ahora = Date.now();
  const v = (d, i) => ({ id: uuid(), creado: new Date(ahora - i * 86400000).toISOString(), tenencia: 'propio', moneda: 'USD', responsable_id: app.usuario.userId, ...d });
  const autos = [
    v({ dominio: 'AE123FG', tipo: 'auto', marca: 'Toyota', modelo: 'Corolla', version: 'XEI 2.0 CVT', anio: 2020, km: 62000, color: 'Blanco', combustible: 'Nafta', transmision: 'Automática', publicado: true, precio: 21500, descripcion: 'Único dueño, services oficiales. Impecable.' }, 1),
    v({ dominio: 'AC456HJ', tipo: 'camioneta', marca: 'Volkswagen', modelo: 'Amarok', version: 'Highline 2.0 4x4', anio: 2018, km: 115000, color: 'Gris', combustible: 'Diésel', transmision: 'Manual', publicado: true, precio: 26000, tenencia: 'consigna', titular: 'Martínez', consignante_contacto: '11 5555 1234' }, 2),
    v({ dominio: 'KJH789', tipo: 'auto', marca: 'Fiat', modelo: 'Palio', version: '1.4 Fire', anio: 2012, km: 140000, color: 'Rojo', combustible: 'Nafta/GNC', transmision: 'Manual', publicado: true, precio: 8500000, moneda: 'ARS' }, 3),
    v({ dominio: 'A123BCD', tipo: 'moto', marca: 'Honda', modelo: 'CB 190R', anio: 2022, km: 8000, color: 'Negro', combustible: 'Nafta', transmision: 'Manual', publicado: false, precio_consultar: true }, 4),
    v({ dominio: 'AB987CD', tipo: 'auto', marca: 'Peugeot', modelo: '208', version: 'Allure 1.6', anio: 2019, km: 70000, color: 'Blanco', combustible: 'Nafta', transmision: 'Manual', publicado: true, precio: 15000 }, 5),
  ];
  for (const a of autos) guardar('vehiculos', a);
  guardar('documentos', { vehiculo_id: autos[0].id, item: 'titulo', estado: 'listo' });
  guardar('documentos', { vehiculo_id: autos[0].id, item: 'vtv', estado: 'listo' });
  guardar('documentos', { vehiculo_id: autos[4].id, item: 'f08', estado: 'en_proceso', observaciones: 'Firma en escribanía el jueves' });
  const venta = uuid();
  guardar('ventas', { id: venta, vehiculo_id: autos[4].id, vendedor_id: app.usuario.userId, cliente_nombre: 'Laura Gómez', cliente_contacto: '11 4444 9876', fecha_venta: sumarDias(hoy(), -5), fecha_entrega: sumarDias(hoy(), 3), estado: 'en_proceso', notas: '' });
  guardar('interesados', { id: uuid(), nombre: 'Carlos Pérez', telefono: '11 6789 0123', origen: 'mercadolibre', estado: 'nuevo', b_marca: 'Toyota', b_anio_desde: 2018, b_km_max: 90000, b_moneda: 'USD', proximo_contacto: hoy(), creado: new Date().toISOString() });
  guardar('interesados', { id: uuid(), nombre: 'Ana Ruiz', telefono: '351 555 0000', origen: 'instagram', estado: 'seguimiento', b_tipo: 'camioneta', b_combustible: 'Diésel', b_otros: 'Entrega un Gol 2015', b_moneda: 'USD', creado: new Date().toISOString() });
  guardar('interesados', { id: uuid(), nombre: 'Jorge Díaz', telefono: '', origen: 'salon', estado: 'nuevo', b_marca: 'Renault', b_modelo: 'Kangoo', b_moneda: 'ARS', creado: new Date().toISOString() });
  guardar('interesados', { id: uuid(), tipo: 'vende', nombre: 'Roberto Sánchez', telefono: '11 3333 4444', origen: 'whatsapp', estado: 'nuevo', v_tipo: 'auto', v_marca: 'Toyota', v_modelo: 'Etios', v_version: 'XLS 1.5', v_anio: 2019, v_km: 55000, v_color: 'Gris', v_precio: 12500, v_moneda: 'USD', notas: 'Lo quiere dejar en consigna', creado: new Date().toISOString() });
  guardar('interesados', { id: uuid(), tipo: 'vende', nombre: 'Marta López', telefono: '221 555 1111', origen: 'salon', estado: 'nuevo', v_tipo: 'utilitario', v_marca: 'Renault', v_modelo: 'Kangoo', v_anio: 2017, v_km: 98000, v_moneda: 'ARS', creado: new Date().toISOString() });
  guardar('infracciones', { id: uuid(), dominio: 'KJH789', municipio: 'Provincia de Buenos Aires', cantidad: 3, estado: 'impaga', responsable: 'Gestor', detalles: 'Actas de 2023, fotomultas en Ruta 2.', creado: new Date().toISOString() });
  guardar('infracciones', { id: uuid(), dominio: 'KJH789', municipio: 'Ciudad de Buenos Aires', cantidad: 1, estado: 'en_gestion', responsable: 'Nosotros', detalles: '', creado: new Date().toISOString() });
  if (!config('whatsapp')) guardar('config', { clave: 'whatsapp', valor: '11 2345 6789' });
}

