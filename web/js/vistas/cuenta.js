import { esc, aviso, fmtFechaHora, dispositivo, confirmar } from '../util.js';
import { app } from '../estado-app.js';
import { explicarError } from '../db.js';
import { hayPendientes } from '../datos.js';
import { icono } from '../iconos.js';

export default function cuenta(cont) {
  const m = app.miembro;
  cont.innerHTML = `
    <h1>Mi cuenta</h1>
    <section class="tarjeta">
      <p><b>${esc(m?.nombre || '')}</b><br>${esc(app.usuario.email)}<br>
      <small>${m?.rol === 'admin' ? 'Administrador' : 'Vendedor'}</small></p>
    </section>
    <section class="tarjeta" id="seguridad">
      <h2>Seguridad</h2>
      <p class="chico">Cargando…</p>
    </section>
    ${app.motor.modo === 'supabase' ? `<section class="tarjeta"><h2>Cambiar contraseña</h2>
      <p class="chico">Usá una contraseña de al menos 10 caracteres que no uses en ningún otro lado (ni en el mail, ni en Instagram, ni en el banco).
        Al cambiarla se cierra tu sesión en los demás dispositivos.</p>
      <form id="form-clave" class="pila">
        <div class="campo"><label for="c1">Contraseña nueva</label><input id="c1" type="password" autocomplete="new-password" minlength="10" required></div>
        <div class="campo"><label for="c2">Repetila</label><input id="c2" type="password" autocomplete="new-password" minlength="10" required></div>
        <button class="btn btn-primario">Cambiar</button>
      </form></section>` : ''}
    <section class="tarjeta"><button class="btn" id="salir">Cerrar sesión</button></section>`;

  const seg = cont.querySelector('#seguridad');
  const dibujarSeguridad = async () => {
    let d;
    try { d = await app.motor.seguridad(); } catch (e) {
      seg.innerHTML = `<h2>Seguridad</h2><p class="error">${esc(explicarError(e))}</p>`;
      return;
    }
    const yo = d.usuarios.find(u => u.user_id === app.usuario.userId) || { sesiones: [] };
    const otras = yo.sesiones.filter(x => x.id !== d.sesion_actual);
    const ingresos = d.ingresos.filter(i => i.user_id === app.usuario.userId).slice(0, 10);
    seg.innerHTML = `
      <h2>Seguridad</h2>
      <p class="estado-2fa ${yo.tiene_2fa ? 'ok' : 'falta'}">${icono(yo.tiene_2fa ? 'ok' : 'alerta')}
        <span>${yo.tiene_2fa ? '<b>Verificación en dos pasos activada.</b> Para entrar hace falta tu contraseña y el código de tu celular.'
          : '<b>Verificación en dos pasos sin activar.</b> Se activa la próxima vez que entres.'}</span></p>
      <h3>Dónde está abierta tu sesión</h3>
      <ul class="lista-sesiones">${yo.sesiones.map(x => `<li>
          <span><b>${esc(dispositivo(x.user_agent))}</b>${x.id === d.sesion_actual ? ' <span class="pastilla">Este dispositivo</span>' : ''}</span>
          <small>IP ${esc(x.ip || '?')} · desde ${esc(fmtFechaHora(x.created_at))} · última actividad ${esc(fmtFechaHora(x.refreshed_at || x.updated_at || x.created_at))}</small>
        </li>`).join('') || '<li class="chico">Sin datos.</li>'}</ul>
      ${otras.length ? `<button class="btn" id="cerrar-otras">${icono('cerrar')} Cerrar sesión en los otros ${otras.length} dispositivo${otras.length === 1 ? '' : 's'}</button>
        <p class="chico">Si ves un dispositivo que no reconocés, cerrá las sesiones, cambiá la contraseña y avisale a un administrador.</p>` : ''}
      ${ingresos.length ? `<h3>Tus últimos ingresos</h3>
        <ul class="lista-sesiones">${ingresos.map(i => `<li><b>${esc(fmtFechaHora(i.fecha))}</b>
          <small>${esc(dispositivo(i.agente))} · IP ${esc(i.ip || '?')}${i.con_2fa ? ' · con código' : ''}</small></li>`).join('')}</ul>` : ''}`;
    seg.querySelector('#cerrar-otras')?.addEventListener('click', async () => {
      if (!(await confirmar(`¿Cerrar tu sesión en los otros ${otras.length} dispositivo${otras.length === 1 ? '' : 's'}? Vas a seguir conectado en este.`, 'Cerrar sesiones'))) return;
      try {
        await app.motor.salirDeLosDemas();
        aviso('Listo: tu sesión quedó abierta solo en este dispositivo');
        dibujarSeguridad();
      } catch (e) { aviso(explicarError(e), 'error', 8000); }
    });
  };
  dibujarSeguridad();

  cont.querySelector('#form-clave')?.addEventListener('submit', async e => {
    e.preventDefault();
    const c1 = cont.querySelector('#c1').value;
    if (c1 !== cont.querySelector('#c2').value) { aviso('Las contraseñas no coinciden', 'error'); return; }
    try {
      await app.motor.cambiarClave(c1);
      await app.motor.salirDeLosDemas().catch(() => {});
      aviso('Contraseña cambiada. Se cerró tu sesión en los demás dispositivos.');
      e.target.reset();
      dibujarSeguridad();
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
