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
  if (/sending.*email|email.*rate|over_email_send_rate_limit/i.test(m)) return 'Supabase no pudo mandar el mail (tiene un límite de pocos mails por hora). Pedile a un administrador que te ponga una contraseña nueva desde Usuarios.';
  if (/rate limit/i.test(m) || e?.status === 429) return 'Demasiados intentos seguidos. Esperá un minuto y probá de nuevo.';
  if (e?.red) {
    return navigator.onLine
      ? 'La base de datos no responde. Si tenés internet, puede que Supabase haya pausado el proyecto por falta de uso: entrá a supabase.com, abrí el proyecto y tocá "Restore project".'
      : 'Sin conexión a internet. Los cambios se guardan solos cuando vuelva.';
  }
  if (e?.sesion) return 'Tu sesión se cerró. Volvé a entrar.';
  if (e?.sinFilas) return 'eso ya no existe (lo borró otra persona) o no tenés permiso para cambiarlo.';
  if (/vehiculos_dominio_unico/.test(m)) return 'Ya hay un vehículo cargado con ese dominio.';
  if (/ventas_un_auto_activo/.test(m)) return 'Ese vehículo ya tiene una venta activa.';
  if (/foreign key|23503/.test(m) || e?.codigo === '23503') {
    return /insert or update on table/.test(m) ? 'depende de algo que ya no existe (un vehículo, un cliente o una venta que se borró).' : 'No se puede borrar: está usado en una venta o permuta.';
  }
  if (e?.codigo === '22003') return 'hay un número demasiado grande. Revisalo y cargalo de nuevo.';
  if (['22007', '22008'].includes(e?.codigo)) return 'hay una fecha que no existe. Revisala y cargala de nuevo.';
  if (['22P02', '23502', '23514'].includes(e?.codigo)) return `hay un dato que la base no acepta (${m}).`;
  if (/Invalid login credentials/i.test(m)) return 'Email o contraseña incorrectos. Revisá mayúsculas y que el email esté bien escrito. Si no te acordás la contraseña, tocá "¿Olvidaste tu contraseña?".';
  if (/Email not confirmed/i.test(m)) return 'Este usuario todavía no está confirmado. Pedile a un administrador que lo marque como Activo en Usuarios (si ya está activo, que le ponga una contraseña nueva): con eso queda confirmado.';
  if (/redirect|not allowed.*url/i.test(m)) return 'Supabase no permite volver a esta página: falta agregar la dirección de la web en Authentication → URL Configuration (ver README).';
  if (/Email address.*invalid|invalid.*email/i.test(m)) return 'El email no es válido.';
  if (/row-level security|permission denied|42501/i.test(m)) return 'No tenés permiso para hacer esto (o tu usuario todavía no fue activado).';
  if (/different from the old/i.test(m)) return 'La contraseña nueva tiene que ser distinta de la anterior.';
  if (/Password should be at least/i.test(m)) return `La contraseña tiene que tener al menos ${m.match(/at least (\d+)/)?.[1] || 10} caracteres.`;
  if (/Password should contain|weak.*password|password.*weak/i.test(m)) return 'Esa contraseña es muy fácil de adivinar. Probá con otra más larga, con letras y números.';
  if (/already (been )?registered|already exists/i.test(m)) return 'Ya hay un usuario con ese email. Si figura sin activar, activalo en la lista de Usuarios.';
  if (/Database error (saving|creating) new user|Registro cerrado/i.test(m)) return 'La base no aceptó el usuario nuevo. Los usuarios se crean desde Usuarios → "+ Nuevo usuario". Probá de nuevo.';
  if (/Signups not allowed|signup.*disabled/i.test(m)) return 'En Supabase está apagado "Allow new users to sign up" (Authentication → Sign In / Providers): hay que prenderlo para poder crear usuarios desde acá.';
  if (/Invalid API key|No API key/i.test(m)) return 'La clave de conexión con Supabase no es válida (web/js/config.js).';
  return m;
}
