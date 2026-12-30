import { filas, guardar, recargar } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, dialogo, aviso, confirmar, fmtFechaHora, dispositivo } from '../util.js';
import { app } from '../estado-app.js';
import { explicarError } from '../db.js';

// Contraseña al azar, facil de dictar (sin 0/O ni 1/l/I)
function claveAlAzar() {
  const letras = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint32Array(14));
  return [...r].map(n => letras[n % letras.length]).join('').replace(/(.{7})/, '$1-');
}

export default function usuarios(cont) {
  let seg = null; // panorama de seguridad (verificacion, sesiones, ingresos)
  let errorSeg = '';

  const cargarSeguridad = async () => {
    try { seg = await app.motor.seguridad(); errorSeg = ''; } catch (e) { errorSeg = explicarError(e); }
    dibujar();
  };

  const dibujar = () => {
    const ms = [...filas('miembros')].sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre));
    const datos = id => seg?.usuarios.find(u => u.user_id === id);
    const nombreDe = id => { const m = ms.find(x => x.user_id === id); return m?.nombre || m?.email || datos(id)?.email || 'Usuario borrado'; };
    const sesiones = (seg?.usuarios || []).flatMap(u => (u.sesiones || []).map(x => ({ ...x, user_id: u.user_id })))
      .sort((a, b) => ((a.refreshed_at || a.updated_at || a.created_at) < (b.refreshed_at || b.updated_at || b.created_at) ? 1 : -1));
    // Ingresos: los que anota el CRM (con dispositivo) y los que guarda Supabase (incluye los anteriores)
    const vistos = new Set();
    const ingresos = [
      ...(seg?.ingresos || []).map(i => ({ user_id: i.user_id, fecha: i.fecha, ip: i.ip, disp: dispositivo(i.agente) })),
      ...(seg?.logins || []).filter(l => l.accion === 'login').map(l => ({ user_id: l.user_id, fecha: l.fecha, ip: l.ip, disp: '' })),
    ].sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
      .filter(i => { const k = `${i.user_id}|${i.ip}|${String(i.fecha).slice(0, 15)}`; if (vistos.has(k)) return false; vistos.add(k); return true; });
    // IP que esa persona nunca habia usado antes (para mirar con atencion)
    const ipsPrevias = new Map();
    for (const i of [...ingresos].reverse()) {
      const k = `${i.user_id}|${i.ip}`;
      i.nueva = !!i.ip && !ipsPrevias.has(k) && [...ipsPrevias.keys()].some(x => x.startsWith(`${i.user_id}|`));
      ipsPrevias.set(k, true);
    }

    cont.innerHTML = `
      <div class="cabecera"><h1>Usuarios</h1><button class="btn btn-primario" id="nuevo">+ Nuevo usuario</button></div>
      <p class="chico">Solo los usuarios <b>activos</b> pueden entrar y ver datos. Los <b>administradores</b> además manejan usuarios y ajustes.
        Al desactivar a alguien, se le cierran las sesiones en el acto.</p>
      <div class="tabla-cont"><table class="tabla">
        <thead><tr><th>Nombre</th><th>Email</th><th>Rol</th><th>Activo</th><th>Ve la actividad de</th><th>Seguridad</th><th></th></tr></thead>
        <tbody>${ms.map(m => {
          const yo = m.user_id === app.usuario.userId;
          const d = datos(m.user_id);
          const ses = d?.sesiones?.length || 0;
          return `<tr data-id="${m.user_id}">
            <td data-e="Nombre"><input data-campo="nombre" value="${esc(m.nombre)}" aria-label="Nombre"></td>
            <td data-e="Email">${esc(m.email)}${yo ? ' <small>(vos)</small>' : ''}</td>
            <td data-e="Rol"><select data-campo="rol" ${yo ? 'disabled' : ''} aria-label="Rol">
              <option value="vendedor" ${m.rol === 'vendedor' ? 'selected' : ''}>Vendedor</option>
              <option value="admin" ${m.rol === 'admin' ? 'selected' : ''}>Administrador</option></select></td>
            <td data-e="Activo"><label class="check"><input type="checkbox" data-campo="activo" ${m.activo ? 'checked' : ''} ${yo ? 'disabled' : ''}> Activo</label></td>
            <td data-e="Ve la actividad de"><div class="equipo-celda">
              ${(m.sigue || []).map(id => ms.find(x => x.user_id === id)).filter(x => x && x.activo).map(x => `<span class="pastilla">${esc(x.nombre || x.email)}</span>`).join('') || `<small>${m.rol === 'admin' ? 'Todos' : 'Nadie'}</small>`}
              <button class="btn btn-chico" data-equipo="${m.user_id}">Elegir</button></div></td>
            <td data-e="Seguridad">${!seg ? '<small>…</small>' : `
              <small>${ses} sesión${ses === 1 ? '' : 'es'} abierta${ses === 1 ? '' : 's'}${d?.ultimo_ingreso ? ` · entró ${esc(fmtFechaHora(d.ultimo_ingreso))}` : ''}</small>`}</td>
            <td><div class="acciones-fila">
              <button class="btn btn-chico" data-clave="${m.user_id}">${icono('clave')} Nueva contraseña</button>
              ${!yo && ses ? `<button class="btn btn-chico" data-cerrar="${m.user_id}">${icono('cerrar')} Cerrar sesiones</button>` : ''}
            </div></td>
          </tr>`;
        }).join('')}</tbody></table></div>
      <p class="chico"><b>Ve la actividad de:</b> en el menú <b>Equipo</b>, esa persona ve lo que tienen para hacer y los contactos que anotan las personas elegidas (pueden ser varias), y recibe un aviso cuando anotan uno. Un administrador sin nadie elegido ve a todos.</p>
      <p class="chico">¿Alguien se olvidó la contraseña? Tocá <b>Nueva contraseña</b> en su fila y pasásela.</p>

      <section class="tarjeta">
        <h2>Sesiones abiertas ahora</h2>
        ${errorSeg ? `<p class="error">${esc(errorSeg)}</p>` : ''}
        <p class="chico">Cada dispositivo donde alguien tiene el CRM abierto (o quedó conectado). Si hay uno que esa persona no reconoce,
          tocá <b>Cerrar sesiones</b> en su fila de arriba y cambiale la contraseña.</p>
        ${!seg ? '<p class="chico">Cargando…</p>' : sesiones.length ? `<div class="tabla-cont"><table class="tabla tabla-sesiones">
          <thead><tr><th>Usuario</th><th>Dispositivo</th><th>IP</th><th>Abierta desde</th><th>Última actividad</th></tr></thead>
          <tbody>${sesiones.map(x => `<tr>
            <td data-e="Usuario">${esc(nombreDe(x.user_id))}${x.id === seg.sesion_actual ? ' <span class="pastilla">Vos, acá</span>' : ''}</td>
            <td data-e="Dispositivo">${esc(dispositivo(x.user_agent))}</td>
            <td data-e="IP">${esc(x.ip || '?')}</td>
            <td data-e="Abierta desde">${esc(fmtFechaHora(x.created_at))}</td>
            <td data-e="Última actividad">${esc(fmtFechaHora(x.refreshed_at || x.updated_at || x.created_at))}</td>
          </tr>`).join('')}</tbody></table></div>` : '<p class="chico">No hay sesiones abiertas.</p>'}
      </section>

      <section class="tarjeta">
        <div class="tarjeta-cabecera"><h2>Ingresos recientes</h2><button class="btn btn-chico" id="refrescar">Actualizar</button></div>
        <p class="chico">Quién entró al CRM, cuándo y desde dónde. <b>IP nueva</b> marca una conexión desde un lugar que esa persona no había usado antes:
          si no la reconocen, tocá <b>Cerrar sesiones</b> en su fila y cambiale la contraseña.</p>
        ${!seg ? '<p class="chico">Cargando…</p>' : ingresos.length ? `<div class="tabla-cont"><table class="tabla tabla-ingresos">
          <thead><tr><th>Fecha</th><th>Usuario</th><th>Dispositivo</th><th>IP</th></tr></thead>
          <tbody>${ingresos.slice(0, 150).map(i => `<tr>
            <td data-e="Fecha">${esc(fmtFechaHora(i.fecha))}</td>
            <td data-e="Usuario">${esc(nombreDe(i.user_id))}</td>
            <td data-e="Dispositivo">${esc(i.disp || '—')}</td>
            <td data-e="IP">${esc(i.ip || '?')}${i.nueva ? ' <span class="etiqueta etiqueta-rojo">IP nueva</span>' : ''}</td>
          </tr>`).join('')}</tbody></table></div>` : '<p class="chico">Todavía no hay ingresos registrados.</p>'}
      </section>`;

    cont.querySelector('#nuevo').onclick = nuevo;
    cont.querySelector('#refrescar').onclick = cargarSeguridad;
    for (const b of cont.querySelectorAll('[data-clave]')) b.onclick = () => nuevaClave(b.dataset.clave);
    for (const b of cont.querySelectorAll('[data-equipo]')) b.onclick = () => elegirEquipo(b.dataset.equipo, ms);
    for (const b of cont.querySelectorAll('[data-cerrar]')) {
      b.onclick = async () => {
        if (!(await confirmar(`¿Cerrar todas las sesiones de ${nombreDe(b.dataset.cerrar)}? Va a tener que volver a entrar con su contraseña.`, 'Cerrar sesiones'))) return;
        try {
          const n = await app.motor.cerrarSesiones(b.dataset.cerrar);
          aviso(`Listo: se cerraron ${n} sesión${n === 1 ? '' : 'es'}`);
          cargarSeguridad();
        } catch (e) { aviso(explicarError(e), 'error', 8000); }
      };
    }
    for (const el of cont.querySelectorAll('[data-campo]')) {
      const evento = el.tagName === 'INPUT' && el.type !== 'checkbox' ? 'blur' : 'change';
      el.addEventListener(evento, () => {
        const id = el.closest('tr').dataset.id;
        const valor = el.type === 'checkbox' ? el.checked : el.value.trim();
        if (el.dataset.campo === 'activo' && valor) { activar(el, id); return; }
        guardar('miembros', { user_id: id, [el.dataset.campo]: valor });
        if (el.dataset.campo !== 'nombre') setTimeout(cargarSeguridad, 1500);
      });
    }
  };

  // Varias personas a la vez: una casilla por usuario activo
  const elegirEquipo = async (id, ms) => {
    const m = ms.find(x => x.user_id === id);
    const otros = ms.filter(x => x.activo && x.user_id !== id);
    if (!otros.length) { aviso('Todavía no hay otros usuarios activos', 'info'); return; }
    const r = await dialogo({
      titulo: `¿De quiénes ve la actividad ${m.nombre || m.email}?`,
      aceptar: 'Guardar',
      html: '<p class="chico">Marcá una o varias personas. Las va a ver en el menú Equipo.</p>',
      campos: otros.map(x => ({ nombre: `u-${x.user_id}`, etiqueta: x.nombre || x.email, tipo: 'checkbox', valor: (m.sigue || []).includes(x.user_id) })),
    });
    if (!r) return;
    const sigue = otros.filter(x => r[`u-${x.user_id}`]).map(x => x.user_id);
    guardar('miembros', { user_id: id, sigue });
    aviso(sigue.length ? `Ve la actividad de ${sigue.length} persona${sigue.length > 1 ? 's' : ''}` : 'No ve la actividad de nadie');
  };

  const campoClave = { nombre: 'clave', etiqueta: 'Contraseña (mínimo 10 caracteres)', tipo: 'text', requerido: true, autocomplete: 'new-password',
    ayuda: 'Te propusimos una al azar, bien segura. Podés cambiarla.' };
  const claveCorta = c => (c.length >= 10 ? '' : 'La contraseña tiene que tener al menos 10 caracteres.');

  // Una cuenta sin activar puede tener una contraseña que no puso el equipo: al activarla se le pone una nueva
  async function activar(casilla, userId) {
    const m = filas('miembros').find(x => x.user_id === userId);
    const r = await dialogo({
      titulo: `Activar a ${m?.nombre || m?.email || 'esta persona'}`,
      aceptar: 'Activar',
      html: `<p class="chico">Va a poder entrar con <b>${esc(m?.email || 'su email')}</b> y esta contraseña nueva (la que tenía antes deja de funcionar). Pasásela en persona o por un mensaje que después borres.</p>`,
      campos: [{ ...campoClave, valor: claveAlAzar() }],
      validar: x => claveCorta(x.clave),
    });
    if (!r) { casilla.checked = false; return; }
    try {
      await app.motor.adminCambiarClave(userId, r.clave);
      guardar('miembros', { user_id: userId, activo: true });
      aviso(`${m?.nombre || m?.email || 'El usuario'} ya puede entrar`);
    } catch (e) {
      casilla.checked = false;
      aviso(explicarError(e), 'error', 8000);
    }
    setTimeout(cargarSeguridad, 1500);
  }

  async function nuevaClave(userId) {
    const m = filas('miembros').find(x => x.user_id === userId);
    const r = await dialogo({
      titulo: `Nueva contraseña para ${m?.nombre || m?.email || 'el usuario'}`,
      aceptar: 'Guardar contraseña',
      html: '<p class="chico">La contraseña anterior deja de funcionar y se cierran sus sesiones abiertas. Pasale la nueva a la persona en persona o por un mensaje que después borres.</p>',
      campos: [{ ...campoClave, valor: claveAlAzar() }],
      validar: x => claveCorta(x.clave),
    });
    if (!r) return;
    try {
      await app.motor.adminCambiarClave(userId, r.clave);
      aviso('Contraseña cambiada');
      cargarSeguridad();
    } catch (e) {
      aviso(explicarError(e), 'error', 8000);
    }
  }

  async function nuevo() {
    const r = await dialogo({
      titulo: 'Nuevo usuario',
      aceptar: 'Crear usuario',
      html: '<p class="chico">Usá su email real: así puede recuperar la contraseña por mail si se la olvida. Pasale el email y la contraseña a la persona.</p>',
      campos: [
        { nombre: 'nombre', etiqueta: 'Nombre', requerido: true },
        { nombre: 'email', etiqueta: 'Email (para entrar)', tipo: 'email', requerido: true },
        { ...campoClave, valor: claveAlAzar() },
        { nombre: 'rol', etiqueta: 'Rol', tipo: 'select', opciones: { vendedor: 'Vendedor', admin: 'Administrador' }, valor: 'vendedor' },
      ],
      validar: x => claveCorta(x.clave),
    });
    if (!r) return;
    try {
      const id = await app.motor.crearUsuario(r.email.toLowerCase(), r.clave);
      await recargar('miembros', true);
      guardar('miembros', { user_id: id, nombre: r.nombre, rol: r.rol, activo: true });
      aviso(`Usuario ${r.email} creado y activado`);
      setTimeout(cargarSeguridad, 1500);
    } catch (e) {
      aviso(explicarError(e), 'error', 8000);
    }
  }

  dibujar();
  cargarSeguridad();
  return {
    actualizar() {
      const activo = document.activeElement;
      if (activo && cont.contains(activo) && activo.tagName === 'INPUT') return;
      dibujar();
    },
  };
}
