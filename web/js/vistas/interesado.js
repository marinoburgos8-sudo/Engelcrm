import { porId, borrar, guardar, config } from '../datos.js';
import { esc, linkWhatsApp, confirmar, fmtKm, fmtPlata, sumarDias, hoy, copiar, aviso } from '../util.js';
import { INTERESADO_ESTADOS, ORIGENES, TIPOS, COMBUSTIBLES, TRANSMISIONES } from '../constantes.js';
import { autosPara, textoParaInteresado, nombreVehiculo, tieneBusqueda, linkCatalogo, interesadoActivo } from '../negocio.js';
import { camposHTML, enlazar, refrescarCampos, fotosDe, fmtDominio, redibujarSiLibre } from '../componentes.js';
import { marcasUsadas } from './vehiculo.js';
import { app } from '../estado-app.js';

const opc = arr => ({ '': 'Cualquiera', ...Object.fromEntries(arr.map(x => [x, x])) });

export default function interesado(cont, [id]) {
  const i0 = porId('interesados', id);
  if (!i0) {
    cont.innerHTML = '<p class="vacio">Este interesado no existe o fue borrado. <a href="#/interesados">Volver</a></p>';
    return null;
  }
  cont.innerHTML = `
    <a class="volver" href="#/interesados">← Interesados</a>
    <div class="cabecera"><h1 id="titulo"></h1><div class="acciones" id="acc"></div></div>
    <section class="tarjeta"><h2>Contacto</h2><div id="f-contacto">${camposHTML(i0, [
      { c: 'nombre', e: 'Nombre' },
      { c: 'telefono', e: 'Teléfono / WhatsApp', tipo: 'tel' },
      { c: 'email', e: 'Email', tipo: 'email' },
      { c: 'origen', e: '¿De dónde vino?', tipo: 'select', opciones: ORIGENES },
      { c: 'estado', e: 'Estado', tipo: 'select', opciones: INTERESADO_ESTADOS },
      { c: 'proximo_contacto', e: 'Volver a contactar el', tipo: 'date' },
      { c: 'notas', e: 'Notas / seguimiento', tipo: 'textarea', ancho: 'full', filas: 4 },
    ])}
    <div class="acciones">
      <button class="btn btn-chico" data-dias="2">Contactar en 2 días</button>
      <button class="btn btn-chico" data-dias="7">En 1 semana</button>
      <button class="btn btn-chico" data-dias="30">En 1 mes</button>
    </div></div></section>
    <section class="tarjeta"><h2>¿Qué busca?</h2>
      <p class="chico">Todo es opcional: completá solo lo que le importa. Se buscan coincidencias en el stock automáticamente.</p>
      <div id="f-busca">${camposHTML(i0, [
        { c: 'b_tipo', e: 'Tipo', tipo: 'select', opciones: { '': 'Cualquiera', ...TIPOS } },
        { c: 'b_marca', e: 'Marca', lista: marcasUsadas() },
        { c: 'b_modelo', e: 'Modelo' },
        { c: 'b_anio_desde', e: 'Año desde', tipo: 'anio' },
        { c: 'b_anio_hasta', e: 'Año hasta', tipo: 'anio' },
        { c: 'b_km_max', e: 'Kilómetros hasta', tipo: 'num' },
        { c: 'b_precio_max', e: 'Precio hasta', tipo: 'plata' },
        { c: 'b_moneda', e: 'Moneda del precio', tipo: 'select', opciones: { ARS: 'Pesos', USD: 'Dólares' } },
        { c: 'b_color', e: 'Color' },
        { c: 'b_combustible', e: 'Combustible', tipo: 'select', opciones: opc(COMBUSTIBLES) },
        { c: 'b_transmision', e: 'Transmisión', tipo: 'select', opciones: opc(TRANSMISIONES) },
        { c: 'b_otros', e: 'Otros detalles (no se usan para buscar)', ancho: 'full', placeholder: 'Ej: que tenga techo, que entregue su usado…' },
      ])}</div>
    </section>
    <section class="tarjeta" id="coinciden"></section>
    <section class="tarjeta peligro"><button class="btn btn-peligro" id="borrar">Borrar interesado</button></section>`;

  const fContacto = cont.querySelector('#f-contacto');
  const fBusca = cont.querySelector('#f-busca');
  const coincidenCont = cont.querySelector('#coinciden');

  const cab = () => {
    const i = porId('interesados', id);
    cont.querySelector('#titulo').textContent = i.nombre || 'Interesado';
    cont.querySelector('#acc').innerHTML = i.telefono
      ? `<a class="btn btn-wa" href="${esc(linkWhatsApp(i.telefono))}" target="_blank" rel="noopener">WhatsApp</a>` : '';
  };
  const coinciden = () => {
    const i = porId('interesados', id);
    const autos = autosPara(i);
    let html = '<h2>Autos en stock que coinciden</h2>';
    if (!tieneBusqueda(i)) html += '<p class="chico">Cargá qué busca para ver coincidencias.</p>';
    else if (!autos.length) html += '<p class="chico">Por ahora no hay nada en stock que coincida. Cuando entre algo, va a aparecer acá y en el panel.</p>';
    else {
      html += `<ul class="lista-filas">${autos.map(v => {
        const f = fotosDe(v.id)[0];
        return `<li>
          ${f ? `<img class="miniatura" src="${esc(app.motor.urlPublica('fotos', f.path))}" alt="">` : ''}
          <div class="crece"><a href="#/vehiculo/${v.id}"><strong>${esc(nombreVehiculo(v))}</strong></a><br>
            <small>${[fmtDominio(v.dominio), fmtKm(v.km), v.color, v.precio_consultar ? 'Consultar' : fmtPlata(v.precio, v.moneda)].filter(Boolean).map(esc).join(' · ')}</small></div>
          ${i.telefono ? `<a class="btn btn-wa btn-chico" target="_blank" rel="noopener" href="${esc(linkWhatsApp(i.telefono, textoParaInteresado(i, [v])))}">Enviar</a>` : ''}
        </li>`;
      }).join('')}</ul>
      <div class="acciones">
        ${i.telefono && autos.length > 1 ? `<a class="btn btn-wa" target="_blank" rel="noopener" href="${esc(linkWhatsApp(i.telefono, textoParaInteresado(i, autos)))}">Enviar todos por WhatsApp</a>` : ''}
      </div>`;
    }
    html += `<div class="acciones">
      <button class="btn" id="copiar-cat">Copiar link del catálogo completo</button>
      ${i.telefono ? `<a class="btn btn-wa" target="_blank" rel="noopener" href="${esc(linkWhatsApp(i.telefono,
        `Hola ${(i.nombre || '').split(' ')[0]}! Te paso los autos que tenemos en ${config('nombre') || 'la concesionaria'}: ${linkCatalogo()}`))}">Enviar catálogo por WhatsApp</a>` : ''}
    </div>`;
    if (!interesadoActivo(i)) html += '<p class="nota">Este interesado no está activo, no aparece en los avisos.</p>';
    coincidenCont.innerHTML = html;
    coincidenCont.querySelector('#copiar-cat').onclick = async () => { if (await copiar(linkCatalogo())) aviso('Link copiado'); };
  };

  cab();
  coinciden();
  enlazar(fContacto, 'interesados', { id }, () => { cab(); coinciden(); });
  enlazar(fBusca, 'interesados', { id }, () => coinciden());
  fContacto.addEventListener('click', e => {
    const b = e.target.closest('[data-dias]');
    if (!b) return;
    const fecha = sumarDias(hoy(), Number(b.dataset.dias));
    guardar('interesados', { id, proximo_contacto: fecha });
    refrescarCampos(fContacto, porId('interesados', id));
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
      if (tabla === 'interesados') { refrescarCampos(fContacto, i); refrescarCampos(fBusca, i); cab(); }
      redibujarSiLibre(coincidenCont, coinciden);
    },
  };
}

