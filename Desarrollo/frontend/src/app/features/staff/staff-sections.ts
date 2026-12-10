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
  /**
   * Position inside the account menu, smaller first. The menu is painted by rank, not by
   * the array order that lays out the bar, so an entry can sit where it belongs in one
   * place without moving in the other.
   */
  menuOrder?: number;
  /**
   * Offered in the account menu below `lg` instead of in the phone bar: the bar keeps
   * the sections the day is worked from, and this one stays one tap away behind the
   * avatar, where it does not compete for the row.
   */
  phoneMenu?: boolean;
}

/** Staff panel screens and the permissions allowed in each. */
export const STAFF_SECTIONS: readonly StaffSection[] = [
  { id: 'agenda', href: '/panel/agenda', label: 'Agenda', area: 'nav', permissions: ['agenda:ver_todas'] },
  { id: 'mi-agenda', href: '/panel/mi-agenda', label: 'Mi agenda', area: 'nav', permissions: ['agenda:ver_propia'] },
  { id: 'reportes', href: '/panel/reportes', label: 'Reportes', area: 'nav', permissions: ['reportes:ver'] },
  {
    id: 'auditoria',
    href: '/panel/auditoria',
    label: 'Auditoría',
    area: 'nav',
    permissions: ['auditoria:ver'],
    menuOrder: 2,
    phoneMenu: true,
  },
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
    menuOrder: 1,
  },
  // S8: the clinic's own screen lives in the account menu, not only at its URL.
  {
    id: 'configuracion',
    href: '/panel/configuracion',
    label: 'Configuración de la clínica',
    area: 'menu',
    permissions: ['clinica:configurar'],
    menuOrder: 3,
  },
];

export function sectionPermissions(id: StaffSectionId): readonly Permission[] {
  return STAFF_SECTIONS.find((s) => s.id === id)?.permissions ?? [];
}

function visible(section: StaffSection, permissions: readonly Permission[]): boolean {
  return section.permissions.some((permission) => permissions.includes(permission));
}

/** Entries a session sees in a given area, in the order the header paints them. */
export function sectionsFor(permissions: readonly Permission[], area: StaffSectionArea): StaffSection[] {
  return STAFF_SECTIONS.filter((section) => section.area === area && visible(section, permissions));
}

/**
 * Sections of the bar that switches between screens. Below `lg` the entries whose home is
 * the account menu step out of it, so the phone row keeps one row of working sections.
 */
export function barSectionsFor(
  permissions: readonly Permission[],
  phone: boolean,
): StaffSection[] {
  return sectionsFor(permissions, 'nav').filter(
    (section) => !(phone && section.phoneMenu === true),
  );
}

/**
 * Account menu for a viewport: the menu's own entries, plus the sections that keep a
 * second door there on a phone, ranked by `menuOrder`.
 */
export function menuSectionsFor(
  permissions: readonly Permission[],
  phone: boolean,
): StaffSection[] {
  const rank = (section: StaffSection) => section.menuOrder ?? Number.MAX_SAFE_INTEGER;
  return STAFF_SECTIONS.filter(
    (section) =>
      visible(section, permissions) &&
      (section.area === 'menu' || (phone && section.phoneMenu === true)),
  ).sort((a, b) => rank(a) - rank(b));
}
