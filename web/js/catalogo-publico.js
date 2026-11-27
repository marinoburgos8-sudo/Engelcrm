// Catalogo publico (sin usuario). Solo usa catalogo_publico() y catalogo_config(),
// que devuelven datos de publicacion: nunca titulares, papeles ni multas.
import { obtenerMotor } from './db.js';
import { icono } from './iconos.js';
import { esc, fmtKm, fmtPlata, linkWhatsApp, normTexto, copiar } from './util.js';
import { TIPOS } from './constantes.js';

const $ = s => document.querySelector(s);
let motor;
let autos = [];
let cfg = {};
const filtro = { texto: '', tipo: '', marca: '', orden: 'recientes' };

const nombre = a => [a.marca, a.modelo, a.version].filter(Boolean).join(' ') || TIPOS[a.tipo] || 'Vehículo';
const precio = a => (a.precio == null ? 'Consultar' : fmtPlata(a.precio, a.moneda));
const foto = p => motor.urlPublica('fotos', p);
const extra = () => (/[?&]demo\b/.test(location.search) ? 'demo&' : '');
const linkAuto = a => `${location.origin}${location.pathname}?${extra()}auto=${a.id}`;
const msgWA = a => `Hola! Me interesa el ${nombre(a)}${a.anio ? ' ' + a.anio : ''} que vi en el catálogo: ${linkAuto(a)}`;

async function iniciar() {
  try {
    motor = await obtenerMotor();
    [autos, cfg] = await Promise.all([motor.rpc('catalogo_publico'), motor.rpc('catalogo_config')]);
    autos ||= [];
    cfg ||= {};
  } catch {
    $('#contenido').innerHTML = '<p class="vacio">No pudimos cargar el catálogo en este momento. Probá de nuevo en un rato.</p>';
    return;
  }
  if (cfg.nombre) {
    $('#nombre').textContent = cfg.nombre;
    document.title = `${cfg.nombre} — Vehículos disponibles`;
  }
  if (cfg.whatsapp) {
    const wa = $('#wa-cab');
    wa.href = linkWhatsApp(cfg.whatsapp, 'Hola! Quería hacer una consulta.');
    wa.hidden = false;
  }
  $('#pie').innerHTML = `<div class="cont">
    <strong>${esc(cfg.nombre || '')}</strong>
    ${cfg.direccion ? `<div>${icono('ubicacion')} ${esc(cfg.direccion)}</div>` : ''}
    ${cfg.whatsapp ? `<div>${icono('telefono')} <a href="${esc(linkWhatsApp(cfg.whatsapp))}" target="_blank" rel="noopener">${esc(cfg.whatsapp)}</a></div>` : ''}
    ${cfg.instagram ? `<div>${icono('instagram')} <a href="https://instagram.com/${esc(cfg.instagram.replace(/^@/, ''))}" target="_blank" rel="noopener">${esc(cfg.instagram)}</a></div>` : ''}
  </div>`;
  $('#inicio').href = `?${extra().replace(/&$/, '')}`;
  window.addEventListener('popstate', mostrar);
  mostrar();
}

function mostrar() {
  const id = new URLSearchParams(location.search).get('auto');
  if (id) detalle(id);
  else lista();
  window.scrollTo(0, 0);
}

function ir(url) {
  history.pushState(null, '', url);
  mostrar();
}

// ------------------------------- Lista -------------------------------
function lista() {
  const marcas = [...new Set(autos.map(a => a.marca).filter(Boolean))].sort();
  const tipos = [...new Set(autos.map(a => a.tipo))];
  $('#contenido').innerHTML = `
    ${cfg.texto_catalogo ? `<p class="intro">${esc(cfg.texto_catalogo)}</p>` : ''}
    <div class="filtros">
      <input type="search" id="q" placeholder="Buscar marca o modelo" value="${esc(filtro.texto)}" aria-label="Buscar">
      ${tipos.length > 1 ? `<select id="tipo" aria-label="Tipo"><option value="">Todos los tipos</option>${tipos.map(t => `<option value="${t}">${esc(TIPOS[t] || t)}</option>`).join('')}</select>` : ''}
      ${marcas.length > 1 ? `<select id="marca" aria-label="Marca"><option value="">Todas las marcas</option>${marcas.map(m => `<option>${esc(m)}</option>`).join('')}</select>` : ''}
      <select id="orden" aria-label="Ordenar">
        <option value="recientes">Más recientes</option><option value="menor">Menor precio</option>
        <option value="mayor">Mayor precio</option><option value="anio">Más nuevos</option><option value="km">Menos km</option>
      </select>
    </div>
    <p class="cantidad" id="cantidad"></p>
    <div class="grilla" id="grilla"></div>`;
  for (const k of ['tipo', 'marca', 'orden']) {
    const el = $(`#${k}`);
    if (!el) continue;
    el.value = filtro[k];
    el.onchange = () => { filtro[k] = el.value; dibujarGrilla(); };
  }
  $('#q').oninput = e => { filtro.texto = e.target.value; dibujarGrilla(); };
  dibujarGrilla();
}

function dibujarGrilla() {
  const t = normTexto(filtro.texto);
  const orden = {
    recientes: () => 0,
    menor: (a, b) => (a.moneda === b.moneda ? (a.precio ?? Infinity) - (b.precio ?? Infinity) : a.moneda === 'ARS' ? -1 : 1),
    mayor: (a, b) => (a.moneda === b.moneda ? (b.precio ?? -1) - (a.precio ?? -1) : a.moneda === 'USD' ? -1 : 1),
    anio: (a, b) => (b.anio || 0) - (a.anio || 0),
    km: (a, b) => (a.km ?? Infinity) - (b.km ?? Infinity),
  }[filtro.orden];
  const vs = autos
    .filter(a => !filtro.tipo || a.tipo === filtro.tipo)
    .filter(a => !filtro.marca || a.marca === filtro.marca)
    .filter(a => !t || normTexto(`${a.marca} ${a.modelo} ${a.version} ${a.anio || ''} ${a.color}`).includes(t))
    .sort(orden);
  $('#cantidad').textContent = autos.length ? `${vs.length} vehículo${vs.length === 1 ? '' : 's'}` : '';
  $('#grilla').innerHTML = vs.length ? vs.map(a => `
    <a class="auto" href="?${extra()}auto=${a.id}" data-id="${a.id}">
      <div class="auto-img">${a.fotos[0] ? `<img src="${esc(foto(a.fotos[0]))}" alt="${esc(nombre(a))}" loading="lazy">` : icono('auto', 'ic-vacio')}</div>
      <div class="auto-txt">
        <h2>${esc(nombre(a))}</h2>
        <div class="datos">${[a.anio, fmtKm(a.km), a.combustible].filter(Boolean).map(esc).join(' · ')}</div>
        <div class="precio">${esc(precio(a))}</div>
      </div>
    </a>`).join('')
    : `<p class="vacio">${autos.length ? 'No encontramos vehículos con esa búsqueda.' : 'En este momento no hay vehículos publicados. ¡Escribinos y te avisamos cuando entre algo!'}</p>`;
  $('#grilla').onclick = e => {
    const a = e.target.closest('a.auto');
    if (a && !e.ctrlKey && !e.metaKey) { e.preventDefault(); ir(a.getAttribute('href')); }
  };
}

// ------------------------------ Detalle ------------------------------
function detalle(id) {
  const a = autos.find(x => x.id === id);
  const volver = `<a class="volver" href="?${extra().replace(/&$/, '')}" id="volver">${icono('atras')} Ver todos los vehículos</a>`;
  if (!a) {
    $('#contenido').innerHTML = `${volver}<div class="vacio"><h1>Este vehículo ya no está disponible</h1>
      <p>Puede que se haya vendido. Mirá los demás o escribinos.</p></div>`;
    enlazarVolver();
    return;
  }
  document.title = `${nombre(a)} ${a.anio || ''} — ${cfg.nombre || 'Catálogo'}`;
  const specs = [
    ['Año', a.anio], ['Kilómetros', fmtKm(a.km)], ['Combustible', a.combustible], ['Transmisión', a.transmision],
    ['Color', a.color], ['Tipo', TIPOS[a.tipo]],
  ].filter(x => x[1]);
  $('#contenido').innerHTML = `${volver}
    <article class="ficha">
      <div class="galeria">
        <div class="principal">
          ${a.fotos.length ? `<img id="foto-grande" src="${esc(foto(a.fotos[0]))}" alt="${esc(nombre(a))}">` : icono('auto', 'ic-vacio')}
          ${a.fotos.length > 1 ? `<button class="flecha izq" id="ant" aria-label="Foto anterior">${icono('izquierda')}</button><button class="flecha der" id="sig" aria-label="Foto siguiente">${icono('derecha')}</button><span class="num-foto" id="num-foto"></span>` : ''}
        </div>
        ${a.fotos.length > 1 ? `<div class="miniaturas">${a.fotos.map((p, i) => `<button data-i="${i}" aria-label="Foto ${i + 1}"><img src="${esc(foto(p))}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
      </div>
      <div class="info">
        <h1>${esc(nombre(a))}</h1>
        <div class="precio grande">${esc(precio(a))}</div>
        <dl class="specs">${specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        ${a.descripcion ? `<p class="desc">${esc(a.descripcion)}</p>` : ''}
        <div class="botones">
          ${cfg.whatsapp ? `<a class="btn-wa grande" href="${esc(linkWhatsApp(cfg.whatsapp, msgWA(a)))}" target="_blank" rel="noopener">Consultar por WhatsApp</a>` : ''}
          <button class="btn-sec" id="compartir">Compartir</button>
        </div>
      </div>
    </article>`;
  enlazarVolver();

  if (a.fotos.length > 1) {
    let i = 0;
    const img = $('#foto-grande');
    const poner = n => {
      i = (n + a.fotos.length) % a.fotos.length;
      img.src = foto(a.fotos[i]);
      $('#num-foto').textContent = `${i + 1} / ${a.fotos.length}`;
      document.querySelectorAll('.miniaturas button').forEach((b, k) => b.classList.toggle('activa', k === i));
    };
    poner(0);
    $('#ant').onclick = () => poner(i - 1);
    $('#sig').onclick = () => poner(i + 1);
    document.querySelector('.miniaturas').onclick = e => { const b = e.target.closest('[data-i]'); if (b) poner(Number(b.dataset.i)); };
    let x0 = null;
    img.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    img.addEventListener('touchend', e => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) poner(i + (dx < 0 ? 1 : -1));
      x0 = null;
    });
  }
  $('#compartir').onclick = async () => {
    const url = linkAuto(a);
    if (navigator.share) {
      try { await navigator.share({ title: nombre(a), url }); } catch { /* cancelado */ }
    } else if (await copiar(url)) {
      $('#compartir').textContent = '¡Link copiado!';
    }
  };
}

function enlazarVolver() {
  $('#volver').onclick = e => { e.preventDefault(); ir($('#volver').getAttribute('href') || '?'); };
}

iniciar();
