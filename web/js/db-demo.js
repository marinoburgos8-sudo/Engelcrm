// Motor de datos de PRUEBA: guarda todo en este navegador (localStorage).
// Imita las reglas de la base real (dominio unico, catalogo, borrados en cascada)
// para poder probar el sistema y correr las pruebas automaticas sin Supabase.
import { sinPatente } from './patentes.js';
import { uuid, hoy } from './util.js';

const CLAVE_DB = 'engel-demo-db';
const CLAVE_ARCH = 'engel-demo-archivos';
const USUARIO = { userId: '00000000-0000-4000-8000-000000000001', email: 'demo@engel.local' };

function inicial() {
  return {
    miembros: [{ user_id: USUARIO.userId, nombre: 'Usuario de prueba', email: USUARIO.email, rol: 'admin', activo: true, creado: new Date().toISOString() }],
    vehiculos: [], interesados: [], ventas: [], permutas: [], documentos: [], archivos: [], fotos: [],
    infracciones: [], auditoria: [], oportunidades: [], proveedores: [], contactos: [],
    municipios: [
      { id: uuid(), nombre: 'Nacional (ANSV)', url: 'https://consultainfracciones.seguridadvial.gob.ar/', orden: 1 },
      { id: uuid(), nombre: 'Provincia de Buenos Aires', url: 'https://infraccionesba.gba.gob.ar/consulta-infraccion', orden: 2 },
      { id: uuid(), nombre: 'Ciudad de Buenos Aires', url: 'https://buenosaires.gob.ar/consulta-de-infracciones', orden: 3 },
    ],
    config: [
      { clave: 'nombre', valor: 'Engel Automotores' },
      { clave: 'whatsapp', valor: '' },
      { clave: 'direccion', valor: '' },
      { clave: 'instagram', valor: '' },
      { clave: 'control_oportunidades_desde', valor: hoy() },
      { clave: 'texto_catalogo', valor: 'Estos son los vehículos que tenemos disponibles. Escribinos por WhatsApp por cualquier consulta.' },
    ],
  };
}

const DEFAULTS = {
  vehiculos: () => ({
    dominio: '', tipo: 'auto', marca: '', modelo: '', version: '', anio: null, km: null, color: '', combustible: '',
    transmision: '', tenencia: 'propio', titular: '', consignante_contacto: '', notas: '', archivado: false,
    proveedor_id: null, precio_proveedor: null,
    publicado: false, precio: null, moneda: 'ARS', precio_consultar: false, descripcion: '',
    ml_estado: 'no', ml_link: '', mp_estado: 'no', mp_link: '', creado_por: USUARIO.userId, responsable_id: USUARIO.userId,
  }),
  interesados: () => ({
    nombre: '', telefono: '', email: '', origen: 'salon', estado: 'nuevo', proximo_contacto: null, notas: '',
    b_tipo: '', b_marca: '', b_modelo: '', b_anio_desde: null, b_anio_hasta: null, b_km_max: null,
    b_precio_max: null, b_moneda: 'ARS', b_color: '', b_combustible: '', b_transmision: '', b_otros: '', creado_por: USUARIO.userId,
    tipo: 'compra', vendedor_id: USUARIO.userId, vehiculo_id: null, descartado: null, v_tipo: 'auto', v_marca: '', v_modelo: '', v_version: '',
    v_anio: null, v_km: null, v_color: '', v_combustible: '', v_transmision: '', v_precio: null, v_moneda: 'ARS',
  }),
  contactos: () => ({ fecha: hoy(), medio: 'whatsapp', sobre: '', nota: '', creado_por: USUARIO.userId }),
  oportunidades: () => ({ vehiculo_id: null, oferente_id: null, estado: 'nueva', notas: '', proximo_contacto: null, actualizado_por: USUARIO.userId }),
  ventas: () => ({
    vendedor_id: null, interesado_id: null, cliente_nombre: '', cliente_contacto: '',
    fecha_venta: hoy(), fecha_entrega: null, estado: 'en_proceso', notas: '', creado_por: USUARIO.userId,
  }),
  documentos: () => ({ estado: 'faltante', observaciones: '' }),
  infracciones: () => ({ dominio: '', municipio: '', cantidad: 1, estado: 'impaga', responsable: '', detalles: '' }),
  archivos: () => ({ item: 'otros', nombre: '', tamano: null, tipo_mime: '', huella: null }),
  fotos: () => ({ orden: 0 }),
  municipios: () => ({ nombre: '', url: '', orden: 0 }),
  proveedores: () => ({ nombre: '', contacto: '', telefono: '', email: '', direccion: '', notas: '', archivado: false, creado_por: USUARIO.userId }),
};

const sinFilas = () => Object.assign(new Error('Ese registro ya no existe'), { codigo: '', sinFilas: true });
function errorBase(codigo, msg) {
  const e = new Error(msg);
  e.codigo = codigo;
  return e;
}

export function crearMotor() {
  let db = leer();
  const archivos = leerArchivos();
  let oyente = null;

  function leer() {
    try {
      const d = JSON.parse(localStorage.getItem(CLAVE_DB));
      if (d && d.vehiculos) {
        const base = inicial();
        for (const k of Object.keys(base)) d[k] ??= base[k];
        return d;
      }
    } catch { /* datos rotos: se empieza de cero */ }
    return inicial();
  }
  function leerArchivos() {
    try { return JSON.parse(localStorage.getItem(CLAVE_ARCH)) || {}; } catch { return {}; }
  }
  function grabar() {
    localStorage.setItem(CLAVE_DB, JSON.stringify(db));
  }
  function grabarArchivos() {
    try { localStorage.setItem(CLAVE_ARCH, JSON.stringify(archivos)); } catch { /* sin espacio: quedan en memoria */ }
  }
  function sesionGuardada() { return localStorage.getItem('engel-demo-sesion') === '1'; }

  // Cambios hechos en otra pestaña = "tiempo real" del modo prueba
  window.addEventListener('storage', e => {
    if (e.key === CLAVE_DB) {
      db = leer();
      for (const t of Object.keys(db)) oyente?.(t);
    }
  });

  const claveDe = (tabla, fila, claves) => claves.map(k => fila[k]).join('|');

  function auditar(tabla, registro, accion, cambios) {
    db.auditoria.push({ id: db.auditoria.length + 1, fecha: new Date().toISOString(), usuario: USUARIO.userId, tabla, registro, accion, cambios });
    if (db.auditoria.length > 2000) db.auditoria.splice(0, db.auditoria.length - 2000);
  }

  function validar(tabla, fila) {
    if (tabla === 'vehiculos' && fila.dominio) {
      const otro = db.vehiculos.find(v => v.id !== fila.id && v.dominio && v.dominio.toUpperCase() === fila.dominio.toUpperCase());
      if (otro) throw errorBase('23505', 'duplicate key value violates unique constraint "vehiculos_dominio_unico"');
    }
    if (tabla === 'ventas' && fila.estado !== 'cancelado' && !fila.auto_volvio) {
      const otra = db.ventas.find(s => s.id !== fila.id && s.vehiculo_id === fila.vehiculo_id && s.estado !== 'cancelado' && !s.auto_volvio);
      if (otra) throw errorBase('23505', 'duplicate key value violates unique constraint "ventas_un_auto_activo"');
    }
  }

  // Igual que el disparador "control" de la base: avisado y contactado se ponen una sola vez
  function controlOportunidad(antes, nueva, ahora) {
    nueva.avisado = antes?.avisado || (nueva.avisado ? ahora : null);
    nueva.avisado_a = antes?.avisado ? antes.avisado_a : nueva.avisado_a;
    nueva.contactado = antes?.contactado || (nueva.estado !== 'nueva' ? ahora : null);
    if (!nueva.avisado) nueva.avisado_a = null;
  }

  function poner(tabla, fila, claves, crear) {
    const arr = db[tabla];
    const k = claveDe(tabla, fila, claves);
    const i = arr.findIndex(f => claveDe(tabla, f, claves) === k);
    if (i < 0 && !crear) throw sinFilas();
    const ahora = new Date().toISOString();
    if (i >= 0) {
      const nueva = { ...arr[i], ...fila, actualizado: ahora };
      if (tabla === 'oportunidades') controlOportunidad(arr[i], nueva, ahora);
      validar(tabla, nueva);
      const dif = {};
      for (const c of Object.keys(fila)) if (JSON.stringify(arr[i][c]) !== JSON.stringify(fila[c])) dif[c] = { antes: arr[i][c], despues: fila[c] };
      arr[i] = nueva;
      if (Object.keys(dif).length) auditar(tabla, k, 'modificar', dif);
    } else {
      const nueva = { ...(DEFAULTS[tabla]?.() || {}), ...fila, creado: ahora, actualizado: ahora };
      if (tabla === 'oportunidades') controlOportunidad(null, nueva, ahora);
      if (!claves.includes('id') || nueva.id) nueva.id ??= uuid();
      validar(tabla, nueva);
      arr.push(nueva);
      auditar(tabla, k, 'crear', nueva);
    }
  }

  return {
    modo: 'demo',
    usuarioDemo: USUARIO,

    async sesion() { return sesionGuardada() ? USUARIO : null; },
    async entrar() { localStorage.setItem('engel-demo-sesion', '1'); return USUARIO; },
    async salir() { localStorage.removeItem('engel-demo-sesion'); },
    async salirDeLosDemas() { /* en prueba hay un solo dispositivo */ },
    async registrarIngreso() {
      db.ingresos ||= [];
      db.ingresos.unshift({ id: db.ingresos.length + 1, user_id: USUARIO.userId, fecha: new Date().toISOString(), ip: '127.0.0.1', agente: navigator.userAgent });
      grabar();
    },
    async seguridad() {
      return {
        usuarios: db.miembros.map(m => ({ user_id: m.user_id, email: m.email, ultimo_ingreso: m.user_id === USUARIO.userId ? new Date().toISOString() : null,
          sesiones: m.user_id === USUARIO.userId ? [{ id: 'demo-sesion', created_at: new Date().toISOString(), refreshed_at: new Date().toISOString(), ip: '127.0.0.1', user_agent: navigator.userAgent }] : [] })),
        ingresos: db.ingresos || [], logins: [], sesion_actual: 'demo-sesion',
      };
    },
    async cerrarSesiones() { return 0; },
    async cambiarClave() { /* en prueba no hay contraseñas */ },
    recuperando: false,
    async pedirRecuperacion() { /* en prueba no se mandan mails */ },
    async adminCambiarClave() { /* en prueba no hay contraseñas */ },
    async crearUsuario(email) {
      const id = uuid();
      db.miembros.push({ user_id: id, nombre: email.split('@')[0], email, rol: 'vendedor', activo: false, creado: new Date().toISOString() });
      grabar();
      return id;
    },

    async listar(tabla, { orden, desc = false, limite, donde = null } = {}) {
      let filas = structuredClone(db[tabla] || []);
      if (donde) filas = filas.filter(f => Object.entries(donde).every(([k, v]) => f[k] === v));
      if (orden) filas.sort((a, b) => (a[orden] > b[orden] ? 1 : a[orden] < b[orden] ? -1 : 0) * (desc ? -1 : 1));
      if (limite) filas = filas.slice(0, limite);
      return filas;
    },

    async guardar(tabla, fila, claves, crear = true) { poner(tabla, fila, claves, crear); grabar(); },
    async guardarVarias(tabla, filas, claves) {
      const antes = [db[tabla], db.auditoria];
      [db[tabla], db.auditoria] = antes.map(x => [...x]);
      try { for (const f of filas) poner(tabla, f, claves, true); } catch (e) { [db[tabla], db.auditoria] = antes; throw e; }
      grabar();
    },

    async borrar(tabla, filtro) {
      const coincide = f => Object.entries(filtro).every(([k, v]) => f[k] === v);
      const quitar = db[tabla].filter(coincide);
      if (!quitar.length) throw sinFilas();
      if (tabla === 'vehiculos') {
        for (const v of quitar) {
          if (db.ventas.some(s => s.vehiculo_id === v.id) || db.permutas.some(p => p.vehiculo_id === v.id)) {
            throw errorBase('23503', 'violates foreign key constraint');
          }
          for (const t of ['documentos', 'archivos', 'fotos', 'oportunidades']) db[t] = db[t].filter(f => f.vehiculo_id !== v.id);
          db.interesados.forEach(i => { if (i.vehiculo_id === v.id) i.vehiculo_id = null; });
        }
      }
      if (tabla === 'proveedores') {
        const ids = quitar.map(p => p.id);
        db.vehiculos.forEach(v => { if (ids.includes(v.proveedor_id)) v.proveedor_id = null; });
      }
      if (tabla === 'ventas') {
        const ids = quitar.map(s => s.id);
        db.permutas = db.permutas.filter(p => !ids.includes(p.venta_id));
      }
      if (tabla === 'interesados') {
        const ids = quitar.map(i => i.id);
        db.ventas.forEach(s => { if (ids.includes(s.interesado_id)) s.interesado_id = null; });
        db.oportunidades = db.oportunidades.filter(o => !ids.includes(o.comprador_id) && !ids.includes(o.oferente_id));
        db.contactos = db.contactos.filter(c => !ids.includes(c.interesado_id));
      }
      db[tabla] = db[tabla].filter(f => !coincide(f));
      for (const f of quitar) auditar(tabla, f.id || f.vehiculo_id || f.clave || '', 'borrar', f);
      grabar();
    },

    async rpc(nombre) {
      if (nombre === 'version_esquema') return 17;
      if (nombre === 'admin_cambiar_clave') return null;
      if (nombre === 'catalogo_config') {
        return Object.fromEntries(db.config.filter(c => ['nombre', 'whatsapp', 'direccion', 'instagram', 'texto_catalogo'].includes(c.clave)).map(c => [c.clave, c.valor]));
      }
      if (nombre === 'catalogo_publico') {
        return db.vehiculos
          .filter(v => v.publicado && v.tenencia !== 'proveedor' && !v.archivado && !db.ventas.some(s => s.vehiculo_id === v.id && s.estado !== 'cancelado' && !s.auto_volvio))
          .sort((a, b) => (a.creado < b.creado ? 1 : -1))
          .map(v => sinPatente({
            id: v.id, tipo: v.tipo, marca: v.marca, modelo: v.modelo, version: v.version, anio: v.anio, km: v.km,
            color: v.color, combustible: v.combustible, transmision: v.transmision,
            precio: v.precio_consultar ? null : v.precio, moneda: v.moneda, descripcion: v.descripcion, creado: v.creado,
            fotos: db.fotos.filter(f => f.vehiculo_id === v.id).sort((a, b) => a.orden - b.orden).map(f => f.path),
          }, v.dominio));
      }
      throw new Error(`Funcion desconocida: ${nombre}`);
    },

    async subir(bucket, path, file) {
      const dataUrl = await new Promise((ok, mal) => {
        const r = new FileReader();
        r.onload = () => ok(r.result);
        r.onerror = mal;
        r.readAsDataURL(file);
      });
      archivos[`${bucket}/${path}`] = dataUrl;
      grabarArchivos();
    },
    async urlArchivo(bucket, path) { return archivos[`${bucket}/${path}`] || ''; },
    urlPublica(bucket, path) { return archivos[`${bucket}/${path}`] || ''; },
    async bajarArchivo(bucket, path) {
      const u = archivos[`${bucket}/${path}`];
      if (!u) throw new Error('Archivo no encontrado');
      return (await fetch(u)).blob();
    },
    async borrarArchivos(bucket, paths) {
      for (const p of paths) delete archivos[`${bucket}/${p}`];
      grabarArchivos();
    },

    escuchar(alCambio, alConectar) { oyente = alCambio; alConectar?.(true); return () => { oyente = null; }; },

    // Solo modo prueba
    borrarTodo() {
      localStorage.removeItem(CLAVE_DB);
      localStorage.removeItem(CLAVE_ARCH);
      db = inicial();
      for (const k of Object.keys(archivos)) delete archivos[k];
    },
  };
}
