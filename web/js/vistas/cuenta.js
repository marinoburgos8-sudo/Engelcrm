import { esc, aviso } from '../util.js';
import { app } from '../estado-app.js';
import { explicarError } from '../db.js';
import { hayPendientes } from '../datos.js';

export default function cuenta(cont) {
  const m = app.miembro;
  cont.innerHTML = `
    <h1>Mi cuenta</h1>
    <section class="tarjeta">
      <p><b>${esc(m?.nombre || '')}</b><br>${esc(app.usuario.email)}<br>
      <small>${m?.rol === 'admin' ? 'Administrador' : 'Vendedor'}</small></p>
    </section>
    ${app.motor.modo === 'supabase' ? `<section class="tarjeta"><h2>Cambiar contraseña</h2>
      <form id="form-clave" class="pila">
        <div class="campo"><label for="c1">Contraseña nueva</label><input id="c1" type="password" autocomplete="new-password" minlength="6" required></div>
        <div class="campo"><label for="c2">Repetila</label><input id="c2" type="password" autocomplete="new-password" minlength="6" required></div>
        <button class="btn btn-primario">Cambiar</button>
      </form></section>` : ''}
    <section class="tarjeta"><button class="btn" id="salir">Cerrar sesión</button></section>`;
  cont.querySelector('#form-clave')?.addEventListener('submit', async e => {
    e.preventDefault();
    const c1 = cont.querySelector('#c1').value;
    if (c1 !== cont.querySelector('#c2').value) { aviso('Las contraseñas no coinciden', 'error'); return; }
    try {
      await app.motor.cambiarClave(c1);
      aviso('Contraseña cambiada');
      e.target.reset();
    } catch (ex) { aviso(explicarError(ex), 'error'); }
  });
  cont.querySelector('#salir').onclick = async () => {
    if (hayPendientes() && !confirm('Hay cambios que todavía no se guardaron. Si salís ahora se pueden perder. ¿Salir igual?')) return;
    await app.motor.salir();
    location.hash = '';
    location.reload();
  };
  return { actualizar() {} };
}
