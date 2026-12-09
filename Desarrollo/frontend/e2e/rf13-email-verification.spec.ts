import { randomUUID } from 'node:crypto';
import { test, expect } from './support/fixtures';
import { CLINIC_A_ORIGIN, CLINIC_A_SLUG } from './support/hosts';
import { linkFromMailbox } from './support/mailpit';

/**
 * CP-RF13-09, CP-RF13-10 and CP-RF13-12: a new account is born pending, the sign-in says
 * so, and the link delivered by the confirmation mail is the only way in.
 */
test('CP-RF13-09/10: staff confirm their email from the link delivered by mail', async ({
  page,
  api,
  request,
}) => {
  const email = `verificacion-${randomUUID()}@example.test`;
  const password = 'original-test-password';
  const scope = { 'X-Clinic-Slug': CLINIC_A_SLUG };

  const admin = await api.post('/api/v1/auth/login', {
    headers: scope,
    data: { email: 'ana@villadent.co', password: 'villadent2024' },
  });
  expect(admin.ok()).toBe(true);
  const { token } = await admin.json() as { token: string };
  const created = await api.post('/api/v1/staff', {
    headers: { ...scope, Authorization: `Bearer ${token}` },
    data: { name: 'Auxiliar Verificación', email, role: 'AUXILIAR', password },
  });
  expect(created.status()).toBe(201);
  expect((await created.json() as { emailVerified: boolean }).emailVerified).toBe(false);

  const blocked = await api.post('/api/v1/auth/login', {
    headers: scope,
    data: { email, password },
  });
  expect(blocked.status()).toBe(403);
  expect((await blocked.json() as { code: string }).code).toBe('EMAIL_NOT_VERIFIED');

  await page.goto(`${CLINIC_A_ORIGIN}/ingreso`);
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Debes verificar tu correo antes de ingresar.',
  );

  // CP-RF13-12: the panel offers the resend for the pending account.
  await page.goto(`${CLINIC_A_ORIGIN}/ingreso`);
  await page.getByLabel('Correo electrónico').fill('ana@villadent.co');
  await page.getByLabel('Contraseña', { exact: true }).fill('villadent2024');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/panel\/agenda$/);
  await page.goto(`${CLINIC_A_ORIGIN}/panel/personal`);
  const resend = page.getByRole('button', { name: 'Reenviar verificación a Auxiliar Verificación' });
  await expect(resend).toBeVisible();
  await resend.click();
  await expect(
    page.getByRole('status').filter({ hasText: `Reenviamos la verificación a ${email}.` }),
  ).toBeVisible();

  const link = await linkFromMailbox(request, email, 'Verifica tu correo', '/verificar-correo');
  await page.goto(link.href);
  await expect(page.getByRole('heading', { name: '¡Correo verificado!' })).toBeVisible();

  await page.getByRole('link', { name: 'Ingresar' }).click();
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/panel\/agenda$/);
});
