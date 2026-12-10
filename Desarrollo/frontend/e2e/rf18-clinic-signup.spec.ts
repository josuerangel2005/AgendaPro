import { randomUUID } from 'node:crypto';
import { test, expect } from './support/fixtures';
import { BASE_URL, clinicOrigin } from './support/hosts';
import { linkFromMailbox } from './support/mailpit';
import { login } from './support/ui';

/**
 * CP-RF18-05: a clinic registers itself from the product site, confirms the email that
 * the platform sends, signs in on its own subdomain and reaches the «Primeros pasos»
 * checklist from the header indicator. The backend's own integration tests cover the
 * rules behind each step; this case proves the public path a real clinic walks.
 */
test('CP-RF18-05: a clinic signs up, confirms its email and reaches the onboarding checklist', async ({
  page,
  request,
}) => {
  const id = randomUUID().slice(0, 8);
  const slug = `e2e-${id}`;
  const host = `${slug}.localhost`;
  const origin = clinicOrigin(host);
  const email = `signup-${id}@example.test`;
  const password = 'signup-test-password';
  const clinicName = `Clínica E2E ${id}`;

  await page.goto(BASE_URL);
  await page.getByRole('link', { name: 'Registrar mi clínica' }).first().click();
  await expect(page).toHaveURL(/\/registro$/);
  await expect(page.getByRole('heading', { name: 'Registra tu clínica' })).toBeVisible();

  await page.getByLabel('Nombre de la clínica').fill(clinicName);
  await page.getByLabel('Enlace de tu clínica').fill(slug);
  await page.getByLabel('Tu nombre').fill('Administradora E2E');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('status')).toContainText(
    `Te enviamos un correo a ${email} para confirmar la cuenta.`,
  );

  const link = await linkFromMailbox(request, email, 'Confirma tu clínica en AgendaPro', '/registro/confirmar');
  const token = link.searchParams.get('token');
  expect(token).toBeTruthy();

  // The confirmation page lives on the product site, so keep the base origin and take
  // only the single-use token from the emailed link.
  await page.goto(`${BASE_URL}/registro/confirmar?token=${token}`);
  await expect(page.getByRole('heading', { name: '¡Cuenta confirmada!' })).toBeVisible();
  await page.getByRole('link', { name: 'Ingresar' }).click();

  // The button leaves the product site: the login has to be the one of the clinic the
  // token just activated, never the fallback clinic of a host that names none.
  await expect(page).toHaveURL(`${origin}/ingreso`);
  await login(page, email, password, origin);
  await expect(page).toHaveURL(/\/panel\/agenda$/);
  await expect(page.getByRole('heading', { name: 'Agenda' })).toBeVisible();

  // The checklist left the agenda: the administrator reaches it from the bell of the
  // header, which carries the number of steps still pending.
  await page.getByRole('button', { name: /Primeros pasos: \d+ pendientes/ }).click();
  const goToSettings = page.getByRole('menuitem', { name: 'Ir a la configuración' });
  await expect(goToSettings).toBeVisible();
  await goToSettings.click();

  await expect(page).toHaveURL(/\/panel\/configuracion#primeros-pasos$/);
  const checklist = page.locator('#primeros-pasos');
  await expect(checklist.getByRole('heading', { name: 'Primeros pasos' })).toBeVisible();
  await expect(checklist.locator('ul[role="list"] > li')).toHaveCount(4);
});
