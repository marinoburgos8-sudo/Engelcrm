// Codigo que se pega en la consola del navegador, en el CRM viejo (ej. Gala).
// - En la LISTA de vehiculos: abre cada vehiculo en segundo plano, lee su
//   ficha (marca, modelo, año, km, patente...) y su documentacion.
// - Dentro de UN vehiculo: lee esa ficha (para hacerlo uno por uno).
// Junta todo en un archivo para importar en el CRM nuevo y descarga los
// archivos de documentacion con la patente en el nombre.
// Solo LEE lo que se ve en pantalla: no cambia nada del CRM viejo.
export const CODIGO_EXPORTAR = String.raw`(async () => {
  const CLAVE = 'engel-exportacion-v2';
  const pausa = ms => new Promise(r => setTimeout(r, ms));
  const visible = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const limpio = s => (s || '').replace(/\s+/g, ' ').trim();
  const sinAcento = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

  // ---------- Lee los pares ETIQUETA -> valor de una ficha ----------
  function leerFicha(doc) {
    const win = doc.defaultView;
    const pares = {};
    const hojas = [...doc.body.querySelectorAll('*')].filter(e => e.children.length === 0 && visible(e));
    const esEtiqueta = e => {
      const t = limpio(e.textContent);
      if (!t || t.length > 40 || !/\p{L}{2}/u.test(t)) return false;
      const cs = win.getComputedStyle(e);
      return cs.textTransform === 'uppercase' || (t === t.toUpperCase() && parseFloat(cs.fontSize) <= 12.5);
    };
    for (const e of hojas) {
      if (!esEtiqueta(e)) continue;
      let v = e.nextElementSibling;
      if (!v) { let p = e.parentElement; while (p && !p.nextElementSibling && p !== doc.body) p = p.parentElement; v = p && p.nextElementSibling; }
      if (!v || (v.children.length === 0 && esEtiqueta(v))) continue;
      const val = limpio((v.innerText || v.textContent || '').split('\n')[0]);
      if (!val || val.length > 150) continue;
      const t = limpio(e.textContent);
      let k = t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
      if (k in pares) { if (pares[k] === val) continue; let n = 2; while ((k + ' ' + n) in pares) n++; k = k + ' ' + n; }
      pares[k] = val;
    }
    return pares;
  }
  const patenteDe = p => {
    const k = Object.keys(p).find(x => /^(patente|dominio)/i.test(sinAcento(x)));
    return k ? p[k].toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  };

  // ---------- Documentacion: links a archivos ----------
  const EXT = /\.(pdf|jpe?g|png|webp|heic|gif|docx?|xlsx?)$/i;
  const TIPOS_DOC = /titulo|\b0?8\b|formulario|cedula|informe|dominio|infracc|multa|suat|\bvtv\b|\brto\b|verificac|policial|patente|libre deuda|cat\b/i;
  // Lo que no sirve para el nombre: fechas, "Juan Perez, 12 nov 2026", estados
  const esRelleno = x => /\b\d{1,2}\s+(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?\s+\d{4}\b/i.test(x) ||
    /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(x) || /,\s*\d{1,2}\s+[a-z]{3}/i.test(x) || /^(recibido|pendiente|aprobado|rechazado|vencido|cargado|subido|en revision|-)$/i.test(x);
  // Un archivo por documento: si hay "Ver" y "Descargar" juntos, se queda con uno,
  // y el nombre sale del renglon del documento (no del texto del boton)
  function linksDocumentos(doc) {
    const genericos = /^(ver|descargar|download|abrir|open|ver archivo|vista previa|preview|eliminar|borrar|editar)$/i;
    const links = [...doc.querySelectorAll('a[href]')].filter(a => visible(a) && (
      a.hasAttribute('download') || /\.(pdf|jpe?g|png|webp|heic|docx?|xlsx?)(\?|$)/i.test(a.href) ||
      /storage|download|descarg|archivo|file|blob:/i.test(a.href)));
    const porRenglon = new Map();
    for (const a of links) {
      let caja = a.closest('li, tr, [role=row], [role=listitem]');
      if (!caja) {
        caja = a.parentElement;
        while (caja.parentElement && caja.parentElement !== doc.body && caja.parentElement.querySelectorAll('a[href]').length <= 2 &&
               (caja.parentElement.innerText || '').length < 150) caja = caja.parentElement;
      }
      const prefiere = a.hasAttribute('download') || /download|descarg/i.test(a.href + ' ' + a.textContent);
      const prev = porRenglon.get(caja);
      if (!prev || (prefiere && !prev.prefiere)) porRenglon.set(caja, { a, prefiere });
    }
    // Tipo de documento: el titulo del grupo o renglon (ej. "Título del automotor", "Formulario 08")
    const tipoDe = caja => {
      let el = caja;
      for (let nivel = 0; el && el !== doc.body && nivel < 5; nivel++, el = el.parentElement) {
        let sib = el.previousElementSibling;
        for (let k = 0; sib && k < 15; k++, sib = sib.previousElementSibling) {
          if (sib.querySelector && sib.querySelector('a[href]')) continue;
          const tx = limpio(sib.innerText || sib.textContent);
          if (tx && tx.length <= 60 && !genericos.test(tx)) return tx;
        }
      }
      return '';
    };
    return [...porRenglon.entries()].map(([caja, { a }]) => {
      // Texto del renglon sin los botones ("Ver", "download") ni el tamaño ("120 KB")
      let t = '\n' + (caja.innerText || caja.textContent || '') + '\n';
      for (const el of caja.querySelectorAll('a, button')) {
        const x = limpio(el.innerText || el.textContent);
        if (x) t = t.replace(new RegExp('(^|\\s)' + x.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&') + '(?=\\s|$)', 'g'), '\n');
      }
      t = t.replace(/\b\d+([.,]\d+)?\s*(kb|mb|bytes)\b/gi, '\n');
      const textoCaja = t.split(/\n+/).map(limpio).filter(x => x && !genericos.test(x));
      const propio = limpio(a.getAttribute('download') || '') || (genericos.test(limpio(a.textContent)) ? '' : limpio(a.textContent));
      // Del renglon: el nombre del archivo ("titu.pdf") y el tipo de documento ("Titulo o CAT").
      // Se descarta quién lo cargó, la fecha y el estado ("Recibido").
      const partes = [propio, ...textoCaja].filter(Boolean).filter(x => !esRelleno(x));
      const archivo = partes.find(x => EXT.test(x)) || '';
      const tipoEnRenglon = partes.find(x => x !== archivo && TIPOS_DOC.test(sinAcento(x)));
      const tipo = tipoEnRenglon || tipoDe(caja) || partes.find(x => x !== archivo) || '';
      const nombre = [tipo, archivo].filter(Boolean).join(' - ') || a.href.split('/').pop().split('?')[0] || 'Documento';
      return { url: a.href, nombre };
    }).filter((d, i, arr) => arr.findIndex(x => x.url === d.url) === i);
  }
  async function abrirDocumentacion(doc) {
    const boton = [...doc.querySelectorAll('button, a, [role=tab]')].find(b => visible(b) && /document/i.test(b.textContent || ''));
    if (boton) { boton.click(); await pausa(1500); }
  }
  async function bajar(url, nombre) {
    try {
      const r = await fetch(url, { credentials: 'include' });
      if (!r.ok) return false;
      const blob = await r.blob();
      // Siempre con extension (.pdf, .jpg...) segun lo que es el archivo
      const tipos = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/heic': '.heic' };
      const cab = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
      const ext = cab[0] === 0x25 && cab[1] === 0x50 ? '.pdf' : cab[0] === 0xFF && cab[1] === 0xD8 ? '.jpg' : cab[0] === 0x89 && cab[1] === 0x50 ? '.png' : (tipos[blob.type] || '');
      nombre = nombre.replace(EXT, '').replace(/[\s.\-]+$/, '') + (ext || (nombre.match(EXT) || [''])[0]);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = nombre;
      document.body.appendChild(a); a.click(); a.remove();
      await pausa(400);
      return true;
    } catch (e) { return false; }
  }

  // ---------- Acumulado (queda en esta pestaña) ----------
  let junto;
  try { junto = JSON.parse(sessionStorage.getItem(CLAVE)) || { autos: {}, tabla: null }; } catch (e) { junto = { autos: {}, tabla: null }; }
  const guardar = () => sessionStorage.setItem(CLAVE, JSON.stringify(junto));
  function descargarTodo() {
    const autos = Object.values(junto.autos);
    let columnas, filas;
    if (autos.length) {
      columnas = [...new Set(autos.flatMap(a => Object.keys(a)))];
      filas = autos.map(a => columnas.map(c => a[c] || ''));
    } else if (junto.tabla) { columnas = junto.tabla.encabezado; filas = junto.tabla.filas; } else return 0;
    const celda = x => (/[\t"\n]/.test(x) ? '"' + String(x).replace(/"/g, '""') + '"' : String(x));
    const tsv = [columnas, ...filas].map(f => f.map(celda).join('\t')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + tsv], { type: 'text/tab-separated-values;charset=utf-8' }));
    a.download = 'autos-crm-viejo.tsv';
    document.body.appendChild(a); a.click(); a.remove();
    return filas.length;
  }
  async function documentosDe(doc, patente) {
    let ok = 0, mal = 0;
    for (const d of linksDocumentos(doc)) {
      const ext = (d.url.split('?')[0].match(/\.\w{2,4}$/) || [''])[0];
      // Sin acentos: algunos navegadores descartan nombres con acentos y lo bajan como "download"
      const nombre = sinAcento(patente + ' - ' + d.nombre).replace(/[\\/:*?"<>|]+/g, '-').replace(/[^\x20-\x7E]/g, '').slice(0, 90) + (EXT.test(d.nombre) ? '' : ext);
      if (await bajar(d.url, nombre)) ok++; else mal++;
    }
    return { ok, mal };
  }

  // ---------- 1) Estoy DENTRO de un vehiculo ----------
  const ficha = leerFicha(document);
  const patenteAca = patenteDe(ficha);
  if (patenteAca && Object.keys(ficha).length >= 4) {
    junto.autos[patenteAca] = Object.assign(junto.autos[patenteAca] || {}, ficha);
    guardar();
    const docs = await documentosDe(document, patenteAca);
    const total = descargarTodo();
    alert('Listo: leí el vehículo ' + patenteAca + ' (' + Object.keys(ficha).length + ' datos). Llevás ' + total + ' vehículos.\n' +
      (docs.ok || docs.mal ? 'Archivos: ' + docs.ok + ' descargados' + (docs.mal ? ', ' + docs.mal + ' no se pudieron (bajalos a mano)' : '') + '.\n' :
        'Si los archivos están en la pestaña Documentación, abrila y volvé a correr el código para bajarlos.\n') +
      '\nPasá al siguiente vehículo, volvé a la consola, flecha ARRIBA y Enter. Al final importá el ÚLTIMO archivo descargado.');
    return;
  }
  // Pestaña Documentacion abierta (sin la ficha a la vista): usa la ultima patente leida
  const ultima = Object.keys(junto.autos).pop();
  if (!patenteAca && ultima && linksDocumentos(document).length) {
    const docs = await documentosDe(document, ultima);
    alert('Archivos de ' + ultima + ': ' + docs.ok + ' descargados' + (docs.mal ? ', ' + docs.mal + ' no se pudieron (bajalos a mano y ponele la patente al principio del nombre)' : '') + '.');
    return;
  }

  // ---------- 2) Estoy en la LISTA ----------
  const texto = c => (c.innerText || c.textContent || '').split(/\n+/).map(limpio).filter(Boolean).join(' | ');
  const tablas = [...document.querySelectorAll('table')].filter(visible);
  let filasDom = [];
  if (tablas.length) filasDom = [...tablas.sort((a, b) => b.rows.length - a.rows.length)[0].rows];
  else filasDom = [...document.querySelectorAll('[role=row]')].filter(visible);
  if (filasDom.length < 2) {
    alert('No encontré la lista de vehículos ni una ficha. Abrí la LISTA de vehículos (o un vehículo) y volvé a pegar el código.');
    return;
  }
  const celdas = r => (r.cells ? [...r.cells] : [...r.querySelectorAll('[role=columnheader],[role=cell],[role=gridcell]')]);
  const encabezado = celdas(filasDom[0]).map(texto);
  const filas = filasDom.slice(1).map(r => celdas(r).map(texto)).filter(f => f.some(x => x));
  junto.tabla = junto.tabla && JSON.stringify(junto.tabla.encabezado) === JSON.stringify(encabezado) ? junto.tabla : { encabezado, filas: [] };
  const ya = new Set(junto.tabla.filas.map(f => JSON.stringify(f)));
  for (const f of filas) if (!ya.has(JSON.stringify(f))) junto.tabla.filas.push(f);
  guardar();

  // Links a cada vehiculo (mismo sitio)
  const urls = [...new Set(filasDom.slice(1).map(r => {
    const a = [...r.querySelectorAll('a[href]')].find(x => x.href.startsWith(location.origin) && x.href !== location.href && !/^#/.test(x.getAttribute('href')));
    return a ? a.href : null;
  }).filter(Boolean))];
  if (!urls.length) {
    const total = descargarTodo();
    alert('Leí la lista (' + total + ' filas), pero no pude abrir cada vehículo solo.\nPara traer año, km y documentos: entrá a cada vehículo, volvé a la consola, flecha ARRIBA y Enter.');
    return;
  }
  if (!confirm('Encontré ' + urls.length + ' vehículos en esta página.\n¿Abro cada uno para leer todos sus datos y documentos? Tarda unos segundos por vehículo. No cierres esta pestaña.\n\n(Si el navegador pregunta si permitís descargar varios archivos, tocá Permitir.)')) {
    descargarTodo();
    return;
  }
  const marco = document.createElement('iframe');
  marco.style.cssText = 'position:fixed;left:-10000px;top:0;width:1280px;height:900px;';
  document.body.appendChild(marco);
  let leidos = 0, bajados = 0, fallidos = 0;
  for (const [i, url] of urls.entries()) {
    console.log('Leyendo ' + (i + 1) + ' de ' + urls.length + ': ' + url);
    marco.src = url;
    let p = {};
    for (let t = 0; t < 30; t++) {
      await pausa(500);
      try { const d = marco.contentDocument; if (d && d.body) { p = leerFicha(d); if (patenteDe(p) && Object.keys(p).length >= 4) break; } } catch (e) { break; }
    }
    const pat = patenteDe(p);
    if (!pat) continue;
    await pausa(500);
    p = Object.assign(p, leerFicha(marco.contentDocument));
    junto.autos[pat] = Object.assign(junto.autos[pat] || {}, p);
    guardar();
    leidos++;
    let docs = await documentosDe(marco.contentDocument, pat);
    if (!docs.ok && !docs.mal) { await abrirDocumentacion(marco.contentDocument); docs = await documentosDe(marco.contentDocument, pat); }
    bajados += docs.ok; fallidos += docs.mal;
  }
  marco.remove();
  const total = descargarTodo();
  alert('Listo: leí ' + leidos + ' de ' + urls.length + ' vehículos (en total ' + total + ').\n' +
    'Archivos descargados: ' + bajados + (fallidos ? ' (' + fallidos + ' no se pudieron: bajalos a mano y poné la patente al principio del nombre)' : '') + '.\n\n' +
    'Si hay más páginas en la lista: pasá a la siguiente, flecha ARRIBA y Enter.\n' +
    'Al final, en el CRM nuevo importá el ÚLTIMO "autos-crm-viejo.tsv" y después subí los archivos en "Archivos de documentación".');
})();`;
