import { FORCED_PASSWORD_CHANGE_PATH } from '../../core/api/password-change';
import { Routes } from '@angular/router';
import { authGuard, permissionGuard, ROUTE_PERMISSIONS_KEY, staffLandingRedirect } from '../../core/guards/staff-access';
import { sectionPermissions } from './staff-sections';
import { unsavedSiteChangesGuard } from './site-editor.guard';

export const STAFF_ROUTES: Routes = [
  {
    path: 'ingreso',
    title: 'Ingreso del personal · AgendaPro',
    loadComponent: () => import('./pages/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'olvide-mi-contrasena',
    title: 'Recuperar contraseña · AgendaPro',
    data: { mode: 'forgot' },
    loadComponent: () => import('./pages/password-recovery-page').then((m) => m.PasswordRecoveryPage),
  },
  {
    path: 'restablecer-contrasena',
    title: 'Restablecer contraseña · AgendaPro',
    data: { mode: 'reset' },
    loadComponent: () => import('./pages/password-recovery-page').then((m) => m.PasswordRecoveryPage),
  },
  {
    path: FORCED_PASSWORD_CHANGE_PATH,
    title: 'Cambiar contraseña temporal · AgendaPro',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/forced-password-change-page').then((m) => m.ForcedPasswordChangePage),
  },
  {
    path: 'acceso-denegado',
    title: 'Acceso denegado · AgendaPro',
    loadComponent: () => import('./pages/access-denied-page').then((m) => m.AccessDeniedPage),
  },
  {
    path: 'panel',
    title: 'Panel del personal · AgendaPro',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/staff-shell').then((m) => m.StaffShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: staffLandingRedirect },
      {
        path: 'agenda',
        canActivate: [permissionGuard],
        data: { [ROUTE_PERMISSIONS_KEY]: sectionPermissions('agenda') },
        loadComponent: () => import('./pages/agenda-page').then((m) => m.AgendaPage),
      },
      {
        path: 'mi-agenda',
        canActivate: [permissionGuard],
        data: { [ROUTE_PERMISSIONS_KEY]: sectionPermissions('mi-agenda') },
        loadComponent: () => import('./pages/my-agenda-page').then((m) => m.MyAgendaPage),
      },
      {
        path: 'reportes',
        canActivate: [permissionGuard],
        data: { [ROUTE_PERMISSIONS_KEY]: sectionPermissions('reportes') },
        loadComponent: () => import('./pages/reports-page').then((m) => m.ReportsPage),
      },
      {
        path: 'auditoria',
        title: 'Auditoría · AgendaPro',
        canActivate: [permissionGuard],
        data: { [ROUTE_PERMISSIONS_KEY]: sectionPermissions('auditoria') },
        loadComponent: () => import('./pages/audit-log-page').then((m) => m.AuditLogPage),
      },
      {
        path: 'procedimientos',
        canActivate: [permissionGuard],
        data: { [ROUTE_PERMISSIONS_KEY]: sectionPermissions('procedimientos') },
        loadComponent: () =>
          import('./pages/admin-procedures-page').then((m) => m.AdminProceduresPage),
      },
      {
        path: 'personal',
        canActivate: [permissionGuard],
        data: { [ROUTE_PERMISSIONS_KEY]: sectionPermissions('personal') },
        loadComponent: () => import('./pages/admin-staff-page').then((m) => m.AdminStaffPage),
      },
      {
        path: 'configuracion',
        title: 'Configuración de la clínica · AgendaPro',
        canActivate: [permissionGuard],
        data: { [ROUTE_PERMISSIONS_KEY]: sectionPermissions('configuracion') },
        loadComponent: () =>
          import('./pages/clinic-settings-page').then((m) => m.ClinicSettingsPage),
      },
      {
        path: 'configuracion/sitio',
        title: 'Sitio web · AgendaPro',
        canActivate: [permissionGuard],
        canDeactivate: [unsavedSiteChangesGuard],
        data: { [ROUTE_PERMISSIONS_KEY]: sectionPermissions('configuracion') },
        loadComponent: () => import('./pages/site-editor-page').then((m) => m.SiteEditorPage),
      },
      {
        path: 'mi-perfil',
        canActivate: [permissionGuard],
        data: { [ROUTE_PERMISSIONS_KEY]: sectionPermissions('mi-perfil') },
        loadComponent: () => import('./pages/staff-profile-page').then((m) => m.StaffProfilePage),
      },
    ],
  },
];
