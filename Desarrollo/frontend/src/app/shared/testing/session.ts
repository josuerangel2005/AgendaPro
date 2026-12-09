import { Permission, Session } from '../../core/models';
import { sessionStorageKey } from '../../core/services/app-store.service';
import { SessionStorageLike } from '../../core/services/tokens';

/** Key of a host that names no clinic: the specs run on bare `localhost` (S5). */
export const SESSION_KEY = sessionStorageKey(null);

const ADMIN_PERMISSIONS: Permission[] = [
  'agenda:ver_todas',
  'citas:gestionar',
  'pacientes:gestionar',
  'servicios:gestionar',
  'clinica:configurar',
  'personal:crear',
  'personal:desactivar',
  'perfil:editar',
  'reportes:ver',
];

/** Staff sessions: the clinic administrator and the dentist (d1). */
export const ASSISTANT_SESSION: Session = {
  email: 'ana@villadent.co',
  name: 'Ana María Rueda',
  role: 'Auxiliar administrativa',
  roles: ['Auxiliar administrativa', 'Administrador'],
  permissions: ADMIN_PERMISSIONS,
  userId: '2',
  token: 'test-token-assistant',
};

/** Administrator with the audit permission added (RF17). */
export const AUDIT_ADMIN_SESSION: Session = {
  ...ASSISTANT_SESSION,
  email: 'auditoria@villadent.co',
  name: 'Admin Auditoría',
  role: 'Administrador',
  roles: ['Administrador'],
  permissions: [...ADMIN_PERMISSIONS, 'auditoria:ver'],
};

export const DENTIST_SESSION: Session = {
  email: 'laura@villadent.co',
  name: 'Dra. Laura Villamizar',
  role: 'Odontóloga',
  roles: ['Odontóloga'],
  permissions: ['agenda:ver_propia', 'perfil:editar'],
  userId: '3',
  dentistId: 'd1',
  token: 'test-token-dentist',
};


/** A user who is both the clinic administrator and a dentist. */
export const BOTH_SESSION: Session = {
  email: 'duena@villadent.co',
  name: 'Dra. Dueña',
  role: 'Odontóloga',
  roles: ['Odontóloga', 'Auxiliar administrativa'],
  permissions: [
    'agenda:ver_propia',
    'agenda:ver_todas',
    'citas:gestionar',
    'pacientes:gestionar',
    'servicios:gestionar',
    'clinica:configurar',
    'personal:crear',
    'perfil:editar',
  ],
  userId: '10',
  dentistId: 'd10',
  token: 'test-token-both',
};

/** Platform administrator (S8). */
export const PLATFORM_SESSION: Session = {
  email: 'plataforma@agendapro.co',
  name: 'Plataforma',
  role: 'Plataforma',
  roles: ['Plataforma'],
  permissions: [],
  userId: '9',
  token: 'test-token-platform',
};

/** In-memory `sessionStorage` replacement, optionally holding a saved staff session. */
export function memoryStorage(session?: Session): SessionStorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  if (session) data.set(SESSION_KEY, JSON.stringify(session));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}
