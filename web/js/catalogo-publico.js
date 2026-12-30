// Catalogo publico (sin usuario). Solo usa catalogo_publico() y catalogo_config(),
// que devuelven datos de publicacion: nunca titulares, papeles ni multas.
import { obtenerMotor } from './db.js';
import { icono, ponerIconos } from './iconos.js';
import { esc, fmtKm, fmtNum, fmtPlata, linkWhatsApp, normTexto, copiar } from './util.js';
import { TIPOS, familiaTipo } from './constantes.js';
import { sinPatente } from './patentes.js';

const $ = s => document.querySelector(s);
let motor;
let autos = [];
let cfg = {};
let alturaLista = 0; // donde estaba la lista al abrir un auto: al volver, sigue en el mismo lugar
const FILTROS = ['tipo', 'marca', 'modelo', 'desde', 'hasta', 'precio', 'caja'];
const filtro = { texto: '', orden: 'fotos', ...Object.fromEntries(FILTROS.map(f => [f, ''])) };
const GRUPOS = { auto: 'Autos', camioneta: 'Camionetas', utilitario: 'Utilitarios', moto: 'Motos' };
const TOPES = { USD: [5, 8, 10, 12, 15, 18, 20, 25, 30, 35, 40, 50, 60, 80, 100, 150], ARS: [3, 5, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150] };

const titulo = a => [a.marca, a.modelo].filter(Boolean).join(' ') || a.version || TIPOS[a.tipo] || 'Vehículo';
const nombre = a => [a.marca, a.modelo, a.version].filter(Boolean).join(' ') || titulo(a);
const version = a => (a.marca || a.modelo ? a.version : '');
const precio = a => (a.precio == null ? 'Consultar precio' : fmtPlata(a.precio, a.moneda));
const foto = p => motor.urlPublica('fotos', p);
const extra = () => (/[?&]demo\b/.test(location.search) ? 'demo&' : '');
const urlLista = () => `?${extra().replace(/&$/, '')}`;
const linkAuto = a => `${location.origin}${location.pathname}?${extra()}auto=${a.id}`;
const msgWA = a => `Hola! Me interesa el ${nombre(a)}${a.anio ? ' ' + a.anio : ''} que vi en el catálogo: ${linkAuto(a)}`;
const sinFoto = '<span class="sin-foto">Pedinos las fotos</span>';
const huecoFoto = () => `${icono('auto', 'ic-vacio')}${sinFoto}`;

async function iniciar() {
  ponerIconos();
  try {
    motor = await obtenerMotor();
    [autos, cfg] = await Promise.all([motor.rpc('catalogo_publico'), motor.rpc('catalogo_config')]);
    autos = (autos || []).map(a => sinPatente(a)); // la base ya las saca: esto es un segundo control
    cfg ||= {};
  } catch {
    $('#contenido').innerHTML = '<p class="vacio">No pudimos cargar el catálogo en este momento. Probá de nuevo en un rato.</p>';
    return;
  }
  if (cfg.nombre) $('#nombre').textContent = cfg.nombre;
  if (cfg.whatsapp) {
    const wa = $('#wa-cab');
    wa.href = linkWhatsApp(cfg.whatsapp, 'Hola! Quería hacer una consulta.');
    wa.hidden = false;
  }
  const insta = (cfg.instagram || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?].*$/, '');
  $('#pie').innerHTML = `<div class="cont pie-in">
    <strong>${esc(cfg.nombre || '')}</strong>
    ${cfg.direccion ? `<a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(`${cfg.nombre || ''} ${cfg.direccion}`.trim())}" target="_blank" rel="noopener">${icono('ubicacion')}${esc(cfg.direccion)}</a>` : ''}
    ${cfg.whatsapp ? `<a href="${esc(linkWhatsApp(cfg.whatsapp))}" target="_blank" rel="noopener">${icono('telefono')}${esc(cfg.whatsapp)}</a>` : ''}
    ${insta ? `<a href="https://instagram.com/${encodeURIComponent(insta)}" target="_blank" rel="noopener">${icono('instagram')}@${esc(insta)}</a>` : ''}
  </div>`;
  $('#inicio').href = urlLista();
  history.scrollRestoration = 'manual';
  window.addEventListener('popstate', mostrar);
  // Una foto que no carga no deja un hueco roto
  document.addEventListener('error', e => { if (e.target.matches?.('.auto-img img')) e.target.outerHTML = huecoFoto(); }, true);
  // Las tarjetas abren el auto sin recargar la pagina (con Ctrl o el boton del medio, en otra pestaña)
  $('#contenido').addEventListener('click', e => {
    const a = e.target.closest('a.auto, #volver');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    ir(a.getAttribute('href'));
  });
  mostrar();
}

function mostrar() {
  const id = new URLSearchParams(location.search).get('auto');
  document.body.classList.toggle('en-ficha', Boolean(id));
  if (id) detalle(id);
  else lista();
  window.scrollTo(0, id ? 0 : alturaLista);
}

function ir(url) {
  if (!document.body.classList.contains('en-ficha')) alturaLista = window.scrollY;
  history.pushState(null, '', url);
  mostrar();
}

function tarjeta(a) {
  const datos = [a.anio, fmtKm(a.km), a.transmision || a.combustible].filter(Boolean);
  return `<a class="auto" href="?${extra()}auto=${a.id}" data-id="${a.id}">
    <div class="auto-img">${a.fotos[0] ? `<img src="${esc(foto(a.fotos[0]))}" alt="${esc(nombre(a))}" loading="lazy">` : huecoFoto()}
      ${a.fotos.length > 1 ? `<span class="cant-fotos">${icono('foto')}${a.fotos.length}</span>` : ''}</div>
    <div class="auto-txt">
      <h2>${esc(titulo(a))}</h2>
      <p class="version">${esc(version(a) || '')}</p>
      <p class="datos">${datos.map(d => `<span>${esc(d)}</span>`).join('')}</p>
      <div class="auto-pie"><span class="precio${a.precio == null ? ' consultar' : ''}">${esc(precio(a))}</span><span class="ver">Ver${icono('derecha')}</span></div>
    </div>
  </a>`;
}

// ------------------------------- Lista -------------------------------
const unicos = (campo, lista = autos) => [...new Set(lista.map(a => a[campo]).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'es', { numeric: true }));
const esDelTipo = (a, t) => !t || a.tipo === t || familiaTipo(a.tipo) === t;

// El tope de precio se elige en la moneda que mas se usa
function topesPrecio() {
  const con = autos.filter(a => a.precio != null);
  const moneda = con.filter(a => a.moneda === 'USD').length * 2 >= con.length ? 'USD' : 'ARS';
  const ps = con.filter(a => a.moneda === moneda).map(a => a.precio);
  const paso = moneda === 'USD' ? 1000 : 1000000;
  return { moneda, topes: TOPES[moneda].map(n => n * paso).filter(n => n > Math.min(...ps) && n < Math.max(...ps)) };
}

function lista() {
  document.title = `${cfg.nombre ? `${cfg.nombre} — ` : ''}Vehículos disponibles`;
  const anios = unicos('anio');
  const cajas = unicos('transmision');
  const { moneda, topes } = topesPrecio();
  const opcion = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`;
  const elegir = (id, etiqueta, todos, ops) => (ops.length ? `<label class="filtro"><span>${etiqueta}</span><select id="${id}">${opcion('', todos)}${ops.map(([v, t]) => opcion(v, t)).join('')}</select></label>` : '');
  const iguales = l => l.map(x => [x, x]);
  $('#contenido').innerHTML = `
    <section class="portada"><div class="cont">
      <h1>Vehículos disponibles</h1>
      ${cfg.texto_catalogo ? `<p>${esc(cfg.texto_catalogo)}</p>` : ''}
      ${autos.length ? `<div class="buscador">${icono('buscar')}<input type="search" id="q" placeholder="Buscar marca, modelo o versión" value="${esc(filtro.texto)}" aria-label="Buscar"></div>` : ''}
    </div></section>
    <div class="cont cuerpo">
      ${autos.length ? `<div id="tipos"></div>
      <div class="controles"><div class="panel-filtros" id="panel-filtros">
        ${elegir('marca', 'Marca', 'Todas', iguales(unicos('marca')))}
        <label class="filtro"><span>Modelo</span><select id="modelo"></select></label>
        ${elegir('desde', 'Año desde', 'Cualquiera', iguales(anios))}
        ${elegir('hasta', 'Año hasta', 'Cualquiera', iguales([...anios].reverse()))}
        ${elegir('precio', `Precio hasta (${moneda === 'USD' ? 'US$' : '$'})`, 'Cualquiera', topes.map(n => [n, fmtNum(n)]))}
        ${cajas.length > 1 ? elegir('caja', 'Transmisión', 'Todas', iguales(cajas)) : ''}
      </div>
      <div class="cantidad-fila">
        <button type="button" class="btn-sec btn-filtros" id="ver-filtros" aria-expanded="false" aria-controls="panel-filtros">${icono('filtros')}<span>Filtros</span></button>
        <p class="cantidad" id="cantidad" role="status"></p>
        <button type="button" class="btn-limpiar" id="limpiar" hidden>Limpiar filtros</button>
        <select id="orden" class="orden" aria-label="Ordenar">
          ${opcion('fotos', 'Con fotos primero')}${opcion('recientes', 'Más recientes')}${opcion('menor', 'Menor precio')}${opcion('mayor', 'Mayor precio')}${opcion('anio', 'Más nuevos')}${opcion('km', 'Menos km')}
        </select>
      </div></div>` : ''}
      <div class="grilla" id="grilla"></div>
      ${cfg.whatsapp && autos.length ? `<section class="ayuda"><div><h2>¿No encontraste lo que buscás?</h2><p>Contanos qué vehículo querés y te respondemos por WhatsApp.</p></div>
        <a class="btn-wa" href="${esc(linkWhatsApp(cfg.whatsapp, 'Hola! Estoy buscando un vehículo que no vi en el catálogo: '))}" target="_blank" rel="noopener">${icono('whatsapp')}Escribinos</a></section>` : ''}
    </div>`;
  if (!autos.length) {
    $('#grilla').innerHTML = '<p class="vacio">En este momento no hay vehículos publicados. ¡Escribinos y te avisamos cuando entre algo!</p>';
    return;
  }
  // Los modelos dependen de la marca elegida (solo los que hay publicados)
  const modelos = () => {
    const ms = unicos('modelo', autos.filter(a => !filtro.marca || a.marca === filtro.marca));
    if (filtro.modelo && !ms.includes(filtro.modelo)) filtro.modelo = '';
    $('#modelo').innerHTML = opcion('', ms.length ? 'Todos' : '—') + ms.map(m => opcion(m, m)).join('');
    $('#modelo').value = filtro.modelo;
  };
  modelos();
  for (const k of [...FILTROS, 'orden']) {
    const el = $(`select#${k}`);
    if (!el) continue;
    el.value = filtro[k];
    el.onchange = () => {
      filtro[k] = el.value;
      if (k === 'marca') modelos();
      dibujarGrilla();
    };
  }
  $('#q').oninput = e => { filtro.texto = e.target.value; dibujarGrilla(); };
  $('#limpiar').onclick = () => {
    for (const k of ['texto', ...FILTROS]) filtro[k] = '';
    lista();
  };
  // En el celular los filtros se abren con un boton, asi los autos se ven de entrada
  $('#ver-filtros').onclick = () => {
    const abierto = $('#panel-filtros').classList.toggle('abierto');
    $('#ver-filtros').setAttribute('aria-expanded', abierto);
  };
  $('#tipos').onclick = e => {
    const b = e.target.closest('[data-tipo]');
    if (!b) return;
    filtro.tipo = b.dataset.tipo;
    dibujarTipos();
    dibujarGrilla();
    $(`#tipos [data-tipo="${filtro.tipo}"]`)?.focus({ preventScroll: true });
  };
  dibujarTipos();
  dibujarGrilla();
}

// Botones de tipo: primero el grupo (Autos, Camionetas...) y, al elegirlo, lo que hay adentro (SUV, Pick-up...)
function dibujarTipos() {
  const cuantos = t => autos.filter(a => esDelTipo(a, t)).length;
  const boton = (t, texto) => `<button type="button" data-tipo="${t}" aria-pressed="${filtro.tipo === t}">${texto} <small>${cuantos(t)}</small></button>`;
  const grupos = Object.keys(GRUPOS).filter(cuantos);
  const grupo = filtro.tipo && familiaTipo(filtro.tipo);
  const adentro = Object.keys(TIPOS).filter(t => t !== grupo && familiaTipo(t) === grupo && cuantos(t));
  const marcado = t => (t === grupo && filtro.tipo !== t ? ' class="abierto"' : '');
  $('#tipos').innerHTML = grupos.length < 2 && !adentro.length ? '' : `
    <div class="tipos" role="group" aria-label="Tipo de vehículo">${boton('', 'Todos')}${grupos.map(t => boton(t, GRUPOS[t]).replace('<button', `<button${marcado(t)}`)).join('')}</div>
    ${adentro.length > 1 ? `<div class="tipos chicos" role="group" aria-label="${GRUPOS[grupo]}">${adentro.map(t => boton(t, TIPOS[t])).join('')}</div>` : ''}`;
}

function dibujarGrilla() {
  const t = normTexto(filtro.texto);
  const { moneda } = topesPrecio();
  const orden = {
    fotos: (a, b) => Boolean(b.fotos.length) - Boolean(a.fotos.length),
    recientes: () => 0,
    menor: (a, b) => (a.moneda === b.moneda ? (a.precio ?? Infinity) - (b.precio ?? Infinity) || 0 : a.moneda === 'ARS' ? -1 : 1),
    mayor: (a, b) => (a.moneda === b.moneda ? (b.precio ?? -1) - (a.precio ?? -1) : a.moneda === 'USD' ? -1 : 1),
    anio: (a, b) => (b.anio || 0) - (a.anio || 0),
    km: (a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || 0,
  }[filtro.orden];
  const vs = autos
    .filter(a => esDelTipo(a, filtro.tipo))
    .filter(a => !filtro.marca || a.marca === filtro.marca)
    .filter(a => !filtro.modelo || a.modelo === filtro.modelo)
    .filter(a => !filtro.desde || (a.anio && a.anio >= Number(filtro.desde)))
    .filter(a => !filtro.hasta || (a.anio && a.anio <= Number(filtro.hasta)))
    .filter(a => !filtro.precio || (a.precio != null && a.moneda === moneda && a.precio <= Number(filtro.precio)))
    .filter(a => !filtro.caja || a.transmision === filtro.caja)
    .filter(a => !t || normTexto(`${a.marca} ${a.modelo} ${a.version} ${a.anio || ''} ${a.color}`).includes(t))
    .sort(orden);
  const puestos = FILTROS.filter(k => k !== 'tipo' && filtro[k]).length;
  $('#ver-filtros span').textContent = puestos ? `Filtros (${puestos})` : 'Filtros';
  $('#limpiar').hidden = !(filtro.texto || filtro.tipo || puestos);
  $('#cantidad').textContent = `${vs.length} vehículo${vs.length === 1 ? '' : 's'}`;
  $('#grilla').innerHTML = vs.map(tarjeta).join('') || '<p class="vacio">No encontramos vehículos con esa búsqueda. Probá con menos filtros.</p>';
}

// ------------------------------ Detalle ------------------------------
// Otros parecidos: del mismo grupo y con el precio mas cercano
function parecidos(a) {
  const lejos = b => (a.precio != null && b.precio != null && a.moneda === b.moneda ? Math.abs(a.precio - b.precio) : Infinity);
  return autos.filter(b => b.id !== a.id && familiaTipo(b.tipo) === familiaTipo(a.tipo)).sort((x, y) => lejos(x) - lejos(y) || 0).slice(0, 4);
}

function detalle(id) {
  const a = autos.find(x => x.id === id);
  const volver = `<a class="volver" href="${urlLista()}" id="volver">${icono('atras')} Ver todos los vehículos</a>`;
  if (!a) {
    document.title = `${cfg.nombre || 'Catálogo'} — Vehículos disponibles`;
    $('#contenido').innerHTML = `<div class="cont cuerpo">${volver}<div class="vacio"><h1>Este vehículo ya no está disponible</h1>
      <p>Puede que se haya vendido. Mirá los demás o escribinos.</p></div></div>`;
    return;
  }
  document.title = `${nombre(a)} ${a.anio || ''} — ${cfg.nombre || 'Catálogo'}`;
  const specs = [
    ['Año', a.anio], ['Kilómetros', fmtKm(a.km)], ['Combustible', a.combustible], ['Transmisión', a.transmision],
    ['Color', a.color], ['Tipo', TIPOS[a.tipo]],
  ].filter(x => x[1]);
  const wa = (texto, clase) => (cfg.whatsapp ? `<a class="btn-wa ${clase}" href="${esc(linkWhatsApp(cfg.whatsapp, msgWA(a)))}" target="_blank" rel="noopener">${icono('whatsapp')}${texto}</a>` : '');
  const varias = a.fotos.length > 1;
  const otros = parecidos(a);
  $('#contenido').innerHTML = `<div class="cont cuerpo">${volver}
    <article class="ficha">
      <div class="galeria">
        <div class="principal${a.fotos.length ? '' : ' vacia'}">
          ${a.fotos.length ? `<img id="foto-grande" src="${esc(foto(a.fotos[0]))}" alt="${esc(nombre(a))}">` : huecoFoto()}
          ${varias ? `<button class="flecha izq" id="ant" aria-label="Foto anterior">${icono('izquierda')}</button><button class="flecha der" id="sig" aria-label="Foto siguiente">${icono('derecha')}</button><span class="num-foto" id="num-foto"></span>` : ''}
        </div>
        ${varias ? `<div class="miniaturas">${a.fotos.map((p, i) => `<button data-i="${i}" aria-label="Foto ${i + 1}"><img src="${esc(foto(p))}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
      </div>
      <div class="info">
        <h1>${esc(titulo(a))}</h1>
        ${version(a) ? `<p class="version">${esc(version(a))}</p>` : ''}
        <p class="datos">${[a.anio, fmtKm(a.km)].filter(Boolean).map(d => `<span>${esc(d)}</span>`).join('')}</p>
        <div class="precio grande">${esc(precio(a))}</div>
        <div class="botones">
          ${wa('Consultar por WhatsApp', 'grande')}
          <button class="btn-sec" id="compartir">${icono('enviar')}<span>Compartir</span></button>
        </div>
      </div>
      <div class="detalles">
        ${specs.length ? `<h2>Características</h2><dl class="specs">${specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
        ${a.descripcion ? `<h2>Descripción</h2><p class="desc">${esc(a.descripcion)}</p>` : ''}
      </div>
    </article>
    ${otros.length ? `<section class="otros"><h2>También te puede interesar</h2><div class="grilla">${otros.map(tarjeta).join('')}</div></section>` : ''}
    </div>
    ${cfg.whatsapp ? `<div class="barra"><span class="precio">${esc(precio(a))}</span>${wa('Consultar', '')}</div>` : ''}`;

  if (varias) galeria(a);
  $('#compartir').onclick = async () => {
    const url = linkAuto(a);
    if (navigator.share) {
      try { await navigator.share({ title: nombre(a), url }); } catch { /* cancelado */ }
    } else if (await copiar(url)) {
      $('#compartir span').textContent = '¡Link copiado!';
    }
  };
}

function galeria(a) {
  let i = 0;
  const img = $('#foto-grande');
  const tira = $('.miniaturas');
  const poner = n => {
    i = (n + a.fotos.length) % a.fotos.length;
    img.src = foto(a.fotos[i]);
    $('#num-foto').textContent = `${i + 1} / ${a.fotos.length}`;
    tira.querySelectorAll('button').forEach((b, k) => b.classList.toggle('activa', k === i));
    const b = tira.children[i];
    tira.scrollLeft = b.offsetLeft - (tira.clientWidth - b.offsetWidth) / 2;
    document.createElement('img').src = foto(a.fotos[(i + 1) % a.fotos.length]); // la que sigue, ya lista
  };
  poner(0);
  $('#ant').onclick = () => poner(i - 1);
  $('#sig').onclick = () => poner(i + 1);
  tira.onclick = e => { const b = e.target.closest('[data-i]'); if (b) poner(Number(b.dataset.i)); };
  $('.galeria').onkeydown = e => {
    if (e.key === 'ArrowLeft') poner(i - 1);
    else if (e.key === 'ArrowRight') poner(i + 1);
  };
  let x0 = null;
  img.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  img.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) poner(i + (dx < 0 ? 1 : -1));
    x0 = null;
  });
}

iniciar();
