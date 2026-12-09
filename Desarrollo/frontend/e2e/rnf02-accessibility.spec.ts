import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';

import {
  bookPublic,
  findSlot,
  issueManageLink,
  sendInboundMessage,
  uniqueName,
  uniquePhone,
} from './support/api';
import { expect, test } from './support/fixtures';
import { loginAsAdmin, loginAsAuxiliar, selectSlotInPicker } from './support/ui';

/**
 * CP-RNF02-02 — accessibility of the public flow and the staff sign-in.
 *
 * Uses axe-core with the WCAG 2.0/2.1/2.2 A and AA rule sets and fails on any
 * `serious` or `critical` violation. It also completes one appointment with the
 * keyboard only and asserts the focus indicator stays visible on the chosen
 * time slot and on each step's main control.
 */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

interface ActiveControl {
  id: string;
  role: string | null;
  label: string | null;
  text: string;
  groupLabel: string | null;
}

async function activeControl(page: Page): Promise<ActiveControl> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return {
      id: el?.id ?? '',
      role: el?.getAttribute('role') ?? (el?.tagName === 'BUTTON' ? 'button' : el?.tagName === 'A' ? 'link' : null),
      label: el?.getAttribute('aria-label'),
      text: (el?.textContent ?? '').trim(),
      groupLabel: el?.closest('[role="radiogroup"]')?.getAttribute('aria-label') ?? null,
    };
  });
}

async function tabUntil(
  page: Page,
  predicate: (control: ActiveControl) => boolean,
  description: string,
  maxTabs = 160,
): Promise<void> {
  for (let i = 0; i < maxTabs; i += 1) {
    if (predicate(await activeControl(page))) {
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`No se alcanzó con el teclado: ${description}`);
}

async function expectFocusVisible(page: Page, context: string): Promise<void> {
  const styles = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return null;
    const computed = window.getComputedStyle(el);
    return {
      tag: el.tagName,
      matchesFocusVisible: el.matches(':focus-visible'),
      outlineStyle: computed.outlineStyle,
      outlineWidth: computed.outlineWidth,
      outlineColor: computed.outlineColor,
      boxShadow: computed.boxShadow,
    };
  });

  expect(styles, `${context}: no hay elemento enfocado`).not.toBeNull();

  const hasOutline =
    styles!.outlineStyle !== 'none' &&
    styles!.outlineStyle !== 'hidden' &&
    Number.parseFloat(styles!.outlineWidth) > 0 &&
    styles!.outlineColor !== 'transparent' &&
    styles!.outlineColor !== 'rgba(0, 0, 0, 0)';
  const hasShadow = styles!.boxShadow !== 'none' && styles!.boxShadow.trim() !== '';

  expect(
    styles!.matchesFocusVisible && (hasOutline || hasShadow),
    `${context}: el foco no es visible (matches :focus-visible=${styles!.matchesFocusVisible}, outline=${styles!.outlineStyle} ${styles!.outlineWidth} ${styles!.outlineColor}, box-shadow=${styles!.boxShadow})`,
  ).toBe(true);
}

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

test('CP-RNF02-02: la landing pública no tiene violaciones graves de accesibilidad', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('footer')).toBeVisible();
  await expectNoSeriousViolations(page, 'landing pública');
});

test('CP-RNF02-02: cada paso del agendamiento público pasa axe', async ({ page, api }) => {
  const target = await findSlot(api);

  await page.goto('/agendar');
  await expect(page.getByRole('heading', { name: 'Elige tu horario' })).toBeVisible();
  await expectNoSeriousViolations(page, 'agendamiento paso 1');

  await selectSlotInPicker(page, target);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Tus datos' })).toBeVisible();
  await expectNoSeriousViolations(page, 'agendamiento paso 2');

  await page.locator('#pac-nombre').fill(uniqueName('Paciente RNF02'));
  await page.locator('#pac-telefono').fill(uniquePhone());
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Confirma tu cita' })).toBeVisible();
  await expectNoSeriousViolations(page, 'agendamiento paso 3');
});

test('CP-RNF02-02: la página de gestión por enlace pasa axe', async ({ page, api }) => {
  const target = await findSlot(api);
  const patient = { name: uniqueName('Paciente RNF02'), phone: uniquePhone() };
  const appointment = await bookPublic(api, target, patient);
  const link = await issueManageLink(api, appointment.id);

  await page.goto(`/cita/${encodeURIComponent(link.token)}`);
  await expect(page.getByRole('button', { name: 'Reprogramar' })).toBeVisible();
  await expectNoSeriousViolations(page, 'gestión de la cita');
});

test('CP-RNF02-02: el ingreso del personal pasa axe', async ({ page }) => {
  await page.goto('/ingreso');
  await expect(page.getByRole('heading', { name: 'Ingreso del personal' })).toBeVisible();
  await expectNoSeriousViolations(page, 'ingreso del personal');
});

test('CP-RNF02-02: una cita se agenda solo con el teclado y el foco es visible', async ({
  page,
  api,
}) => {
  await page.goto('/agendar');
  await expect(page.getByRole('heading', { name: 'Elige tu horario' })).toBeVisible();

  // Procedimiento: the dropdown is reached with Tab and changed with the arrow keys.
  await tabUntil(
    page,
    (control) => control.id === 'sp-proc-select',
    'selector de procedimiento',
  );
  await expectFocusVisible(page, 'procedimiento');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#sp-proc-select')).not.toHaveValue('');

  // Odontólogo: la lista solo aparece después de elegir el procedimiento.
  await tabUntil(
    page,
    (control) => control.groupLabel === 'Odontólogo' && control.role === 'radio',
    'grupo Odontólogo',
  );
  await page.keyboard.press('Space');
  await expectFocusVisible(page, 'odontólogo seleccionado');

  // Día: recorrer la semana visible y, si no alcanza, avanzar de semana con el
  // teclado. La clínica cierra los sábados y puede no tener cupos el mismo día,
  // así que la cita no puede depender del día de la semana en que corre la prueba.
  const dayRadio = (control: ActiveControl): boolean =>
    control.groupLabel === 'Día' && control.role === 'radio';
  await tabUntil(page, dayRadio, 'grupo Día');

  const slotCount = () =>
    page.locator('[role="radiogroup"][aria-label^="Horarios de la "] [role="radio"]').count();
  const waitForSlots = async (): Promise<boolean> => {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      if ((await slotCount()) > 0) return true;
      const searching = await page.getByText('Buscando horarios disponibles').count();
      if (searching === 0) return false;
      await page.waitForTimeout(150);
    }
    return false;
  };

  const firstDayLabel = async (): Promise<string> =>
    (
      (await page
        .locator('[role="radiogroup"][aria-label="Día"] [role="radio"]')
        .first()
        .textContent()) ?? ''
    ).trim();

  // The Día group uses a roving tabindex: only the tab-stop day is reachable with
  // Tab, and after an arrow-key move the focused day can still keep tabindex -1.
  // A single Shift+Tab then lands on another day radio instead of the week button,
  // so walk back (bounded) until «Semana siguiente» itself has the focus. Shifting
  // the week re-renders the day buttons, so the group is re-entered with tabUntil
  // instead of one Tab that could point at a detached node.
  const goToNextWeek = async (): Promise<void> => {
    const previousWeek = await firstDayLabel();
    let focusedWeekButton = false;
    for (let attempt = 0; attempt < 15 && !focusedWeekButton; attempt += 1) {
      await page.keyboard.press('Shift+Tab');
      const control = await activeControl(page);
      focusedWeekButton = control.role === 'button' && control.label === 'Semana siguiente';
    }
    expect(focusedWeekButton, 'botón Semana siguiente').toBe(true);
    await expectFocusVisible(page, 'botón Semana siguiente');
    await page.keyboard.press('Enter');
    await page.locator('[role="radiogroup"][aria-label="Día"]').waitFor();
    await expect
      .poll(firstDayLabel, { message: 'la semana cambió con el teclado' })
      .not.toBe(previousWeek);
    await tabUntil(page, dayRadio, 'grupo Día');
  };

  let slotsFound = false;
  for (let week = 0; week < 6 && !slotsFound; week += 1) {
    for (let day = 0; day < 7 && !slotsFound; day += 1) {
      await page.keyboard.press('Space');
      slotsFound = await waitForSlots();
      if (!slotsFound) {
        await page.keyboard.press('ArrowRight');
      }
    }
    if (!slotsFound) {
      await goToNextWeek();
    }
  }
  expect(slotsFound, 'debía haber horarios disponibles en algún día de las próximas semanas').toBe(
    true,
  );

  // Horario: elegir el primer horario con Space y comprobar el foco visible.
  await tabUntil(
    page,
    (control) => (control.groupLabel?.startsWith('Horarios de la ') ?? false) && control.role === 'radio',
    'grupo de horarios',
  );
  await page.keyboard.press('Space');
  await expectFocusVisible(page, 'horario seleccionado');

  // Continuar paso 1.
  await tabUntil(
    page,
    (control) => control.role === 'button' && control.text === 'Continuar',
    'botón Continuar del paso 1',
  );
  await expectFocusVisible(page, 'botón Continuar del paso 1');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Tus datos' })).toBeVisible();

  // Datos del paciente solo con el teclado.
  await tabUntil(page, (control) => control.id === 'pac-nombre', 'campo nombre');
  await expectFocusVisible(page, 'campo nombre');
  await page.keyboard.type(uniqueName('Paciente RNF02'));

  const patientPhone = uniquePhone();
  await tabUntil(page, (control) => control.id === 'pac-telefono', 'campo teléfono');
  await expectFocusVisible(page, 'campo teléfono');
  await page.keyboard.type(patientPhone);

  await tabUntil(
    page,
    (control) => control.role === 'button' && control.text === 'Continuar',
    'botón Continuar del paso 2',
  );
  await expectFocusVisible(page, 'botón Continuar del paso 2');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Confirma tu cita' })).toBeVisible();

  // Verificación por WhatsApp: se inicia con el teclado y el mensaje del paciente se simula.
  await page.evaluate(() => {
    window.open = () => null;
  });
  await tabUntil(
    page,
    (control) => control.role === 'button' && control.text === 'Verificar por WhatsApp',
    'botón Verificar por WhatsApp',
  );
  await expectFocusVisible(page, 'botón Verificar por WhatsApp');
  const started = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.url().endsWith('/api/v1/public/phone-verifications'),
  );
  await page.keyboard.press('Enter');
  const startResponse = await started;
  expect(startResponse.status()).toBe(201);
  const { code } = (await startResponse.json()) as { code: string };
  await sendInboundMessage(api, patientPhone, `Mi código de verificación Villadent es ${code}`);
  await expect(page.getByText('Número verificado')).toBeVisible();

  await tabUntil(page, (control) => control.id === 'booking-consent', 'casilla de autorización');
  await expectFocusVisible(page, 'casilla de autorización');
  await page.keyboard.press('Space');
  await expect(page.locator('#booking-consent')).toBeChecked();

  // Confirmar cita.
  await tabUntil(
    page,
    (control) => control.role === 'button' && control.text === 'Confirmar cita',
    'botón Confirmar cita',
  );
  await expectFocusVisible(page, 'botón Confirmar cita');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: '¡Tu cita quedó agendada!' })).toBeVisible();
});

/**
 * The audit of task 11 covers the two administrative catalogues. Their component
 * specs guard behaviour; axe guards the rendered result over the screens a real
 * auxiliary opens.
 */
test('CP-RNF02-02: las pantallas de Procedimientos y Personal pasan axe', async ({ page }) => {
  await loginAsAuxiliar(page);
  for (const view of [
    ['/panel/procedimientos', 'Procedimientos'],
    ['/panel/personal', 'Personal'],
  ] as const) {
    const [path, heading] = view;
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
    // The list mounts a loading status while the catalogue arrives; axe should judge
    // the settled screen, not the placeholder.
    await expect(page.getByRole('status').filter({ hasText: 'Cargando' })).toHaveCount(0);
    await expectNoSeriousViolations(page, path);
  }
});

test('CP-RNF02-02: el alta de personal con cargo y atención pasa axe', async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto('/panel/personal');
  await page.getByRole('button', { name: 'Agregar' }).click();
  await expect(page.getByRole('listbox')).toBeVisible();
  // The role filter also exposes `option`s now that it sits inline from lg, so the
  // assertions stay scoped to the form's own list.
  const roles = page.getByTestId('staff-roles');
  await expect(roles.getByRole('option', { name: 'Administrador' })).toBeVisible();
  await expect(roles.getByRole('option', { name: 'Auxiliar administrativa' })).toBeVisible();
  await expect(roles.getByRole('option', { name: 'Odontólogo' })).toBeVisible();
  await expectNoSeriousViolations(page, 'alta de personal');
});
