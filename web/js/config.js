// Conexion a Supabase.
// La clave "anon" es PUBLICA a proposito: la seguridad la dan las reglas de
// la base (RLS). NUNCA pegar aca la clave "service_role" ni la contrasena
// de la base.
//
// Si SUPABASE_URL queda vacio, el sistema funciona en MODO PRUEBA: los
// datos se guardan solo en este navegador (sirve para probarlo).
export const SUPABASE_URL = 'https://wwvwpygwhghrvhjiqstb.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_Y89mQ5XpHeM1GpI9Z5Y-DA_MrywWQ_U';

// Version de la base que necesita esta web (ver final de supabase/actualizar.sql)
export const ESQUEMA_REQUERIDO = 11;
