import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { sendInboundMessage, type DentistDto, type ProcedureDto, type SlotTarget } from './api';
import {
  MONTH_NAMES,
  dayDiff,
  formatLongDate,
  formatTimeLabel,
  fromDateKey,
  toDateKey,
} from './dates';

type Scope = Page | Locator;

/** Absolute URL when the spec works on a clinic host, the suite's own origin otherwise. */
function pathOn(origin: string | undefined, path: string): string {
  return origin ? `${origin}${path}` : path;
}

export async function login(
  page: Page,
  email: string,
  password: string,
  origin?: string,
): Promise<void> {
  await page.goto(pathOn(origin, '/ingreso'));
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

export async function loginAsAuxiliar(page: Page, origin?: string): Promise<void> {
  await login(page, 'recepcion@villadent.co', 'villadent2024', origin);
  await expect(page).toHaveURL(/\/panel\/agenda/);
}

export async function loginAsAdmin(page: Page, origin?: string): Promise<void> {
  await login(page, 'ana@villadent.co', 'villadent2024', origin);
  await expect(page).toHaveURL(/\/panel\/agenda/);
}

export async function loginAsOdontologa(page: Page, origin?: string): Promise<void> {
  await login(page, 'laura@villadent.co', 'villadent2024', origin);
  await expect(page).toHaveURL(/\/panel\/mi-agenda/);
}

export async function getSession(
  page: Page,
): Promise<{ token: string; role: string; name: string } | null> {
  // E2E runs on bare `localhost`, which names no clinic, so the app stores the session
  // under the `default` slug (S5).
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as { token: string; role: string; name: string }) : null;
  }, 'agendapro-session:default');
}

export async function openAgendaAtDate(
  page: Page,
  dateKey: string,
  origin?: string,
): Promise<void> {
  await page.goto(pathOn(origin, '/panel/agenda'));
  const difference = dayDiff(new Date(), fromDateKey(dateKey));
  const direction = difference >= 0 ? 'Día siguiente' : 'Día anterior';
  for (let step = 0; step < Math.abs(difference); step += 1) {
    await page.getByRole('button', { name: direction }).click();
  }
  await expect(page.locator('app-date-nav')).toContainText(formatLongDate(fromDateKey(dateKey)));
}

export async function selectDentistFilter(page: Page, dentistName: string): Promise<void> {
  // The v5 agenda filters by dentist with one button per name inside a labelled group.
  await page
    .getByRole('group', { name: 'Filtrar por odontólogo' })
    .getByRole('button', { name: dentistName, exact: true })
    .click();
}

export async function openNewAppointmentPanel(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Nueva cita', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function selectDentistInPicker(
  scope: Scope,
  dentist: DentistDto,
): Promise<void> {
  const compact = scope.locator('#sp-dentista-select');
  const radios = scope.getByRole('radiogroup', { name: 'Odontólogo' });
  // Wait for whichever control this layout renders: a select when compact, radios otherwise.
  await expect(compact.or(radios)).toBeVisible();
  if (await compact.isVisible()) {
    await compact.selectOption(String(dentist.id));
    return;
  }

  await radios
    .getByRole('radio', { name: new RegExp(escapeRegExp(dentist.name)) })
    .click();
}

export async function selectProcedureInPicker(
  scope: Scope,
  procedure: ProcedureDto,
): Promise<void> {
  const select = scope.locator('#sp-proc-select');
  const radios = scope.getByRole('radiogroup', { name: 'Procedimiento' });
  // Wait for whichever control this layout renders: a select on /agendar, radio
  // buttons on the landing showcase.
  await expect(select.or(radios)).toBeVisible();
  if (await select.isVisible()) {
    await select.selectOption(String(procedure.id));
    return;
  }
  await radios
    .getByRole('radio', { name: new RegExp(`^${escapeRegExp(procedure.name)}`) })
    .click();
}

/** `findSlot` searches four weeks ahead; eight leaves headroom without hiding a wrong walk. */
const MAX_WEEK_HOPS = 8;

/** The strip label, e.g. «23 - 29 de noviembre de 2026». */
const WEEK_RANGE = /^(\d{1,2}) - (\d{1,2}) de ([a-z]+) de (\d{4})$/;

/** Monday and Sunday of the week the picker is showing, read from the label it prints. */
export function displayedWeek(range: string): { start: string; end: string } {
  const match = WEEK_RANGE.exec(range.trim());
  if (!match) {
    throw new Error(`The day picker prints no week range, it shows "${range}"`);
  }
  const [, first, last, monthName, year] = match;
  const endMonth = MONTH_NAMES.indexOf(monthName.toLowerCase());
  if (endMonth < 0) {
    throw new Error(`The day picker names a month no calendar has: "${monthName}"`);
  }
  const endYear = Number(year);
  // A week that crosses a month boundary starts in the previous one: «30 - 5 de diciembre».
  const crossesMonth = Number(first) > Number(last);
  const startMonth = crossesMonth ? (endMonth + 11) % 12 : endMonth;
  const startYear = crossesMonth && endMonth === 0 ? endYear - 1 : endYear;
  return {
    start: toDateKey(new Date(startYear, startMonth, Number(first))),
    end: toDateKey(new Date(endYear, endMonth, Number(last))),
  };
}

/**
 * Picks `dateKey` in the day strip, walking week by week from the week the picker is
 * actually showing. The picker never says which week that is in advance — it opens on the
 * week of its own selection, today when the visitor has not picked a day yet — so the walk
 * reads the range it prints rather than trusting an offset computed from the caller's date.
 */
export async function selectDayInPicker(scope: Scope, dateKey: string): Promise<void> {
  const target = fromDateKey(dateKey);
  const dayButton = scope
    .getByRole('radiogroup', { name: 'Día' })
    .getByRole('radio', {
      // Every day radio is named with its full date (`miércoles 9 de diciembre de 2026`),
      // followed by `, hoy` for today and `: …` for a closed or past day.
      name: new RegExp(`^${escapeRegExp(formatLongDate(target))}(?:,|:|$)`),
    });

  for (let hop = 0; hop <= MAX_WEEK_HOPS; hop += 1) {
    if ((await dayButton.count()) > 0) {
      await dayButton.click();
      await expect(dayButton).toHaveAttribute('aria-checked', 'true');
      return;
    }
    const shown = displayedWeek(await weekRangeLabel(scope).innerText());
    await shiftWeek(scope, dateKey < shown.start ? 'Semana anterior' : 'Semana siguiente');
  }

  throw new Error(`The day picker never showed ${dateKey}`);
}

/** The label between the two week arrows of the picker. */
function weekRangeLabel(scope: Scope): Locator {
  return scope
    .getByRole('button', { name: 'Semana anterior' })
    .locator('xpath=following-sibling::span[1]');
}

/**
 * Clicks a week arrow and waits for the strip to show the week it leads to. The render
 * lands after the click returns, so reading the strip in the same tick still reports the
 * week the arrow moved away from.
 */
async function shiftWeek(scope: Scope, direction: string): Promise<void> {
  const label = weekRangeLabel(scope);
  const before = await label.innerText();
  await scope.getByRole('button', { name: direction }).click();
  await expect(label).not.toHaveText(before);
}

export async function selectTimeInPicker(scope: Scope, time: string): Promise<void> {
  const timeButton = scope.getByRole('radio', {
    name: formatTimeLabel(time),
    exact: true,
  });
  await timeButton.click();
  await expect(timeButton).toHaveAttribute('aria-checked', 'true');
}

export async function selectSlotCriteria(scope: Scope, target: SlotTarget): Promise<void> {
  // The procedure decides which dentists can take the appointment, so the picker asks for
  // it first and only then renders the dentist list.
  await selectProcedureInPicker(scope, target.procedure);
  await selectDentistInPicker(scope, target.dentist);
  await selectDayInPicker(scope, target.date);
}

export async function selectSlotInPicker(scope: Scope, target: SlotTarget): Promise<void> {
  await selectSlotCriteria(scope, target);
  await selectTimeInPicker(scope, target.time);
}

export function agendaAppointment(
  page: Page,
  dentistName: string,
  patientName: string,
): Locator {
  // The agenda opens either on the compact table, where a dentist's blocks live in
  // `Citas de <dentist> a las <hour>` groups, or on the v5 day board, where each dentist
  // is one column named `Citas de <dentist>`. Match the group of whichever view is on screen.
  const dentist = escapeRegExp(dentistName);
  return page
    .getByRole('group', {
      name: new RegExp(`(?:Agenda de ${dentist}$|Citas de ${dentist}(?: a las |$))`),
    })
    .getByRole('button', { name: new RegExp(escapeRegExp(patientName)) });
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Starts the WhatsApp verification from step 3, simulates the patient's WhatsApp message with
 * the code the start response returned and waits for «Número verificado». The popup is stubbed
 * so the external wa.me page never loads. Leaves the flow ready to press «Confirmar cita».
 */
/** Sends the WhatsApp code for the phone; the booking flow then reacts on its own. */
export async function sendPublicPhoneCode(
  page: Page,
  api: APIRequestContext,
  phone: string,
): Promise<void> {
  await page.evaluate(() => {
    window.open = () => null;
  });
  const started = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.url().endsWith('/api/v1/public/phone-verifications'),
  );
  await page.getByRole('button', { name: 'Verificar por WhatsApp' }).click();
  const response = await started;
  expect(response.status()).toBe(201);
  const { code } = (await response.json()) as { code: string };
  await sendInboundMessage(api, phone, `Mi código de verificación Villadent es ${code}`);
}

export async function acceptPublicConsent(page: Page): Promise<void> {
  await page.getByLabel(/Autorizo el tratamiento de mis datos personales/).check();
}

export async function verifyPublicPhone(
  page: Page,
  api: APIRequestContext,
  phone: string,
): Promise<void> {
  await sendPublicPhoneCode(page, api, phone);
  await acceptPublicConsent(page);
  await expect(page.getByText('Número verificado')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar cita' })).toBeEnabled();
}
