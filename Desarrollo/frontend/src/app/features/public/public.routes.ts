import { Routes } from '@angular/router';
import { clinicSiteGuard } from '../../core/guards/clinic-site.guard';

/**
 * The public site of one clinic. Every screen here needs a clinic, so the whole group is
 * matched only on a clinic host: on the platform host the guard answers with the panel
 * (see `clinicSiteGuard`).
 */
export const PUBLIC_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'AgendaPro',
    canMatch: [clinicSiteGuard],
    loadComponent: () => import('./pages/landing-page').then((m) => m.LandingPage),
  },
  {
    path: 'agendar',
    title: 'Agendar cita · AgendaPro',
    canMatch: [clinicSiteGuard],
    loadComponent: () => import('./pages/booking-page').then((m) => m.BookingPage),
  },
  {
    path: 'cita/:token',
    title: 'Tu cita · AgendaPro',
    canMatch: [clinicSiteGuard],
    loadComponent: () => import('./pages/appointment-page').then((m) => m.AppointmentPage),
  },
  {
    path: 'privacidad',
    title: 'Política de privacidad · AgendaPro',
    canMatch: [clinicSiteGuard],
    loadComponent: () => import('./pages/privacy-page').then((m) => m.PrivacyPage),
  },
  {
    // Target of the confirmation link of the staff mail (S5): the token travels in the
    // query string, `?token=...`.
    path: 'verificar-correo',
    title: 'Verificar correo',
    loadComponent: () => import('./pages/verify-email-page').then((m) => m.VerifyEmailPage),
  },
];
