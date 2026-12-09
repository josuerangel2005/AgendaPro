import { Permission } from '../../core/models';

export type StaffSectionId =
  | 'agenda'
  | 'mi-agenda'
  | 'reportes'
  | 'auditoria'
  | 'procedimientos'
  | 'personal'
  | 'configuracion'
  | 'mi-perfil';

/**
 * Where the header paints a section: the bar of working sections, or the account menu
 * behind the avatar. Both keep their permissions here, next to the entry, so a screen
 * and its guard cannot disagree about who may open it.
 */
export type StaffSectionArea = 'nav' | 'menu';

export interface StaffSection {
  id: StaffSectionId;
  href: string;
  label: string;
  area: StaffSectionArea;
  permissions: readonly Permission[];
}

/** Staff panel screens and the permissions allowed in each. */
export const STAFF_SECTIONS: readonly StaffSection[] = [
  { id: 'agenda', href: '/panel/agenda', label: 'Agenda', area: 'nav', permissions: ['agenda:ver_todas'] },
  { id: 'mi-agenda', href: '/panel/mi-agenda', label: 'Mi agenda', area: 'nav', permissions: ['agenda:ver_propia'] },
  { id: 'reportes', href: '/panel/reportes', label: 'Reportes', area: 'nav', permissions: ['reportes:ver'] },
  { id: 'auditoria', href: '/panel/auditoria', label: 'Auditoría', area: 'nav', permissions: ['auditoria:ver'] },
  {
    id: 'procedimientos',
    href: '/panel/procedimientos',
    label: 'Procedimientos',
    area: 'nav',
    permissions: ['servicios:gestionar'],
  },
  { id: 'personal', href: '/panel/personal', label: 'Personal', area: 'nav', permissions: ['personal:crear'] },
  // RF11: every clinic role owns a profile; the route dispatches to the one it has.
  {
    id: 'mi-perfil',
    href: '/panel/mi-perfil',
    label: 'Mi perfil',
    area: 'menu',
    permissions: ['perfil:editar'],
  },
  // S8: the clinic's own screen lives in the account menu, not only at its URL.
  {
    id: 'configuracion',
    href: '/panel/configuracion',
    label: 'Configuración de la clínica',
    area: 'menu',
    permissions: ['clinica:configurar'],
  },
];

export function sectionPermissions(id: StaffSectionId): readonly Permission[] {
  return STAFF_SECTIONS.find((s) => s.id === id)?.permissions ?? [];
}

/** Entries a session sees in a given area, in the order the header paints them. */
export function sectionsFor(permissions: readonly Permission[], area: StaffSectionArea): StaffSection[] {
  return STAFF_SECTIONS.filter(
    (s) => s.area === area && s.permissions.some(permission => permissions.includes(permission)),
  );
}
