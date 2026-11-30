// Codigo que se pega en la consola del navegador, en la pagina del CRM viejo
// donde se ve la LISTA de autos. Lee la tabla visible en pantalla (lo mismo
// que se podria copiar a mano), la va juntando pagina por pagina y descarga
// un archivo para importar en el CRM nuevo. No cambia nada del CRM viejo ni
// manda datos a ningun lado.
export const CODIGO_EXPORTAR = String.raw`(() => {
  const visible = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const texto = c => (c.innerText || c.textContent || '').replace(/\s+/g, ' ').trim();
  let filas = [];
  const tablas = [...document.querySelectorAll('table')].filter(visible);
  if (tablas.length) {
    const t = tablas.sort((a, b) => b.rows.length - a.rows.length)[0];
    filas = [...t.rows].map(r => [...r.cells].map(texto));
  } else {
    const rows = [...document.querySelectorAll('[role=row]')].filter(visible);
    filas = rows.map(r => [...r.querySelectorAll('[role=columnheader],[role=cell],[role=gridcell]')].map(texto));
  }
  filas = filas.filter(f => f.length > 1 && f.some(x => x));
  if (filas.length < 2) {
    alert('No encontré una tabla de autos en esta página. Abrí la LISTA de vehículos (stock) y volvé a pegar el código. Si igual no anda, mandale una captura de la lista a quien te ayuda con el CRM.');
    return;
  }
  // Junta lo de varias paginas (se guarda en esta pestaña hasta cerrarla)
  const CLAVE = 'engel-exportacion';
  let junto;
  try { junto = JSON.parse(sessionStorage.getItem(CLAVE)); } catch (e) { junto = null; }
  const encabezado = filas[0];
  if (!junto || JSON.stringify(junto.encabezado) !== JSON.stringify(encabezado)) junto = { encabezado, filas: [] };
  const ya = new Set(junto.filas.map(f => JSON.stringify(f)));
  let nuevas = 0;
  for (const f of filas.slice(1)) {
    if (JSON.stringify(f) === JSON.stringify(encabezado)) continue;
    const k = JSON.stringify(f);
    if (!ya.has(k)) { ya.add(k); junto.filas.push(f); nuevas++; }
  }
  sessionStorage.setItem(CLAVE, JSON.stringify(junto));
  const celda = x => (/[\t"\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x);
  const tsv = [junto.encabezado, ...junto.filas].map(f => f.map(celda).join('\t')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + tsv], { type: 'text/tab-separated-values;charset=utf-8' }));
  a.download = 'autos-crm-viejo.tsv';
  document.body.appendChild(a); a.click(); a.remove();
  alert('Listo: ' + nuevas + ' autos de esta página (en total ' + junto.filas.length + ').\n\n' +
    'Si la lista tiene más páginas: pasá a la siguiente, volvé a la consola, apretá la flecha ARRIBA y Enter.\n\n' +
    'Cuando termines, importá en el CRM nuevo el ÚLTIMO archivo descargado (tiene todo junto).');
})();`;
