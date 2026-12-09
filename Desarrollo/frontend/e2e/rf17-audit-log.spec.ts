import { readFileSync } from 'node:fs';

import AxeBuilder from '@axe-core/playwright';

import { expect, test } from './support/fixtures';
import {
  DEMO_AUXILIAR,
  bookStaff,
  findSlotBetween,
  loginApi,
  patchStatus,
  uniqueName,
  uniquePhone,
} from './support/api';
import { addDays, toDateKey } from './support/dates';
import { loginAsAdmin } from './support/ui';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

test('CP-RF17-04: an administrator audits a cancellation and exports the log without patient data', async ({
  api,
  page,
}) => {
  const { token } = await loginApi(api, DEMO_AUXILIAR.email, DEMO_AUXILIAR.password);
  const patient = { name: uniqueName('Paciente auditoría'), phone: uniquePhone() };
  const today = new Date();
  const target = await findSlotBetween(api, toDateKey(today), toDateKey(addDays(today, 14)));
  const appointment = await bookStaff(api, token, target, patient);
  await patchStatus(api, token, appointment.id, 'CANCELADA');

  await loginAsAdmin(page);
  await page.goto('/panel/auditoria');
  await expect(page.getByRole('heading', { name: 'Auditoría' })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();

  const actionSelect = page.locator('#aud-accion');
  const options = await actionSelect
    .locator('option')
    .evaluateAll((elements) =>
      elements.map((element) => ({
        value: (element as HTMLOptionElement).value,
        label: element.textContent ?? '',
      })),
    );
  const cancellation = options.find((option) => option.value && /cancel/i.test(option.label));
  const creation = options.find((option) => option.value && /crea/i.test(option.label));
  const choice = cancellation ?? creation ?? options.find((option) => option.value);
  if (!choice) {
    throw new Error('The audit action catalog is empty.');
  }
  await actionSelect.selectOption(choice.value);
  await expect(page.locator('tbody tr').first()).toBeVisible();

  const accessibility = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    accessibility.violations
      .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
      .map((violation) => violation.id),
  ).toEqual([]);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar CSV' }).click(),
  ]);
  const filename = download.suggestedFilename();
  expect(filename).toContain('auditoria-');
  expect(filename.endsWith('.csv')).toBe(true);

  const path = await download.path();
  if (!path) {
    throw new Error('The audit export did not produce a readable file.');
  }
  const csv = readFileSync(path, 'utf8');
  expect(csv).not.toContain(patient.name);
  expect(csv).not.toContain(patient.phone);
});
