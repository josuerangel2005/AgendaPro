import { type Page } from '@playwright/test';

import {
  bookPublic,
  findSlot,
  issueManageLink,
  uniqueName,
  uniquePhone,
} from './support/api';
import { expect, test } from './support/fixtures';
import { CLINIC_A_ORIGIN } from './support/hosts';
import {
  loginAsAdmin,
  loginAsAuxiliar,
  loginAsOdontologa,
  selectSlotInPicker,
  verifyPublicPhone,
} from './support/ui';

/**
 * CP-RNF01-02 — cross-browser and cross-resolution compatibility.
 *
 * Runs in every configured project (Chromium, Firefox and WebKit at desktop
 * 1366×768 and mobile 360×640). Each run completes the public booking flow and
 * the staff sign-in, then asserts the page never overflows horizontally and the
 * main controls are visible and enabled.
 */
async function expectNoHorizontalOverflow(page: Page, context: string): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));

  expect(
    scrollWidth,
    `${context}: desbordamiento horizontal (scrollWidth ${scrollWidth} > innerWidth ${innerWidth})`,
  ).toBeLessThanOrEqual(innerWidth);
}

test('CP-RNF01-02: el agendamiento y el ingreso del personal funcionan sin desbordamiento', async ({
  page,
  api,
}) => {
  const target = await findSlot(api);
  const patient = { name: uniqueName('Paciente RNF01'), phone: uniquePhone() };

  // Landing pública.
  await page.goto('/');
  await expect(page.locator('footer')).toBeVisible();
  await expectNoHorizontalOverflow(page, 'landing pública');

  // Paso 1: elegir horario.
  await page.goto('/agendar');
  await expect(page.locator('ol[aria-label="Progreso"] li')).toHaveCount(3);
  const continueStep1 = page.getByRole('button', { name: 'Continuar' });
  await expect(continueStep1).toBeVisible();
  await expectNoHorizontalOverflow(page, 'agendamiento paso 1');

  await selectSlotInPicker(page, target);
  // Only after choosing a slot is the step-1 button operable (before that it is aria-disabled).
  await expect(continueStep1).toBeEnabled();
  await expectNoHorizontalOverflow(page, 'agendamiento paso 1 con selección');
  await continueStep1.click();

  // Paso 2: datos del paciente.
  await expect(page.getByRole('heading', { name: 'Tus datos' })).toBeVisible();
  const nameField = page.locator('#pac-nombre');
  const phoneField = page.locator('#pac-telefono');
  await expect(nameField).toBeVisible();
  await expect(nameField).toBeEnabled();
  await expect(phoneField).toBeVisible();
  await expect(phoneField).toBeEnabled();
  await expectNoHorizontalOverflow(page, 'agendamiento paso 2');

  await nameField.fill(patient.name);
  await phoneField.fill(patient.phone);
  await page.getByRole('button', { name: 'Continuar' }).click();

  // Paso 3: pedir el código de WhatsApp y confirmar.
  await expect(page.getByRole('heading', { name: 'Confirma tu cita' })).toBeVisible();
  const verify = page.getByRole('button', { name: 'Verificar por WhatsApp' });
  await expect(verify).toBeVisible();
  await expect(verify).toBeEnabled();
  await expectNoHorizontalOverflow(page, 'agendamiento paso 3');

  await verifyPublicPhone(page, api, patient.phone);
  const confirm = page.getByRole('button', { name: 'Confirmar cita' });
  await expect(confirm).toBeVisible();
  await expect(confirm).toBeEnabled();
  await expectNoHorizontalOverflow(page, 'agendamiento paso 3 con código');
  await confirm.click();

  await expect(page.getByRole('heading', { name: '¡Tu cita quedó agendada!' })).toBeVisible();
  await expectNoHorizontalOverflow(page, 'agendamiento confirmado');

  // Ingreso del personal.
  await page.goto('/ingreso');
  await expect(page.getByRole('heading', { name: 'Ingreso del personal' })).toBeVisible();
  await expect(page.getByLabel('Correo electrónico')).toBeVisible();
  await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible();
  const signIn = page.getByRole('button', { name: 'Ingresar' });
  await expect(signIn).toBeVisible();
  await expect(signIn).toBeEnabled();
  await expectNoHorizontalOverflow(page, 'ingreso del personal');

  await loginAsAuxiliar(page);
  await expect(page.getByRole('group', { name: 'Filtrar por odontólogo' })).toBeVisible();
  await expectNoHorizontalOverflow(page, 'panel de agenda');
});

/**
 * The same case, completed per view: every public screen and every staff panel
 * screen is visited once and asserted not to overflow the viewport. The booking
 * flow above already covers the screens it walks through; this pair closes the
 * ones it never opens, so a single regressed container fails here by name.
 */
test('CP-RNF01-02: cada vista pública y de gestión no desborda', async ({ page, api }) => {
  await page.goto('/');
  await expect(page.locator('footer')).toBeVisible();
  await expectNoHorizontalOverflow(page, 'landing pública');

  // La portada de la clínica: carrusel, paso 1 y encabezado en una fila en móvil.
  await page.goto(`${CLINIC_A_ORIGIN}/`);
  await expect(
    page.getByRole('heading', { name: 'Reserva tu cita en pocos pasos' }),
  ).toBeVisible();
  await expectNoHorizontalOverflow(page, 'portada de la clínica');

  await page.goto('/agendar');
  await expect(page.getByRole('heading', { name: 'Elige tu horario' })).toBeVisible();
  await expectNoHorizontalOverflow(page, 'agendamiento');

  const target = await findSlot(api);
  const patient = { name: uniqueName('Paciente RNF01 vistas'), phone: uniquePhone() };
  const appointment = await bookPublic(api, target, patient);
  const link = await issueManageLink(api, appointment.id);
  await page.goto(`/cita/${encodeURIComponent(link.token)}`);
  await expect(page.getByRole('button', { name: 'Reprogramar' })).toBeVisible();
  await expectNoHorizontalOverflow(page, 'gestión de la cita');

  await page.goto('/clinica-no-encontrada');
  await expect(page.locator('h1')).toBeVisible();
  await expectNoHorizontalOverflow(page, 'clínica no encontrada');
});

test('CP-RNF01-02: cada vista del panel no desborda', async ({ page }) => {
  // The agenda draws a "now" marker only during clinic hours, so pin the clock inside them:
  // otherwise the marker is measured only when the suite happens to run by day.
  const midday = new Date();
  midday.setHours(12, 14, 0, 0);
  await page.clock.setFixedTime(midday);
  await loginAsAdmin(page);
  for (const view of [
    ['/panel/agenda', 'Agenda'],
    ['/panel/reportes', 'Reportes'],
    ['/panel/procedimientos', 'Procedimientos'],
    ['/panel/personal', 'Personal'],
    ['/panel/configuracion', 'Configuración de la clínica'],
  ] as const) {
    const [path, heading] = view;
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
    await expectNoHorizontalOverflow(page, path);
  }

  // The denied screen is public: its role-redirect leaves it reachable from the menu.
  await page.goto('/acceso-denegado?ruta=/panel/reportes');
  await expect(page.getByRole('heading', { name: 'Acceso denegado' })).toBeVisible();
  await expectNoHorizontalOverflow(page, 'acceso denegado');

  // The dentist-only screens belong to the other role, so sign in again.
  await page.evaluate(() => localStorage.clear());
  await page.goto('/ingreso');
  await loginAsOdontologa(page);
  for (const view of [
    ['/panel/mi-agenda', 'Mi agenda'],
    ['/panel/mi-perfil', 'Mi perfil'],
  ] as const) {
    const [path, heading] = view;
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
    await expectNoHorizontalOverflow(page, path);
  }
});
