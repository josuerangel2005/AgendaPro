import { expect, test } from './support/fixtures';
import { bookPublic, findSlot, issueManageLink, uniqueName, uniquePhone } from './support/api';
import { selectSlotInPicker, sendPublicPhoneCode } from './support/ui';

test('CP-RF16-01: public booking requires consent before confirming', async ({ api, page }) => {
  const target = await findSlot(api);
  const patient = { name: uniqueName('Paciente RF16'), phone: uniquePhone() };

  await page.goto('/agendar');
  await selectSlotInPicker(page, target);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.locator('#pac-nombre').fill(patient.name);
  await page.locator('#pac-telefono').fill(patient.phone);
  await page.getByRole('button', { name: 'Continuar' }).click();

  await expect(page.getByRole('heading', { name: 'Confirma tu cita' })).toBeVisible();
  await sendPublicPhoneCode(page, api, patient.phone);

  await page.getByRole('button', { name: 'Confirmar cita' }).click();
  await expect(
    page.getByText('Debes autorizar el tratamiento de tus datos para agendar la cita.'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: '¡Tu cita quedó agendada!' })).toHaveCount(0);

  await page.getByLabel(/Autorizo el tratamiento de mis datos personales/).check();
  await page.getByRole('button', { name: 'Confirmar cita' }).click();
  await expect(page.getByRole('heading', { name: '¡Tu cita quedó agendada!' })).toBeVisible();
});

test('CP-RF16-03: the booking consent links to the public privacy policy', async ({ api, page }) => {
  const target = await findSlot(api);

  await page.goto('/agendar');
  await selectSlotInPicker(page, target);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.locator('#pac-nombre').fill(uniqueName('Paciente RF16'));
  await page.locator('#pac-telefono').fill(uniquePhone());
  await page.getByRole('button', { name: 'Continuar' }).click();

  await page.getByRole('link', { name: /política de privacidad/i }).click();
  await expect(page).toHaveURL(/\/privacidad$/);
  await expect(page.getByRole('heading', { name: 'Política de privacidad' })).toBeVisible();

  const response = await api.get('/api/v1/public/clinic');
  expect(response.status()).toBe(200);
  const clinic = (await response.json()) as { privacyPolicy?: string | null };
  const policy = (clinic.privacyPolicy ?? '').trim();
  expect(policy.length).toBeGreaterThan(0);
  const firstParagraph = policy.split(/\n\s*\n/)[0]?.trim() ?? policy;
  await expect(page.locator('article')).toContainText(firstParagraph);
});

test('CP-RF16-04: the patient deletes their data from the manage link', async ({ api, page }) => {
  const target = await findSlot(api);
  const patient = {
    name: uniqueName('Paciente RF16'),
    phone: uniquePhone(),
  };
  const appointment = await bookPublic(api, target, patient);
  const manage = await issueManageLink(api, appointment.id);

  await page.goto(`/cita/${encodeURIComponent(manage.token)}`);
  await expect(page.getByRole('heading', { name: 'Hola, Paciente' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar asistencia' })).toBeVisible();

  await page.getByRole('button', { name: 'Eliminar mis datos', exact: true }).click();
  await expect(page.getByText('¿Seguro que deseas eliminar tus datos?')).toBeVisible();
  await page.getByRole('button', { name: 'No, conservar mis datos' }).click();
  await expect(page.getByRole('button', { name: 'Confirmar asistencia' })).toBeVisible();
  await expect(page.getByText('Tus datos fueron eliminados.')).toHaveCount(0);

  await page.getByRole('button', { name: 'Eliminar mis datos', exact: true }).click();
  await page.getByRole('button', { name: 'Sí, eliminar mis datos' }).click();
  await expect(page.getByRole('heading', { name: 'Tus datos fueron eliminados.', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar asistencia' })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'No encontramos esta cita' })).toBeVisible();
  await expect(page.getByText(/El enlace no corresponde a una cita activa/)).toBeVisible();
});
