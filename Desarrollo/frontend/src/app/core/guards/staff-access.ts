import { inject } from '@angular/core';
import { CanActivateFn, RedirectFunction, Router } from '@angular/router';
import { Permission, Role, Session } from '../models';
import { AppStore, STAFF_LOGIN_PATH } from '../services/app-store.service';

/** Route `data` key holding the permissions allowed to open a staff screen. */
export const ROUTE_PERMISSIONS_KEY = 'permissions';

/** Legacy route `data` key kept for the platform screens. */
export const ROUTE_ROLES_KEY = 'roles';

/**
 * Path segment of the platform screens (S8). They live outside the staff shell, so it
 * is the same string in the route and in the login landing of the platform role.
 */
export const PLATFORM_PATH = 'plataforma';

/** Absolute path of the platform screen. */
export const PLATFORM_HOME_PATH = `/${PLATFORM_PATH}`;

/** The only role the platform screens accept (S8, backend authority `ROLE_PLATAFORMA`). */
export const PLATFORM_ROLES: readonly Role[] = ['Plataforma'];

const ACCESS_DENIED_PATH = '/acceso-denegado';

/** Where each session lands after login (and from `/panel`); `/ingreso` without a session. */
export function landingPathFor(session: Session | null): string {
  if (!session) return STAFF_LOGIN_PATH;
  if (session.roles.includes('Plataforma')) return PLATFORM_HOME_PATH;
  if (session.permissions.includes('agenda:ver_todas')) return '/panel/agenda';
  if (session.permissions.includes('agenda:ver_propia')) return '/panel/mi-agenda';
  return '/panel/agenda';
}

/** Staff area: only authenticated users; anonymous visitors go to `/ingreso`. */
export const authGuard: CanActivateFn = () => {
  const store = inject(AppStore);
  return store.isAuthenticated() || inject(Router).parseUrl(STAFF_LOGIN_PATH);
};

/**
 * Permission check for one staff screen (permissions in `data.permissions`). A screen
 * without permissions is open to any authenticated user; a session without the
 * permission goes to `/acceso-denegado?ruta=<path>`.
 */
export const permissionGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  const session = inject(AppStore).session();
  if (!session) return router.parseUrl(STAFF_LOGIN_PATH);

  const required = route.data[ROUTE_PERMISSIONS_KEY] as readonly Permission[] | undefined;
  if (!required || required.some(permission => session.permissions.includes(permission))) {
    return true;
  }

  const path = state.url.split(/[?#]/)[0];
  return router.createUrlTree([ACCESS_DENIED_PATH], { queryParams: { ruta: path } });
};

/** Role check kept for the platform screens. */
export const roleGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  const session = inject(AppStore).session();
  if (!session) return router.parseUrl(STAFF_LOGIN_PATH);

  const roles = route.data[ROUTE_ROLES_KEY] as readonly Role[] | undefined;
  if (!roles || roles.some(role => session.roles.includes(role))) return true;

  const path = state.url.split(/[?#]/)[0];
  return router.createUrlTree([ACCESS_DENIED_PATH], { queryParams: { ruta: path } });
};

/** Redirect for `/panel`: the landing screen of the current session. */
export const staffLandingRedirect: RedirectFunction = () => landingPathFor(inject(AppStore).session());
