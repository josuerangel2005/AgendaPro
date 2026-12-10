import { test, expect } from './support/fixtures';
import { BASE_URL } from './support/hosts';
import { loginAsAdmin } from './support/ui';

/**
 * CP-RF19-03 / CP-RF19-05: the platform admin changes a clinic's plan and the clinic ADMIN
 * then reads that plan, its usage and the platform contact in «Configuración».
 *
 * The stack has no seeded PLATAFORMA account (its bootstrap requires MFA), so the
 * platform session is injected where `AppStore` reads it and the platform endpoints are
 * stubbed. The clinic side runs against the real backend; the shared demo clinic is
 * never downgraded.
 */
const platformUrl = new URL(BASE_URL);
platformUrl.hostname = 'admin.localhost';

const CLINIC = {
  id: 1,
  slug: 'villadent',
  name: 'Centro Odontológico Villadent',
  shortName: 'Villadent',
  timeZone: 'America/Bogota',
  countryCode: '57',
  active: true,
  customDomain: null,
  invitationDelivered: true,
  deletedAt: null,
  plan: 'PRO',
  planExpiresOn: '2027-01-31',
};



function sessionScript({ session, key }: { session: Record<string, unknown>; key: string }): void {
  window.sessionStorage.setItem(key, JSON.stringify(session));
}

test('CP-RF19-03: the platform admin sets a clinic to Gratis and the list shows it', async ({
  page,
}) => {
  await page.addInitScript(sessionScript, { session: {
    email: 'plataforma@agendapro.co',
    name: 'Administrador de plataforma',
    role: 'Plataforma',
    roles: ['Plataforma'],
    permissions: [],
    userId: '1',
    token: 'e2e-platform-token',
  }, key: `agendapro-session:${platformUrl.hostname.split('.')[0]}` });

  // The platform panel also loads per-clinic metrics (RNF08); an unstubbed call would
  // reach the real API with the fake token, get a 401 and end the injected session.
  await page.route('**/api/v1/platform/clinics/*/metrics', (route) =>
    route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }),
  );
  await page.route('**/api/v1/platform/clinics', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([CLINIC]),
    }),
  );
  await page.route('**/api/v1/platform/clinics/1/staff', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
  await page.route('**/api/v1/platform/clinics/1/whatsapp', (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
  });
  await page.route('**/api/v1/platform/clinics/1/plan', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...CLINIC, plan: 'GRATIS', planExpiresOn: null }),
    }),
  );

  await page.goto(`${platformUrl.origin}/plataforma`);
  const card = page.locator('[data-clinica="villadent"]');
  await expect(card).toContainText('Plan: Pro');
  await expect(card).toContainText('Vence el 31/01/2027');

  await card.getByRole('button', { name: 'Gestionar' }).click();
  await card.getByRole('button', { name: 'Cambiar plan' }).click();
  await card.getByLabel('Gratis').check();
  await card.getByRole('button', { name: 'Guardar plan' }).click();

  await expect(card).toContainText('Plan: Gratis');
  await expect(card).not.toContainText('Vence el');
});

test('CP-RF19-05: the clinic admin reads the plan, usage and contact in Configuración', async ({
  page,
}) => {
  // Real backend: the shared demo clinic stays on Pro without expiry (migration default),
  // so the section shows no limits; the Gratis usage wording is covered by unit tests.
  await loginAsAdmin(page);
  await page.goto('/panel/configuracion');

  const section = page.getByRole('region', { name: 'Plan' });
  await expect(section).toContainText('Plan actual: Pro');
  await expect(section).toContainText('Sin límite');
  await expect(section.getByRole('link', { name: /@/ })).toHaveAttribute('href', /^mailto:.+@.+/);
});
