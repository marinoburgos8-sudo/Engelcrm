import { filas, guardar, recargar } from '../datos.js';
import { icono } from '../iconos.js';
import { esc, dialogo, aviso } from '../util.js';
import { app } from '../estado-app.js';
import { explicarError } from '../db.js';

export default function usuarios(cont) {
  const dibujar = () => {
    const ms = [...filas('miembros')].sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre));
    cont.innerHTML = `
      <div class="cabecera"><h1>Usuarios</h1><button class="btn btn-primario" id="nuevo">+ Nuevo usuario</button></div>
      <p class="chico">Solo los usuarios <b>activos</b> pueden entrar y ver datos. Los <b>administradores</b> además manejan usuarios y ajustes.</p>
      <div class="tabla-cont"><table class="tabla">
        <thead><tr><th>Nombre</th><th>Email</th><th>Rol</th><th>Activo</th><th></th></tr></thead>
        <tbody>${ms.map(m => {
          const yo = m.user_id === app.usuario.userId;
          return `<tr data-id="${m.user_id}">
            <td data-e="Nombre"><input data-campo="nombre" value="${esc(m.nombre)}" aria-label="Nombre"></td>
            <td data-e="Email">${esc(m.email)}${yo ? ' <small>(vos)</small>' : ''}</td>
            <td data-e="Rol"><select data-campo="rol" ${yo ? 'disabled' : ''} aria-label="Rol">
              <option value="vendedor" ${m.rol === 'vendedor' ? 'selected' : ''}>Vendedor</option>
              <option value="admin" ${m.rol === 'admin' ? 'selected' : ''}>Administrador</option></select></td>
            <td data-e="Activo"><label class="check"><input type="checkbox" data-campo="activo" ${m.activo ? 'checked' : ''} ${yo ? 'disabled' : ''}> Activo</label></td>
            <td><button class="btn btn-chico" data-clave="${m.user_id}">${icono('clave')} Nueva contraseña</button></td>
          </tr>`;
        }).join('')}</tbody></table></div>
      <p class="chico">¿Alguien se olvidó la contraseña? Tocá <b>Nueva contraseña</b> en su fila, inventale una y pasásela. Después la puede cambiar en <b>Mi cuenta</b>.</p>`;
    cont.querySelector('#nuevo').onclick = nuevo;
    for (const b of cont.querySelectorAll('[data-clave]')) b.onclick = () => nuevaClave(b.dataset.clave);
    for (const el of cont.querySelectorAll('[data-campo]')) {
      const evento = el.tagName === 'INPUT' && el.type !== 'checkbox' ? 'blur' : 'change';
      el.addEventListener(evento, () => {
        const id = el.closest('tr').dataset.id;
        const valor = el.type === 'checkbox' ? el.checked : el.value.trim();
        guardar('miembros', { user_id: id, [el.dataset.campo]: valor });
      });
    }
  };

  async function nuevaClave(userId) {
    const m = filas('miembros').find(x => x.user_id === userId);
    const r = await dialogo({
      titulo: `Nueva contraseña para ${m?.nombre || m?.email || 'el usuario'}`,
      aceptar: 'Guardar contraseña',
      html: '<p class="chico">La contraseña anterior deja de funcionar. Pasale la nueva a la persona.</p>',
      campos: [{ nombre: 'clave', etiqueta: 'Contraseña nueva (mínimo 6 caracteres)', tipo: 'text', requerido: true, autocomplete: 'new-password' }],
    });
    if (!r) return;
    try {
      await app.motor.adminCambiarClave(userId, r.clave);
      aviso('Contraseña cambiada');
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
        { nombre: 'clave', etiqueta: 'Contraseña (mínimo 6 caracteres)', tipo: 'text', requerido: true, autocomplete: 'new-password' },
        { nombre: 'rol', etiqueta: 'Rol', tipo: 'select', opciones: { vendedor: 'Vendedor', admin: 'Administrador' }, valor: 'vendedor' },
      ],
    });
    if (!r) return;
    try {
      const id = await app.motor.crearUsuario(r.email.toLowerCase(), r.clave);
      await recargar('miembros', true);
      guardar('miembros', { user_id: id, nombre: r.nombre, rol: r.rol, activo: true });
      aviso(`Usuario ${r.email} creado y activado`);
    } catch (e) {
      aviso(explicarError(e), 'error', 8000);
    }
  }

  dibujar();
  return {
    actualizar() {
      const activo = document.activeElement;
      if (activo && cont.contains(activo) && activo.tagName === 'INPUT') return;
      dibujar();
    },
  };
}
