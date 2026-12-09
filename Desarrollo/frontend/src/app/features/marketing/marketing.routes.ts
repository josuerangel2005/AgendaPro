import { Routes } from '@angular/router';
import { productHostGuard } from '../../core/guards/product-host.guard';

/**
 * The SaaS site: the pages that sell the product, not the site of a clinic. They are
 * matched only on a host that names no clinic and is not the platform panel, so the three
 * publics —product, clinic, operator— never share a screen (see `productHostGuard`).
 *
 * Its routes are spread before `PUBLIC_ROUTES` in `app.routes.ts`: on a host with no clinic
 * both groups could match `''`, and the product page is the one that belongs there.
 */
export const MARKETING_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'AgendaPro · Agenda para clínicas odontológicas',
    canMatch: [productHostGuard],
    loadComponent: () =>
      import('./pages/product-landing-page').then((m) => m.ProductLandingPage),
  },
  {
    path: 'registro',
    title: 'Registrar mi clínica · AgendaPro',
    canMatch: [productHostGuard],
    loadComponent: () =>
      import('./pages/clinic-signup-page').then((m) => m.ClinicSignupPage),
  },
  {
    path: 'registro/confirmar',
    title: 'Confirmar correo · AgendaPro',
    canMatch: [productHostGuard],
    loadComponent: () =>
      import('./pages/signup-confirmation-page').then((m) => m.SignupConfirmationPage),
  },
];
