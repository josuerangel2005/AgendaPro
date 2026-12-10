import { Permission } from '../../core/models';

export type StaffSectionId =
  | 'agenda'
  | 'mi-agenda'
  | 'reportes'
  | 'auditoria'
  | 'procedimientos'
  | 'personal'
  | 'configuracion'
  | 'sitio'
  | 'mi-perfil';

export type StaffSectionGroupId = 'operacion' | 'analisis' | 'clinica';

export interface StaffSectionGroup {
  id: StaffSectionGroupId;
  label: string;
}

/**
 * Desktop sidebar groups, painted in this order. A group with no permitted section is
 * omitted, so a role only ever sees the headings it can work from.
 */
export const STAFF_SECTION_GROUPS: readonly StaffSectionGroup[] = [
  { id: 'operacion', label: 'Operación' },
  { id: 'analisis', label: 'Análisis' },
  { id: 'clinica', label: 'Clínica' },
];

export interface StaffSidebarGroup extends StaffSectionGroup {
  sections: StaffSection[];
}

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
  group?: StaffSectionGroupId;
  permissions: readonly Permission[];
  /**
   * Lives only in the desktop sidebar: the phone keeps its bar for the sections the day
   * is worked from, and this screen stays reachable by URL or by following another one.
   */
  desktopOnly?: boolean;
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
  {
    id: 'agenda',
    href: '/panel/agenda',
    label: 'Agenda',
    area: 'nav',
    group: 'operacion',
    permissions: ['agenda:ver_todas'],
  },
  {
    id: 'mi-agenda',
    href: '/panel/mi-agenda',
    label: 'Mi agenda',
    area: 'nav',
    group: 'operacion',
    permissions: ['agenda:ver_propia'],
  },
  {
    id: 'reportes',
    href: '/panel/reportes',
    label: 'Reportes',
    area: 'nav',
    group: 'analisis',
    permissions: ['reportes:ver'],
  },
  {
    id: 'auditoria',
    href: '/panel/auditoria',
    label: 'Auditoría',
    area: 'nav',
    group: 'analisis',
    permissions: ['auditoria:ver'],
    menuOrder: 2,
    phoneMenu: true,
  },
  {
    id: 'procedimientos',
    href: '/panel/procedimientos',
    label: 'Procedimientos',
    area: 'nav',
    group: 'operacion',
    permissions: ['servicios:gestionar'],
  },
  {
    id: 'personal',
    href: '/panel/personal',
    label: 'Personal',
    area: 'nav',
    group: 'operacion',
    permissions: ['personal:crear'],
  },
  // RF11: every clinic role owns a profile; the route dispatches to the one it has.
  {
    id: 'mi-perfil',
    href: '/panel/mi-perfil',
    label: 'Mi perfil',
    area: 'menu',
    permissions: ['perfil:editar'],
    menuOrder: 1,
  },
  // S8: the clinic's own screen now lives in the sidebar on a desktop. On a phone it
  // keeps a second door in the account menu, where it does not fight for the bar row.
  {
    id: 'configuracion',
    href: '/panel/configuracion',
    label: 'Configuración de la clínica',
    area: 'nav',
    group: 'clinica',
    permissions: ['clinica:configurar'],
    menuOrder: 3,
    phoneMenu: true,
  },
  // The site editor is a desktop workspace: its wide form never fits a phone bar, so it
  // stays out of the phone bar and the phone menu, reachable from the settings screen.
  {
    id: 'sitio',
    href: '/panel/configuracion/sitio',
    label: 'Sitio web',
    area: 'nav',
    group: 'clinica',
    permissions: ['clinica:configurar'],
    desktopOnly: true,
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
    (section) => !(phone && (section.phoneMenu === true || section.desktopOnly === true)),
  );
}

/**
 * Desktop sidebar: the permitted working sections, grouped and in paint order. A group
 * with no section is dropped, so a role never sees an empty heading. Permissions are
 * still read from `STAFF_SECTIONS`; this only arranges what `sectionsFor` already allowed.
 */
export function sidebarGroupsFor(permissions: readonly Permission[]): StaffSidebarGroup[] {
  const nav = sectionsFor(permissions, 'nav');
  return STAFF_SECTION_GROUPS.map((group) => ({
    ...group,
    sections: nav.filter((section) => section.group === group.id),
  })).filter((group) => group.sections.length > 0);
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
