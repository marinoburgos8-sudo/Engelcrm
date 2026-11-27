// Estado compartido de la aplicacion (motor de datos y usuario actual).
import { buscar } from './datos.js';

export const app = {
  motor: null,
  usuario: null, // { userId, email }
  get miembro() { return this.usuario ? buscar('miembros', m => m.user_id === this.usuario.userId) : null; },
  get esAdmin() { return this.miembro?.rol === 'admin' && this.miembro?.activo; },
};
