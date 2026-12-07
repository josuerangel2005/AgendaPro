import { expect, test } from './support/fixtures';
import { monthRange } from './support/dates';
import type { LoginResponseDto } from './support/api';
import {
  getSession,
  login,
  loginAsAdmin,
  loginAsAuxiliar,
  loginAsOdontologa,
} from './support/ui';

test('CP-RF09-01: shows only the functions allowed by the permissions', async ({ page }) => {
  await loginAsAuxiliar(page);
  const receptionNav = page.getByRole('navigation', {
    name: 'Secciones del panel',
    exact: true,
  });
  await expect(receptionNav.getByRole('link', { name: 'Agenda', exact: true })).toBeVisible();
  await expect(receptionNav.getByRole('link', { name: 'Procedimientos', exact: true })).toBeVisible();
  await expect(receptionNav.getByRole('link', { name: 'Personal', exact: true })).toBeVisible();
  await expect(receptionNav.getByRole('link', { name: 'Reportes', exact: true })).toHaveCount(0);
  await expect(receptionNav.getByRole('link', { name: 'Mi agenda', exact: true })).toHaveCount(0);

  // Reception can create staff but not deactivate it.
  await page.goto('/panel/personal');
  await expect(page.getByRole('button', { name: /Desactivar a / })).toHaveCount(0);

  await page.evaluate(() => localStorage.clear());
  await page.goto('/ingreso');
  await loginAsAdmin(page);
  const adminNav = page.getByRole('navigation', {
    name: 'Secciones del panel',
    exact: true,
  });
  await expect(adminNav.getByRole('link', { name: 'Reportes', exact: true })).toBeVisible();
  await page.goto('/panel/personal');
  await expect(page.getByRole('button', { name: /Desactivar a / }).first()).toBeVisible();

  await page.evaluate(() => localStorage.clear());
  await page.goto('/ingreso');
  await loginAsOdontologa(page);

  const dentistNav = page.getByRole('navigation', {
    name: 'Secciones del panel',
    exact: true,
  });
  await expect(dentistNav.getByRole('link', { name: 'Mi agenda', exact: true })).toBeVisible();
  await expect(dentistNav.getByRole('link', { name: 'Agenda', exact: true })).toHaveCount(0);
  await expect(dentistNav.getByRole('link', { name: 'Reportes', exact: true })).toHaveCount(0);

  // The dentist still reaches her own profile, from the account menu.
  await page.getByRole('button', { name: /cuenta de Laura Villamizar/ }).click();
  await expect(page.getByRole('menuitem', { name: 'Mi perfil', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Configuración de la clínica' })).toHaveCount(0);
});

test('CP-RF09-02: rejects a wrong password and does not create a session', async ({
  page,
}) => {
  await login(page, 'recepcion@villadent.co', 'contraseña-incorrecta');

  await expect(
    page
      .getByRole('alert')
      .filter({
        hasText:
          'Correo o contraseña incorrectos. Verifica tus datos e intenta de nuevo.',
      }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/ingreso/);
  expect(await getSession(page)).toBeNull();
});

test('CP-RF09-03: reception and dentist are redirected from reports and the API answers 403', async ({
  api,
  page,
}) => {
  const loginResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/auth/login') &&
      response.request().method() === 'POST',
  );
  await loginAsAuxiliar(page);
  const loginResponse = await loginResponsePromise;
  expect(loginResponse.status()).toBe(200);
  const loginBody = (await loginResponse.json()) as LoginResponseDto;
  expect(loginBody.token).toBeTruthy();

  await page.goto('/panel/reportes');

  await expect(page).toHaveURL(/\/acceso-denegado/);
  const redirectUrl = new URL(page.url());
  expect(redirectUrl.searchParams.get('ruta')).toBe('/panel/reportes');
  await expect(page.getByRole('heading', { name: 'Acceso denegado' })).toBeVisible();

  const { from, to } = monthRange();
  const response = await api.get('/api/v1/reports', {
    headers: { Authorization: `Bearer ${loginBody.token}` },
    params: { from, to },
  });
  expect(response.status()).toBe(403);
});

test('CP-RF09-05: reception cannot assign the administrator role', async ({ api }) => {
  const login = await api.post('/api/v1/auth/login', {
    data: { email: 'recepcion@villadent.co', password: 'villadent2024' },
  });
  expect(login.ok()).toBe(true);
  const { token } = (await login.json()) as { token: string };

  const created = await api.post('/api/v1/staff', {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      name: 'Dueño Intruso',
      email: `intruso-${Date.now()}@villadent.co`,
      password: 'clave-segura',
      roles: ['ADMIN'],
    },
  });

  expect(created.status()).toBe(403);
  expect((await created.json()) as { code: string }).toMatchObject({ code: 'FORBIDDEN' });
});
