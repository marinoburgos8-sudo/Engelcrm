import { porId, borrar, guardar, config, filas } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, linkWhatsApp, confirmar, sumarDias, hoy, copiar, aviso, uuid, dialogo, fechaLarga } from '../util.js';
import {
  INTERESADO_ESTADOS, INTERESADO_TIPOS, ORIGENES, opcionesTipo, COMBUSTIBLES, TRANSMISIONES, estadoInteresado,
} from '../constantes.js';
import { etiquetaHTML,
  autosPara, autosDeProveedoresPara, oferentesPara, compradoresPara, tieneBusqueda, linkCatalogo, interesadoActivo, esOferente,
  armarOportunidad, 
} from '../negocio.js';
import { camposHTML, enlazar, refrescarCampos, redibujarSiLibre, autocompletarMarcaModelo } from '../componentes.js';
import { tarjetaOportunidad, enlazarOportunidades } from '../oportunidad-ui.js';

const opc = arr => ({ '': 'Cualquiera', ...Object.fromEntries(arr.map(x => [x, x])) });
const opcVacia = arr => ({ '': '—', ...Object.fromEntries(arr.map(x => [x, x])) });
const responsables = () => ({
  '': '— Sin asignar (lo ven todos) —',
  ...Object.fromEntries(filas('miembros').filter(m => m.activo).map(m => [m.user_id, m.nombre || m.email])),
});

export default function interesado(cont, [id]) {
  const i0 = porId('interesados', id);
  if (!i0) {
    cont.innerHTML = '<p class="vacio">Este interesado no existe o fue borrado. <a href="#/interesados">Volver</a></p>';
    return null;
  }
  const vende = esOferente(i0);
  cont.innerHTML = `
    <a class="volver" href="#/interesados">${icono('atras')} Interesados</a>
    <div class="cabecera"><div><h1 id="titulo"></h1><div class="subtitulo" id="sub"></div></div><div class="acciones" id="acc"></div></div>
    <section class="tarjeta"><h2>Contacto</h2><div id="f-contacto"></div>
    <div class="acciones">
      <button class="btn btn-chico" data-dias="2">Contactar en 2 días</button>
      <button class="btn btn-chico" data-dias="7">En 1 semana</button>
      <button class="btn btn-chico" data-dias="30">En 1 mes</button>
    </div></section>
    ${vende ? `
      <section class="tarjeta"><h2>Auto que ofrece</h2>
        <p class="chico">Cargá lo que sepas: con marca y modelo ya se puede cruzar con los compradores.</p>
        <div id="f-auto">${camposHTML(i0, [
          { c: 'v_tipo', e: 'Tipo', tipo: 'select', opciones: opcionesTipo() },
          { c: 'v_marca', e: 'Marca', placeholder: 'Ej: Toyota' },
          { c: 'v_modelo', e: 'Modelo', placeholder: 'Ej: Corolla' },
          { c: 'v_version', e: 'Versión (opcional)', placeholder: 'Ej: XEI 2.0' },
          { c: 'v_anio', e: 'Año', tipo: 'anio' },
          { c: 'v_km', e: 'Kilómetros', tipo: 'num' },
          { c: 'v_color', e: 'Color' },
          { c: 'v_combustible', e: 'Combustible', tipo: 'select', opciones: opcVacia(COMBUSTIBLES) },
          { c: 'v_transmision', e: 'Transmisión', tipo: 'select', opciones: opcVacia(TRANSMISIONES) },
          { c: 'v_moneda', e: 'Moneda', tipo: 'select', opciones: { ARS: 'Pesos', USD: 'Dólares' } },
          { c: 'v_precio', e: 'Precio que pide', tipo: 'plata' },
        ])}</div>
        <div id="ingreso" class="acciones"></div>
      </section>`
    : `
      <section class="tarjeta"><h2>¿Qué busca?</h2>
        <p class="chico">Todo es opcional: completá solo lo que le importa. Se cruza solo con el stock y con la gente que quiere vender.</p>
        <div id="f-busca">${camposHTML(i0, [
          { c: 'b_tipo', e: 'Tipo', tipo: 'select', opciones: opcionesTipo(true) },
          { c: 'b_marca', e: 'Marca', placeholder: 'Ej: Toyota' },
          { c: 'b_modelo', e: 'Modelo', placeholder: 'Ej: Hilux (la versión no hace falta)' },
          { c: 'b_anio_desde', e: 'Año desde', tipo: 'anio' },
          { c: 'b_anio_hasta', e: 'Año hasta', tipo: 'anio' },
          { c: 'b_km_max', e: 'Kilómetros hasta', tipo: 'num' },
          { c: 'b_moneda', e: 'Moneda del precio', tipo: 'select', opciones: { ARS: 'Pesos', USD: 'Dólares' } },
          { c: 'b_precio_max', e: 'Precio hasta', tipo: 'plata' },
          { c: 'b_color', e: 'Color' },
          { c: 'b_combustible', e: 'Combustible', tipo: 'select', opciones: opc(COMBUSTIBLES) },
          { c: 'b_transmision', e: 'Transmisión', tipo: 'select', opciones: opc(TRANSMISIONES) },
          { c: 'b_otros', e: 'Otros detalles (no se usan para buscar)', ancho: 'full', placeholder: 'Ej: que tenga techo, que entregue su usado…' },
        ])}</div>
      </section>`}
    <section class="tarjeta" id="coinciden"></section>
    <section class="tarjeta peligro"><button class="btn btn-peligro" id="borrar">Borrar interesado</button></section>`;

  const fContacto = cont.querySelector('#f-contacto');
  const fDatos = cont.querySelector(vende ? '#f-auto' : '#f-busca');
  const coincidenCont = cont.querySelector('#coinciden');

  const dibujarContacto = () => {
    fContacto.innerHTML = camposHTML(porId('interesados', id), [
      { c: 'tipo', e: '¿Qué quiere hacer?', tipo: 'select', opciones: INTERESADO_TIPOS },
      { c: 'nombre', e: 'Nombre' },
      { c: 'telefono', e: 'Teléfono / WhatsApp', tipo: 'tel' },
      { c: 'email', e: 'Email', tipo: 'email' },
      { c: 'origen', e: '¿De dónde vino?', tipo: 'select', opciones: ORIGENES },
      { c: 'estado', e: 'Estado', tipo: 'select', opciones: { ...INTERESADO_ESTADOS, compro: vende ? 'Vendió / consignó' : 'Compró' } },
      { c: 'vendedor_id', e: 'Vendedor responsable (recibe los avisos)', tipo: 'select', opciones: responsables() },
      { c: 'proximo_contacto', e: 'Volver a contactar el', tipo: 'date' },
      { c: 'notas', e: 'Notas / seguimiento', tipo: 'textarea', ancho: 'full', filas: 4 },
    ]);
    enlazar(fContacto, 'interesados', { id }, c => {
      // Cambiar entre "compra" y "vende" cambia los campos de la pantalla
      if (c === 'tipo') setTimeout(() => window.dispatchEvent(new HashChangeEvent('hashchange')), 0);
      cab();
      coinciden();
    });
  };

  const cab = () => {
    const i = porId('interesados', id);
    cont.querySelector('#titulo').textContent = i.nombre || 'Interesado';
    cont.querySelector('#sub').textContent = `${INTERESADO_TIPOS[i.tipo || 'compra']} · ${estadoInteresado(i)}`;
    cont.querySelector('#acc').innerHTML = i.telefono
      ? `<a class="btn btn-wa" href="${esc(linkWhatsApp(i.telefono))}" target="_blank" rel="noopener">WhatsApp</a>` : '';
  };

  const coinciden = () => {
    const i = porId('interesados', id);
    let html;
    if (vende) {
      const compradores = i.vehiculo_id ? [] : compradoresPara(i);
      html = '<h2>Compradores que buscan algo así</h2>';
      if (i.vehiculo_id) html += '<p class="chico">Este auto ya ingresó al stock: las coincidencias se ven en la ficha del vehículo.</p>';
      else if (!interesadoActivo(i)) html += '<p class="chico">Este interesado no está activo.</p>';
      else if (!compradores.length) html += '<p class="chico">Por ahora ningún comprador activo busca algo así. Cuando se cargue uno, se le avisa al vendedor.</p>';
      else html += compradores.map(c => tarjetaOportunidad(armarOportunidad(c, { oferente: i }))).join('');
    } else {
      const ops = [
        ...autosPara(i).map(v => armarOportunidad(i, { vehiculo: v })),
        ...oferentesPara(i).map(o => armarOportunidad(i, { oferente: o })),
      ];
      html = '<h2>Autos que coinciden</h2>';
      if (!tieneBusqueda(i)) html += '<p class="chico">Cargá qué busca para ver coincidencias.</p>';
      else if (!interesadoActivo(i)) html += '<p class="chico">Este interesado no está activo, no se buscan coincidencias.</p>';
      else if (!ops.length) html += '<p class="chico">Por ahora no hay nada que coincida, ni en stock ni de gente que quiera vender. Cuando aparezca, se le avisa al vendedor.</p>';
      else html += ops.map(op => tarjetaOportunidad(op)).join('');
      const deProv = tieneBusqueda(i) && interesadoActivo(i) ? autosDeProveedoresPara(i).length : 0;
      if (deProv) html += `<p class="nota">Además, ${deProv === 1 ? 'hay 1 auto' : `hay ${deProv} autos`} de proveedores que coincide${deProv === 1 ? '' : 'n'}.
        <a href="#/proveedores/oportunidades">Ver en Proveedores</a></p>`;
      html += `<div class="acciones">
        <button class="btn" id="copiar-cat">Copiar link del catálogo</button>
        ${i.telefono ? `<a class="btn btn-wa" target="_blank" rel="noopener" href="${esc(linkWhatsApp(i.telefono,
          `Hola ${(i.nombre || '').split(' ')[0]}! Te paso los autos que tenemos en ${config('nombre') || 'la concesionaria'}: ${linkCatalogo()}`))}">Enviar catálogo por WhatsApp</a>` : ''}
      </div>`;
    }
    coincidenCont.innerHTML = html;
    coincidenCont.querySelector('#copiar-cat')?.addEventListener('click', async () => { if (await copiar(linkCatalogo())) aviso('Link copiado'); });
    if (vende) ingreso();
  };

  const ingreso = () => {
    const i = porId('interesados', id);
    const el = cont.querySelector('#ingreso');
    const v = i.vehiculo_id && porId('vehiculos', i.vehiculo_id);
    el.innerHTML = v
      ? `<p class="nota bueno">Ya ingresó al stock: <a href="#/vehiculo/${v.id}">${etiquetaHTML(v)}</a></p>`
      : '<button class="btn btn-primario" id="ingresar">Ingresar al stock (consigna o compra)</button>';
    el.querySelector('#ingresar')?.addEventListener('click', () => ingresarAlStock(id));
  };

  dibujarContacto();
  cab();
  coinciden();
  enlazar(fDatos, 'interesados', { id }, () => coinciden());
  if (vende) autocompletarMarcaModelo(fDatos, { marca: '[data-c=v_marca]', modelo: '[data-c=v_modelo]', version: '[data-c=v_version]', tipo: '[data-c=v_tipo]', tabla: 'interesados', clave: { id } });
  else autocompletarMarcaModelo(fDatos, { marca: '[data-c=b_marca]', modelo: '[data-c=b_modelo]', tipo: '[data-c=b_tipo]', tabla: 'interesados', clave: { id } });
  enlazarOportunidades(coincidenCont);
  fContacto.parentElement.addEventListener('click', e => {
    const b = e.target.closest('[data-dias]');
    if (!b) return;
    const fecha = sumarDias(hoy(), Number(b.dataset.dias));
    guardar('interesados', { id, proximo_contacto: fecha });
    refrescarCampos(fContacto, porId('interesados', id));
    aviso(`Volver a contactar: ${fechaLarga(fecha)}`, 'ok', 5000);
  });
  cont.querySelector('#borrar').onclick = async () => {
    const i = porId('interesados', id);
    if (!(await confirmar(`¿Borrar a ${i.nombre || 'este interesado'}?`, 'Borrar'))) return;
    borrar('interesados', i);
    location.hash = '#/interesados';
  };

  return {
    actualizar(tabla) {
      const i = porId('interesados', id);
      if (!i) { cont.innerHTML = '<p class="vacio">Este interesado fue borrado. <a href="#/interesados">Volver</a></p>'; return; }
      if (esOferente(i) !== vende) return;
      if (tabla === 'interesados') { refrescarCampos(fContacto, i); refrescarCampos(fDatos, i); cab(); }
      if (tabla === 'miembros') redibujarSiLibre(fContacto, dibujarContacto);
      redibujarSiLibre(coincidenCont, coinciden);
    },
  };
}

// Pasa el auto ofrecido al stock (copiando los datos) y mantiene lo hecho en las oportunidades
async function ingresarAlStock(id) {
  const o = porId('interesados', id);
  const r = await dialogo({
    titulo: 'Ingresar el auto al stock',
    aceptar: 'Ingresar',
    campos: [
      { nombre: 'tenencia', etiqueta: '¿Cómo entra?', tipo: 'select', opciones: { consigna: 'En consigna', propio: 'Lo compramos (propio)' }, valor: 'consigna' },
      { nombre: 'dominio', etiqueta: 'Dominio (patente)', placeholder: 'AB123CD' },
    ],
  });
  if (!r) return;
  const vid = uuid();
  guardar('vehiculos', {
    id: vid, dominio: r.dominio.toUpperCase().replace(/[^A-Z0-9]/g, ''), tipo: o.v_tipo || 'auto', marca: o.v_marca, modelo: o.v_modelo,
    version: o.v_version, anio: o.v_anio, km: o.v_km, color: o.v_color, combustible: o.v_combustible, transmision: o.v_transmision,
    tenencia: r.tenencia, titular: o.nombre, consignante_contacto: r.tenencia === 'consigna' ? o.telefono : '',
    precio: o.v_precio, moneda: o.v_moneda || 'ARS', notas: o.notas ? `Ingresó desde interesado: ${o.notas}` : '',
    creado: new Date().toISOString(),
  });
  for (const op of filas('oportunidades').filter(x => x.oferente_id === id)) {
    guardar('oportunidades', {
      clave: `${op.comprador_id}:v:${vid}`, comprador_id: op.comprador_id, vehiculo_id: vid, oferente_id: null,
      estado: op.estado, notas: op.notas,
    });
  }
  guardar('interesados', { id, vehiculo_id: vid, estado: 'compro' });
  aviso('El auto quedó en stock. Completá papeles, fotos y precio.');
  location.hash = `#/vehiculo/${vid}`;
}
