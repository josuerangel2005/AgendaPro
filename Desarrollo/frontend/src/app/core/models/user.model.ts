/**
 * Staff role. Values are the Spanish labels shown in the UI; the backend names them
 * `AUXILIAR`, `ODONTOLOGO`, `ADMIN` and `PLATAFORMA` in the `roles` claim of the JWT.
 * `Plataforma` is the platform administrator (S8): it belongs to no clinic and only
 * opens the platform screens.
 */
export type Role = 'Auxiliar administrativa' | 'Odontóloga' | 'Administrador' | 'Plataforma';

/** Atomic permission (`recurso:acción`) the backend puts in the JWT. */
export type Permission =
  | 'agenda:ver_propia'
  | 'agenda:ver_todas'
  | 'citas:gestionar'
  | 'pacientes:gestionar'
  | 'servicios:gestionar'
  | 'clinica:configurar'
  | 'personal:crear'
  | 'personal:desactivar'
  | 'perfil:editar'
  | 'reportes:ver'
  | 'auditoria:ver';

export interface User {
  email: string;
  password: string;
  name: string;
  role: Role;
  dentistId?: string;
}

/** Authenticated user without credentials. */
export interface Session {
  email: string;
  name: string;
  /** Primary role kept for the screens that still paint one label. */
  role: Role;
  roles: Role[];
  permissions: Permission[];
  /** Backend user id. */
  userId?: string;
  /** The dentist row linked to an ODONTOLOGO user. */
  dentistId?: string;
  /** Bearer token returned by the API. */
  token?: string;
}
