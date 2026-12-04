// Motor de datos real: Supabase. La biblioteca esta COPIADA en el sitio (web/vendor):
// no se baja codigo de otros servidores, asi nadie de afuera puede cambiarla.
import { createClient } from '../vendor/supabase-2.58.0.js';

const TIPO_POR_EXTENSION = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', gif: 'image/gif' };

function errorDe(error, status) {
  const msg = error?.message || String(error || 'Error');
  const e = new Error(msg);
  e.codigo = error?.code || '';
  e.status = status ?? error?.status;
  e.red = /fetch|network|load failed|conexi|timeout|ERR_/i.test(msg) && !e.codigo;
  e.sesion = e.status === 401 || /JWT|token|No suitable key|wrong key type/i.test(msg);
  return e;
}

export function crearMotor({ url, anonKey }) {
  // La sesion se guarda con el id del proyecto: si se cambia de proyecto,
  // no se mezcla con sesiones viejas (leccion aprendida en la v1).
  const ref = new URL(url).hostname.split('.')[0];
  // ¿Se entro desde el link del mail de "olvide mi contraseña"? (se mira antes de que Supabase limpie la direccion)
  const recuperando = /type=recovery/.test(location.hash + location.search);
  const opciones = { auth: { storageKey: `engel-crm-${ref}`, persistSession: true, autoRefreshToken: true } };
  const sb = createClient(url, anonKey, opciones);

  async function q(prom) {
    let r;
    try { r = await prom; } catch (e) { throw errorDe(e); }
    if (r.error) throw errorDe(r.error, r.status);
    return r.data;
  }

  return {
    modo: 'supabase',
    recuperando,

    async sesion() {
      const { data, error } = await sb.auth.getSession();
      if (error || !data.session) {
        if (error) await sb.auth.signOut({ scope: 'local' }).catch(() => {});
        return null;
      }
      const u = await sb.auth.getUser();
      if (u.error) {
        const e = errorDe(u.error, u.error.status);
        if (e.red) throw e;
        await sb.auth.signOut({ scope: 'local' }).catch(() => {});
        return null;
      }
      return { userId: u.data.user.id, email: u.data.user.email };
    },
    async entrar(email, clave) {
      const d = await q(sb.auth.signInWithPassword({ email, password: clave }));
      return { userId: d.user.id, email: d.user.email };
    },
    // Manda el mail con el link para elegir una contraseña nueva
    async pedirRecuperacion(email) {
      await q(sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
    },
    // Un administrador le pone una contraseña nueva a otro usuario
    async adminCambiarClave(userId, clave) {
      await q(sb.rpc('admin_cambiar_clave', { p_usuario: userId, p_clave: clave }));
    },
    async salir() { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); },
    // Cierra la sesion en TODOS los otros dispositivos (esta sigue abierta)
    async salirDeLosDemas() { await q(sb.auth.signOut({ scope: 'others' })); },

    // ---- Verificacion en dos pasos (codigo de una app del celular) ----
    // listo: ya puede ver datos; falta: 'codigo' (tiene que poner el codigo) o 'alta' (todavia no la activo)
    async estadoMFA() {
      const nivel = await q(sb.auth.mfa.getAuthenticatorAssuranceLevel());
      const f = await q(sb.auth.mfa.listFactors());
      const activos = (f.totp || []).filter(x => x.status === 'verified');
      if (nivel.currentLevel === 'aal2') return { listo: true, activa: true, factorId: activos[0]?.id };
      if (activos.length) return { listo: false, falta: 'codigo', factorId: activos[0].id };
      return { listo: false, falta: 'alta' };
    },
    async altaMFA() {
      // Si quedo un alta a medias (se cerro la pantalla sin poner el codigo), se borra y se empieza de nuevo
      const f = await q(sb.auth.mfa.listFactors());
      for (const x of (f.all || []).filter(x => x.status !== 'verified')) await q(sb.auth.mfa.unenroll({ factorId: x.id }));
      const d = await q(sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'Engel CRM', friendlyName: `Celular ${new Date().toISOString().slice(0, 16)}` }));
      return { factorId: d.id, qr: d.totp.qr_code, secreto: d.totp.secret };
    },
    async verificarMFA(factorId, codigo) {
      await q(sb.auth.mfa.challengeAndVerify({ factorId, code: String(codigo).replace(/\D/g, '') }));
    },
    async registrarIngreso() { await q(sb.rpc('registrar_ingreso')); },
    async seguridad() { return q(sb.rpc('seguridad')); },
    async cerrarSesiones(userId) { return q(sb.rpc('cerrar_sesiones', { p_usuario: userId })); },
    async quitarMFA(userId) { await q(sb.rpc('admin_quitar_2fa', { p_usuario: userId })); },
    async cambiarClave(clave) { await q(sb.auth.updateUser({ password: clave })); },
    // Crea un usuario sin cerrar la sesion del administrador
    async crearUsuario(email, clave) {
      const tmp = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'engel-tmp' } });
      const d = await q(tmp.auth.signUp({ email, password: clave }));
      if (!d.user) throw new Error('Supabase no creo el usuario');
      if (d.user.identities && d.user.identities.length === 0) throw new Error('Ya existe un usuario con ese email');
      return d.user.id;
    },

    async listar(tabla, { orden, desc = false, limite } = {}) {
      const tam = 1000;
      let todas = [];
      for (let desde = 0; ; desde += tam) {
        let consulta = sb.from(tabla).select('*');
        if (orden) consulta = consulta.order(orden, { ascending: !desc });
        const hasta = limite ? Math.min(limite, desde + tam) - 1 : desde + tam - 1;
        const filas = await q(consulta.range(desde, hasta));
        todas = todas.concat(filas);
        if (filas.length < tam || (limite && todas.length >= limite)) break;
      }
      return todas;
    },
    async guardar(tabla, fila, claves, crear) {
      if (crear) {
        await q(sb.from(tabla).upsert(fila, { onConflict: claves.join(','), ignoreDuplicates: false }));
      } else {
        const filtro = Object.fromEntries(claves.map(c => [c, fila[c]]));
        const cambios = Object.fromEntries(Object.entries(fila).filter(([c]) => !claves.includes(c)));
        await q(sb.from(tabla).update(cambios).match(filtro));
      }
    },
    async borrar(tabla, filtro) {
      await q(sb.from(tabla).delete().match(filtro));
    },
    async rpc(nombre, args = {}) { return q(sb.rpc(nombre, args)); },

    async subir(bucket, path, file) {
      const tipo = file.type || TIPO_POR_EXTENSION[(String(file.name || path).match(/\.(\w+)$/) || [])[1]?.toLowerCase()] || 'application/octet-stream';
      await q(sb.storage.from(bucket).upload(path, file, { contentType: tipo, upsert: false }));
    },
    async urlArchivo(bucket, path, descarga) {
      const d = await q(sb.storage.from(bucket).createSignedUrl(path, 600, descarga ? { download: descarga } : undefined));
      return d.signedUrl;
    },
    urlPublica(bucket, path) { return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl; },
    async bajarArchivo(bucket, path) { return q(sb.storage.from(bucket).download(path)); },
    async borrarArchivos(bucket, paths) { if (paths.length) await q(sb.storage.from(bucket).remove(paths)); },

    escuchar(alCambio) {
      const canal = sb.channel('cambios')
        .on('postgres_changes', { event: '*', schema: 'public' }, p => alCambio(p.table))
        .subscribe();
      return () => sb.removeChannel(canal);
    },
  };
}
