import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';

import { expect, test } from './support/fixtures';
import { BASE_URL } from './support/hosts';

/**
 * CP-RF16-08 — the platform admin deletes a suspended clinic, end to end.
 *
 * The e2e stack has no seeded PLATAFORMA account (its bootstrap requires MFA), so — like
 * `rf14-embedded-signup.spec.ts` — the platform session is injected and the platform
 * endpoints are stubbed: the assertion is the browser copy and the flow, not the backend.
 * The clinic is thrown away per run and never reuses `villadent` or `demo`: other specs
 * keep depending on those, and deleting one here would break them.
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

test('CP-RF16-08: suspends by typing its slug, exports a copy and deletes it', async ({
  page,
}) => {
  const slug = `offboarding-${Date.now()}`;
  const clinic = {
    id: 9001,
    slug,
    name: 'Clínica Offboarding E2E',
    shortName: 'Offboarding',
    timeZone: 'America/Bogota',
    countryCode: 'CO',
    active: false,
    customDomain: null,
    invitationDelivered: true,
    deletedAt: null,
  };
  let deleteBody: unknown = null;
  // The key follows `sessionStorageKey`: the first label of the host, `admin` here.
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

  // The platform panel also loads per-clinic metrics (RNF08); an unstubbed call would
  // reach the real API with the fake token, get a 401 and end the injected session.
  await page.route('**/api/v1/platform/clinics/*/metrics', (route) =>
    route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }),
  );
  await page.route('**/api/v1/platform/clinics', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([clinic]) }),
  );
  await page.route(`**/api/v1/platform/clinics/${clinic.id}/staff`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
  await page.route(`**/api/v1/platform/clinics/${clinic.id}/export`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'content-disposition': `attachment; filename="clinica-${slug}.json"` },
      body: JSON.stringify({ clinic: slug }),
    }),
  );
  await page.route(`**/api/v1/platform/clinics/${clinic.id}`, (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback();
    deleteBody = route.request().postDataJSON();
    return route.fulfill({ status: 204 });
  });

  await page.goto(`${platformUrl.origin}/plataforma`);
  const card = page.locator(`[data-clinica="${slug}"]`);
  await expect(card).toBeVisible();
  await expect(card).toContainText('Inactiva');

  await page.locator(`#gestionar-${clinic.id}`).click();

  // S3: the copy leaves as `clinica-{slug}.json` before anything is deleted.
  const download = page.waitForEvent('download');
  await page.locator(`#exportar-${clinic.id}`).click();
  expect((await download).suggestedFilename()).toBe(`clinica-${slug}.json`);
  expect(deleteBody).toBeNull();

  // S2/S4: the delete is confirmed by typing the slug, and stays locked until it matches.
  await page.locator(`#eliminar-accion-${clinic.id}`).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const confirm = page.locator(`#eliminar-confirmar-${clinic.id}`);
  await expect(confirm).toBeDisabled();

  await page.locator(`#eliminar-slug-${clinic.id}`).fill(slug.slice(0, -1));
  await expect(confirm).toBeDisabled();
  await page.locator(`#eliminar-slug-${clinic.id}`).fill(slug);
  await expect(confirm).toBeEnabled();

  await expectNoSeriousViolations(page, 'diálogo de eliminación de clínica');

  const deleted = page.waitForResponse(
    (response) =>
      response.request().method() === 'DELETE' &&
      response.url().endsWith(`/api/v1/platform/clinics/${clinic.id}`),
  );
  await confirm.click();
  await deleted;

  expect(deleteBody).toEqual({ confirmSlug: slug });
  await expect(page.locator('[data-clinica="' + slug + '"]')).toContainText('Eliminada');
  await expect(page.locator('body')).toContainText('Clínica eliminada.');
  await expect(page.locator(`#gestionar-${clinic.id}`)).toHaveCount(0);
});
