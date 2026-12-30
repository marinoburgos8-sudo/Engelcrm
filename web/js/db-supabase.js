// Motor de datos real: Supabase. La biblioteca esta COPIADA en el sitio (web/vendor):
// no se baja codigo de otros servidores, asi nadie de afuera puede cambiarla.
import { createClient } from '../vendor/supabase-2.58.0.js';

const TIPO_POR_EXTENSION = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', gif: 'image/gif' };

// Fallas que se arreglan solas (la base o la red no responden un momento): el cambio queda en la cola y se reintenta
const PASAJEROS = [0, 408, 425, 429, 502, 503, 504, 520, 521, 522, 523, 524];
const CODIGOS_PASAJEROS = /^(PGRST00[0-3]|08|53|57P0|40001|40P01)/;

function errorDe(error, status) {
  const msg = error?.message || String(error || 'Error');
  const e = new Error(msg);
  e.codigo = error?.code || '';
  e.status = status ?? error?.status;
  e.red = PASAJEROS.includes(e.status) || CODIGOS_PASAJEROS.test(e.codigo)
    || (e.status === undefined && /fetch|network|load failed|conexi|time(d )?out|abort|ERR_/i.test(msg));
  e.sesion = !e.red && (e.status === 401 || /\bjwt\b|refresh token|session missing|No suitable key|wrong key type/i.test(msg));
  e.servidor = !e.red && e.status >= 500;
  return e;
}
// La base no encontro la fila: la borro otra persona, o ya no hay permiso para verla
const sinFilas = () => Object.assign(new Error('Ese registro ya no existe'), { codigo: '', sinFilas: true });

// Un pedido que queda colgado (celular con poca señal) se corta a los 45 segundos y se reintenta.
// Subir o bajar archivos puede tardar mas: no tiene limite.
const pedir = (dir, op = {}) => fetch(dir, op.signal || !AbortSignal.timeout || /\/storage\/v1\/object/.test(String(dir?.url || dir))
  ? op : { ...op, signal: AbortSignal.timeout(45000) });

export function crearMotor({ url, anonKey }) {
  // La sesion se guarda con el id del proyecto: si se cambia de proyecto,
  // no se mezcla con sesiones viejas (leccion aprendida en la v1).
  const ref = new URL(url).hostname.split('.')[0];
  // ¿Se entro desde el link del mail de "olvide mi contraseña"? (se mira antes de que Supabase limpie la direccion)
  const recuperando = /type=recovery/.test(location.hash + location.search);
  const claveSesion = `engel-crm-${ref}`;
  const sb = createClient(url, anonKey, { auth: { storageKey: claveSesion, persistSession: true, autoRefreshToken: true }, global: { fetch: pedir } });

  async function q(prom) {
    let r;
    try { r = await prom; } catch (e) { throw errorDe(e); }
    if (r.error) throw errorDe(r.error, r.status);
    return r.data;
  }

  return {
    modo: 'supabase',
    recuperando,

    // La sesion abierta en este navegador, o null. Si Supabase no responde da error: no se cierra la sesion por un corte
    async sesion() {
      const { data, error } = await sb.auth.getSession();
      if (!error && !data.session) return null;
      const u = error ? { error } : await sb.auth.getUser();
      if (!u.error) return { userId: u.data.user.id, email: u.data.user.email };
      const e = errorDe(u.error);
      if (e.red || e.servidor) throw e;
      await this.salir();
      return null;
    },
    // Avisa el usuario de la sesion cada vez que cambia (null: se cerro, aunque haya sido en otra pestaña)
    alCambiarSesion(fn) { sb.auth.onAuthStateChange((evento, s) => { if (evento !== 'INITIAL_SESSION') fn(s?.user?.id || null); }); },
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
    async salir() {
      await sb.auth.signOut({ scope: 'local' }).catch(() => {});
      // Sin internet Supabase no saca la sesion de este navegador: se saca igual
      for (const fin of ['', '-user', '-code-verifier']) localStorage.removeItem(claveSesion + fin);
    },
    // Cierra la sesion en TODOS los otros dispositivos (esta sigue abierta)
    async salirDeLosDemas() { await q(sb.auth.signOut({ scope: 'others' })); },

    async registrarIngreso() { await q(sb.rpc('registrar_ingreso')); },
    async seguridad() { return q(sb.rpc('seguridad')); },
    async cerrarSesiones(userId) { return q(sb.rpc('cerrar_sesiones', { p_usuario: userId })); },
    async cambiarClave(clave) { await q(sb.auth.updateUser({ password: clave })); },
    // Crea un usuario sin cerrar la sesion del administrador. La base solo acepta el email que habilita un administrador
    async crearUsuario(email, clave) {
      await q(sb.rpc('permitir_alta', { p_email: email }));
      const tmp = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'engel-tmp' } });
      const d = await q(tmp.auth.signUp({ email, password: clave }));
      if (!d.user) throw new Error('Supabase no creo el usuario');
      if (d.user.identities && d.user.identities.length === 0) throw new Error('User already registered');
      // Si alguien se habia registrado antes con ese email, Supabase deja la contraseña de esa persona: vale la del administrador
      await this.adminCambiarClave(d.user.id, clave);
      return d.user.id;
    },

    // Se trae de a 1000 filas, siempre en el mismo orden (si no, entre un pedido y otro se podian saltear o repetir)
    async listar(tabla, { orden, desc = false, limite, claves = [], donde = null } = {}) {
      const tam = 1000;
      let todas = [];
      for (let desde = 0; ; desde += tam) {
        let consulta = sb.from(tabla).select('*');
        if (donde) consulta = consulta.match(donde);
        if (orden) consulta = consulta.order(orden, { ascending: !desc });
        for (const c of claves) consulta = consulta.order(c);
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
        const tocadas = await q(sb.from(tabla).update(cambios).match(filtro).select(claves.join(',')));
        if (!tocadas.length) throw sinFilas();
      }
    },
    // Varias filas nuevas, todas con las mismas columnas, en un solo pedido: entran todas o ninguna
    async guardarVarias(tabla, filas, claves) { await q(sb.from(tabla).upsert(filas, { onConflict: claves.join(','), ignoreDuplicates: false })); },
    async borrar(tabla, filtro) {
      const borradas = await q(sb.from(tabla).delete().match(filtro).select(Object.keys(filtro).join(',')));
      if (!borradas.length) throw sinFilas();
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

    // Cambios de los demas, en el momento. alConectar(true/false): se conecto o se corto (mientras tanto no llegan avisos)
    escuchar(alCambio, alConectar) {
      const canal = sb.channel('cambios')
        .on('postgres_changes', { event: '*', schema: 'public' }, p => alCambio(p.table))
        .subscribe(estado => alConectar?.(estado === 'SUBSCRIBED'));
      return () => sb.removeChannel(canal);
    },
  };
}
