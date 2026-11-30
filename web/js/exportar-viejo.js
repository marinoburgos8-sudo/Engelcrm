// Codigo que se pega en la consola del navegador, ESTANDO ADENTRO del CRM
// viejo con tu usuario. Usa esa misma sesion para leer los datos (solo lee,
// no cambia nada) y descarga un archivo crm-viejo.json para importar en el
// CRM nuevo. No manda nada a ningun otro lado.
export const CODIGO_EXPORTAR = String.raw`(async () => {
  const b64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return atob(s); };
  // 1) La sesion del CRM viejo (queda guardada en este navegador)
  let token = null;
  for (const k of Object.keys(localStorage)) {
    try {
      const v = JSON.parse(localStorage.getItem(k));
      const t = v && (v.access_token || (v.currentSession && v.currentSession.access_token));
      if (t) token = t;
    } catch (e) {}
  }
  if (!token) { alert('No encontré la sesión. Entrá primero al CRM viejo con tu usuario y volvé a pegar el código.'); return; }
  const url = (JSON.parse(b64(token.split('.')[1])).iss || '').replace(/\/auth\/v1\/?$/, '');
  // 2) La clave pública del CRM viejo (está en sus archivos de la página)
  let clave = null;
  const archivos = [...new Set(performance.getEntriesByType('resource').map(r => r.name)
    .filter(n => n.startsWith(location.origin) && /\.m?js(\?|$)/.test(n)))];
  for (const a of archivos) {
    try {
      const txt = await (await fetch(a)).text();
      const m = txt.match(/sb_publishable_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/g) || [];
      clave = m.find(x => x.startsWith('sb_') || /anon/.test(b64(x.split('.')[1]))) || null;
      if (clave) break;
    } catch (e) {}
  }
  if (!url || !clave) { alert('No pude encontrar los datos de conexión del CRM viejo.'); return; }
  const h = { apikey: clave, Authorization: 'Bearer ' + token };
  // 3) Qué tablas hay
  let tablas = [];
  try {
    const api = await (await fetch(url + '/rest/v1/', { headers: h })).json();
    tablas = Object.keys(api.definitions || {});
  } catch (e) {}
  tablas = [...new Set([...tablas, 'ventas', 'vehiculos', 'autos', 'stock', 'autos_stock', 'permutas', 'documentos',
    'documentacion', 'archivos', 'infracciones', 'multas', 'clientes', 'interesados', 'miembros', 'usuarios'])];
  // 4) Leer todo (de a 1000 filas)
  const salida = { origen: location.origin, fecha: new Date().toISOString() };
  let total = 0;
  for (const t of tablas) {
    let filas = [];
    for (let desde = 0; ; desde += 1000) {
      const r = await fetch(url + '/rest/v1/' + encodeURIComponent(t) + '?select=*', { headers: { ...h, Range: desde + '-' + (desde + 999) } });
      if (!r.ok) break;
      const d = await r.json();
      if (!Array.isArray(d)) break;
      filas = filas.concat(d);
      if (d.length < 1000) break;
    }
    if (filas.length) { salida[t] = filas; total += filas.length; console.log(t + ': ' + filas.length + ' filas'); }
  }
  if (!total) { alert('No pude leer datos. Avisale a quien te ayuda con el CRM y mandale lo que aparece en esta ventana.'); return; }
  // 5) Descargar el archivo
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(salida, null, 1)], { type: 'application/json' }));
  a.download = 'crm-viejo.json';
  document.body.appendChild(a); a.click(); a.remove();
  alert('Listo: se descargó "crm-viejo.json" con ' + total + ' filas. Ahora cargalo en el CRM nuevo (Ajustes → Importar).');
})();`;
