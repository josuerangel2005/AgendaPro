import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';

import { expect, test } from './support/fixtures';
import { BASE_URL } from './support/hosts';

/**
 * CP-RNF08-02 — the platform panel shows each clinic's usage counters, end to end.
 *
 * The e2e stack has no seeded PLATAFORMA account (its bootstrap requires MFA), so — like
 * `rf16-clinic-offboarding.spec.ts` — the platform session is injected and the platform
 * endpoints are stubbed: the assertion is the visible copy, not the backend, which the
 * integration test CP-RNF08-01 already covers.
 */
const platformUrl = new URL(BASE_URL);
platformUrl.hostname = 'admin.localhost';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

async function expectNoSeriousViolations(page: Page, context: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const blocking = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  const summary = blocking
    .map(
      (violation) =>
        `- ${violation.id} (${violation.impact}): ${violation.help}\n  nodos: ${violation.nodes
          .map((node) => node.target.join(' '))
          .join(', ')}`,
    )
    .join('\n');

  expect(blocking, `${context}: axe detectó violaciones serias/críticas:\n${summary}`).toEqual([]);
}

const VILLADENT = {
  id: 9001,
  slug: 'metricas-villadent',
  name: 'Clínica Métricas E2E',
  shortName: 'Métricas',
  timeZone: 'America/Bogota',
  countryCode: '57',
  active: true,
  customDomain: null,
  invitationDelivered: true,
  deletedAt: null,
  plan: 'PRO',
  planExpiresOn: '2027-01-31',
};

const DEMO = {
  ...VILLADENT,
  id: 9002,
  slug: 'metricas-demo',
  name: 'Clínica Sin Accesos E2E',
  shortName: 'Sin Accesos',
  customDomain: 'sin-accesos.test',
  plan: 'GRATIS',
  planExpiresOn: null,
};

test('CP-RNF08-02: shows the per-clinic metrics with Spanish labels', async ({ page }) => {
  await page.addInitScript((key) => {
    window.sessionStorage.setItem(
      key,
      JSON.stringify({
        email: 'plataforma@agendapro.co',
        name: 'Administrador de plataforma',
        role: 'Plataforma',
        roles: ['Plataforma'],
        permissions: [],
        userId: '1',
        token: 'e2e-platform-token',
      }),
    );
  }, `agendapro-session:${platformUrl.hostname.split('.')[0]}`);

  await page.route('**/api/v1/platform/clinics', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([VILLADENT, DEMO]),
    }),
  );
  await page.route('**/api/v1/platform/clinics/*/metrics', (route) => {
    const clinicId = Number(new URL(route.request().url()).pathname.split('/').at(-2));
    const metrics =
      clinicId === VILLADENT.id
        ? {
            appointmentsThisMonth: 4,
            patients: 12,
            activeDentists: 2,
            remindersSent30d: 30,
            remindersFailed30d: 1,
            lastStaffLoginAt: '2026-12-08T15:04:00Z',
          }
        : {
            appointmentsThisMonth: 0,
            patients: 0,
            activeDentists: 0,
            remindersSent30d: 0,
            remindersFailed30d: 0,
            lastStaffLoginAt: null,
          };
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(metrics),
    });
  });

  await page.goto(`${platformUrl.origin}/plataforma`);

  const villadent = page.locator(`[data-clinica="${VILLADENT.slug}"] dl`);
  await expect(villadent).toBeVisible();
  await expect(villadent.getByText('Citas este mes')).toBeVisible();
  await expect(villadent.getByText('Pacientes')).toBeVisible();
  await expect(villadent.getByText('Odontólogos activos')).toBeVisible();
  await expect(villadent.getByText('Recordatorios enviados (30 días)')).toBeVisible();
  await expect(villadent.getByText('Recordatorios fallidos (30 días)')).toBeVisible();
  await expect(villadent.getByText('Último acceso del personal')).toBeVisible();
  await expect(villadent.getByText('08/12/2026 10:04')).toBeVisible();

  const demo = page.locator(`[data-clinica="${DEMO.slug}"] dl`);
  await expect(demo).toBeVisible();
  await expect(demo.getByText('Sin accesos')).toBeVisible();

  await expectNoSeriousViolations(page, 'panel de clínicas con métricas');
});
