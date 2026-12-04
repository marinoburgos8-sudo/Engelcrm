import { filas, guardar, recargar, config } from '../datos.js';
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
    const sin2fa = ms.filter(m => m.activo && seg && !datos(m.user_id)?.tiene_2fa);
    const exigir = config('exigir_2fa') === 'si';
    // Ingresos: los que anota el CRM (con dispositivo) y los que guarda Supabase (incluye los anteriores)
    const vistos = new Set();
    const ingresos = [
      ...(seg?.ingresos || []).map(i => ({ user_id: i.user_id, fecha: i.fecha, ip: i.ip, disp: dispositivo(i.agente), con_2fa: i.con_2fa })),
      ...(seg?.logins || []).filter(l => l.accion === 'login').map(l => ({ user_id: l.user_id, fecha: l.fecha, ip: l.ip, disp: '', con_2fa: null })),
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
        <thead><tr><th>Nombre</th><th>Email</th><th>Rol</th><th>Activo</th><th>Seguridad</th><th></th></tr></thead>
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
            <td data-e="Seguridad">${!seg ? '<small>…</small>' : `
              <span class="etiqueta ${d?.tiene_2fa ? 'etiqueta-verde' : 'etiqueta-naranja'}">${d?.tiene_2fa ? 'Con código' : 'Sin código'}</span>
              <small class="linea-abajo">${ses} sesión${ses === 1 ? '' : 'es'} abierta${ses === 1 ? '' : 's'}${d?.ultimo_ingreso ? ` · entró ${esc(fmtFechaHora(d.ultimo_ingreso))}` : ''}</small>`}</td>
            <td><div class="acciones-fila">
              <button class="btn btn-chico" data-clave="${m.user_id}">${icono('clave')} Nueva contraseña</button>
              ${!yo && ses ? `<button class="btn btn-chico" data-cerrar="${m.user_id}">${icono('cerrar')} Cerrar sesiones</button>` : ''}
              ${!yo && d?.tiene_2fa ? `<button class="btn btn-chico" data-reiniciar="${m.user_id}">Reiniciar código</button>` : ''}
            </div></td>
          </tr>`;
        }).join('')}</tbody></table></div>
      <p class="chico">¿Alguien se olvidó la contraseña? Tocá <b>Nueva contraseña</b> en su fila y pasásela. ¿Cambió o perdió el celular? Tocá <b>Reiniciar código</b>: la próxima vez que entre lo vuelve a activar.</p>

      <section class="tarjeta">
        <h2>Verificación en dos pasos</h2>
        ${errorSeg ? `<p class="error">${esc(errorSeg)}</p>` : ''}
        <p class="chico">Además de la contraseña, cada persona entra con un código de su celular (app Google Authenticator).
          Quien ya la activó no puede entrar solo con la contraseña. Cada uno la activa la primera vez que entra.</p>
        ${seg ? (sin2fa.length
          ? `<p class="nota">Todavía no la activaron: <b>${sin2fa.map(m => esc(m.nombre || m.email)).join(', ')}</b>. La activan la próxima vez que entren.</p>`
          : '<p class="nota bueno">Todos los usuarios activos ya la tienen activada.</p>') : ''}
        <label class="check"><input type="checkbox" id="exigir" ${exigir ? 'checked' : ''}>
          <span><b>Exigirla a todos</b>: quien no la activó no ve ningún dato, ni siquiera con la contraseña correcta. Recomendado.</span></label>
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
            <td data-e="Dispositivo">${esc(i.disp || '—')}${i.con_2fa ? ' <small>· con código</small>' : ''}</td>
            <td data-e="IP">${esc(i.ip || '?')}${i.nueva ? ' <span class="etiqueta etiqueta-rojo">IP nueva</span>' : ''}</td>
          </tr>`).join('')}</tbody></table></div>` : '<p class="chico">Todavía no hay ingresos registrados.</p>'}
      </section>`;

    cont.querySelector('#nuevo').onclick = nuevo;
    cont.querySelector('#refrescar').onclick = cargarSeguridad;
    cont.querySelector('#exigir').onchange = async e => {
      if (e.target.checked && sin2fa.length && !(await confirmar(`${sin2fa.map(m => m.nombre || m.email).join(', ')} todavía no la activ${sin2fa.length === 1 ? 'ó' : 'aron'}: hasta que entren y la activen no van a ver datos. ¿Exigirla igual?`, 'Exigir'))) {
        e.target.checked = false;
        return;
      }
      guardar('config', { clave: 'exigir_2fa', valor: e.target.checked ? 'si' : 'no' });
      aviso(e.target.checked ? 'Listo: la verificación en dos pasos es obligatoria para todos' : 'La verificación ya no es obligatoria para quien no la activó');
    };
    for (const b of cont.querySelectorAll('[data-clave]')) b.onclick = () => nuevaClave(b.dataset.clave);
    for (const b of cont.querySelectorAll('[data-cerrar]')) {
      b.onclick = async () => {
        if (!(await confirmar(`¿Cerrar todas las sesiones de ${nombreDe(b.dataset.cerrar)}? Va a tener que volver a entrar con contraseña y código.`, 'Cerrar sesiones'))) return;
        try {
          const n = await app.motor.cerrarSesiones(b.dataset.cerrar);
          aviso(`Listo: se cerraron ${n} sesión${n === 1 ? '' : 'es'}`);
          cargarSeguridad();
        } catch (e) { aviso(explicarError(e), 'error', 8000); }
      };
    }
    for (const b of cont.querySelectorAll('[data-reiniciar]')) {
      b.onclick = async () => {
        if (!(await confirmar(`¿Reiniciar el código de ${nombreDe(b.dataset.reiniciar)}? Se le cierran las sesiones y la próxima vez que entre escanea un código QR nuevo con su celular.`, 'Reiniciar'))) return;
        try {
          await app.motor.quitarMFA(b.dataset.reiniciar);
          aviso('Listo: va a activar el código de nuevo al entrar');
          cargarSeguridad();
        } catch (e) { aviso(explicarError(e), 'error', 8000); }
      };
    }
    for (const el of cont.querySelectorAll('[data-campo]')) {
      const evento = el.tagName === 'INPUT' && el.type !== 'checkbox' ? 'blur' : 'change';
      el.addEventListener(evento, () => {
        const id = el.closest('tr').dataset.id;
        const valor = el.type === 'checkbox' ? el.checked : el.value.trim();
        guardar('miembros', { user_id: id, [el.dataset.campo]: valor });
        if (el.dataset.campo !== 'nombre') setTimeout(cargarSeguridad, 1500);
      });
    }
  };

  const campoClave = { nombre: 'clave', etiqueta: 'Contraseña (mínimo 10 caracteres)', tipo: 'text', requerido: true, autocomplete: 'new-password',
    ayuda: 'Te propusimos una al azar, bien segura. Podés cambiarla.' };
  const claveValida = c => {
    if (c.length >= 10) return true;
    aviso('La contraseña tiene que tener al menos 10 caracteres', 'error', 6000);
    return false;
  };

  async function nuevaClave(userId) {
    const m = filas('miembros').find(x => x.user_id === userId);
    const r = await dialogo({
      titulo: `Nueva contraseña para ${m?.nombre || m?.email || 'el usuario'}`,
      aceptar: 'Guardar contraseña',
      html: '<p class="chico">La contraseña anterior deja de funcionar y se cierran sus sesiones abiertas. Pasale la nueva a la persona en persona o por un mensaje que después borres.</p>',
      campos: [{ ...campoClave, valor: claveAlAzar() }],
    });
    if (!r || !claveValida(r.clave)) return;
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
      html: '<p class="chico">Usá su email real: así puede recuperar la contraseña por mail si se la olvida. Pasale el email y la contraseña a la persona. La primera vez que entre va a activar el código de su celular.</p>',
      campos: [
        { nombre: 'nombre', etiqueta: 'Nombre', requerido: true },
        { nombre: 'email', etiqueta: 'Email (para entrar)', tipo: 'email', requerido: true },
        { ...campoClave, valor: claveAlAzar() },
        { nombre: 'rol', etiqueta: 'Rol', tipo: 'select', opciones: { vendedor: 'Vendedor', admin: 'Administrador' }, valor: 'vendedor' },
      ],
    });
    if (!r || !claveValida(r.clave)) return;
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
