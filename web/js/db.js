// Elige el motor de datos: Supabase si esta configurado, si no MODO PRUEBA.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

let motor;

export async function obtenerMotor() {
  if (motor) return motor;
  const forzarDemo = new URLSearchParams(location.search).has('demo');
  if (SUPABASE_URL && SUPABASE_ANON_KEY && !forzarDemo) {
    const { crearMotor } = await import('./db-supabase.js');
    motor = crearMotor({ url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY });
  } else {
    const { crearMotor } = await import('./db-demo.js');
    motor = crearMotor();
  }
  return motor;
}

// Texto claro para errores de la base
export function explicarError(e) {
  const m = e?.message || String(e);
  if (e?.red) {
    return navigator.onLine
      ? 'La base de datos no responde. Si tenés internet, puede que Supabase haya pausado el proyecto por falta de uso: entrá a supabase.com, abrí el proyecto y tocá "Restore project".'
      : 'Sin conexión a internet. Los cambios se guardan solos cuando vuelva.';
  }
  if (/vehiculos_dominio_unico/.test(m)) return 'Ya hay un vehículo cargado con ese dominio.';
  if (/ventas_un_auto_activo/.test(m)) return 'Ese vehículo ya tiene una venta activa.';
  if (/foreign key|23503/.test(m) || e?.codigo === '23503') return 'No se puede borrar: está usado en una venta o permuta.';
  if (/Invalid login credentials/i.test(m)) return 'Usuario o contraseña incorrectos.';
  if (/row-level security|permission denied|42501/i.test(m)) return 'No tenés permiso para hacer esto (o tu usuario todavía no fue activado).';
  if (/Password should be/i.test(m)) return 'La contraseña tiene que tener al menos 6 caracteres.';
  if (/rate limit/i.test(m)) return 'Demasiados intentos seguidos. Esperá un minuto y probá de nuevo.';
  if (/Signups not allowed/i.test(m)) return 'En Supabase está desactivado el registro de usuarios: ver README, paso "Usuarios".';
  return m;
}
