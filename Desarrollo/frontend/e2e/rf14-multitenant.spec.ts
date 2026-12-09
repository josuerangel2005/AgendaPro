import { request, type Page } from '@playwright/test';
import { API_URL, expect, test } from './support/fixtures';
import { bookPublic, findSlot, uniqueName, uniquePhone } from './support/api';
import { addDaysKey, toDateKey } from './support/dates';
import {
  CLINIC_A_HOST,
  CLINIC_A_ORIGIN,
  CLINIC_A_SLUG,
  CLINIC_B_HOST,
  CLINIC_B_ORIGIN,
  CLINIC_B_SLUG,
} from './support/hosts';
import {
  agendaAppointment,
  loginAsAuxiliar,
  openAgendaAtDate,
  selectSlotInPicker,
  verifyPublicPhone,
} from './support/ui';

/** `GET /api/v1/public/clinic`, the part of the contract the case shows (S4). */
interface ClinicConfigDto {
  slug: string;
  name: string;
  shortName: string;
  branding: {
    logoUrl: string | null;
    primaryColor: string;
    siteDescription: string | null;
  };
}

/** Packaged neutral mark `shared/ui/logo.ts` paints when the clinic sets no logo (S7). */
const NEUTRAL_LOGO = 'brand/agendapro-logo.svg';

/** `#0E7490` → `rgb(14, 116, 144)`, the form `getComputedStyle` reports. */
function hexToRgb(hex: string): string {
  const digits = hex.replace('#', '');
  const channels = [0, 2, 4].map((offset) => Number.parseInt(digits.slice(offset, offset + 2), 16));
  return `rgb(${channels.join(', ')})`;
}

/** Logo the header of that site paints: the clinic's own, or the packaged neutral mark. */
function expectedLogo(config: ClinicConfigDto): string {
  return config.branding.logoUrl ?? NEUTRAL_LOGO;
}

/**
 * Accessible name of the header logo link: the clinic name plus its tagline when it has
 * one, so the name repeats every visible word (axe label-content-name-mismatch).
 */
function expectedBrandLabel(config: ClinicConfigDto): string {
  const tagline = (config.branding.siteDescription ?? '').trim();
  return `${tagline ? `${config.shortName} ${tagline}` : config.shortName}, ir al inicio`;
}

/** The branding half of the case: this host shows its own name, logo and colour. */
async function expectOwnBrand(
  page: Page,
  origin: string,
  config: ClinicConfigDto,
): Promise<void> {
  expect(new URL(page.url()).origin).toBe(origin);

  // Name: the footer carries the clinic of this host and the header names it in the
  // logo link (S7). The document title is not asserted: route titles are static and
  // overwrite the clinic one after navigation.
  await expect(page.getByRole('contentinfo')).toContainText(config.name);
  const brandLink = page.locator('header a[aria-label$="ir al inicio"]').first();
  await expect(brandLink).toHaveAccessibleName(expectedBrandLabel(config));

  // Logo: the image really loads, not just an attribute left in the DOM.
  const logo = brandLink.locator('img').first();
  await expect(logo).toHaveAttribute('src', expectedLogo(config));
  await expect
    .poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);

  // Colour: the primary action paints the clinic colour fed to `:root` (S7). The home's
  // primary action is the «Continuar» of the first booking step, which already carries the
  // clinic's `--primary` even before a slot is chosen.
  const action = page.getByRole('button', { name: 'Continuar' }).first();
  await expect(action).toBeVisible();
  await expect
    .poll(() => action.evaluate((element) => getComputedStyle(element).backgroundColor))
    .toBe(hexToRgb(config.branding.primaryColor));
}

test('CP-RF14-14: two clinics show their own brand and one agenda never leaks the other', async ({
  api,
  page,
}) => {
  test.slow();
  expect(CLINIC_A_HOST).not.toBe(CLINIC_B_HOST);

  // The second clinic speaks through its own `X-Clinic-Slug`, the header the frontend
  // of `demo.localhost` sends (S3); the `api` fixture stays on the default clinic.
  const apiB = await request.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { 'X-Clinic-Slug': CLINIC_B_SLUG },
  });

  try {
    const configA = (await (await api.get('/api/v1/public/clinic')).json()) as ClinicConfigDto;
    const configB = (await (await apiB.get('/api/v1/public/clinic')).json()) as ClinicConfigDto;

    // S13: the two clinics differ in name, logo and colour, so a mix-up is visible.
    expect(configA.slug).toBe(CLINIC_A_SLUG);
    expect(configB.slug).toBe(CLINIC_B_SLUG);
    expect(configA.name).not.toBe(configB.name);
    expect(expectedLogo(configA)).not.toBe(expectedLogo(configB));
    expect(hexToRgb(configA.branding.primaryColor)).not.toBe(
      hexToRgb(configB.branding.primaryColor),
    );

    // «Abrir los dos sitios»: each site paints its own brand and the other one's name
    // never reaches its footer.
    await page.goto(`${CLINIC_A_ORIGIN}/`);
    await expectOwnBrand(page, CLINIC_A_ORIGIN, configA);
    await expect(page.getByRole('contentinfo')).not.toContainText(configB.name);

    await page.goto(`${CLINIC_B_ORIGIN}/`);
    await expectOwnBrand(page, CLINIC_B_ORIGIN, configB);
    await expect(page.getByRole('contentinfo')).not.toContainText(configA.name);

    // «agendar una cita en B», through the public site of clinic B. Search from tomorrow
    // and walk forward to the first day both clinics open: searching from "now" can leave
    // clinic B with a late slot today while clinic A has none left on that same date.
    const tomorrow = addDaysKey(toDateKey(new Date()), 1);
    const sharedDay = await (async () => {
      let slotB = await findSlot(apiB, { fromDate: tomorrow });
      for (;;) {
        try {
          const slotA = await findSlot(api, { fromDate: slotB.date, maxDays: 1 });
          return { slotA, slotB };
        } catch (error) {
          if (!(error instanceof Error) || !error.message.startsWith('No free slot found')) {
            throw error;
          }
          // Clinic A is closed or full that day: walk B to its next open day and retry.
          slotB = await findSlot(apiB, { fromDate: addDaysKey(slotB.date, 1) });
        }
      }
    })();
    const targetB = sharedDay.slotB;
    const targetA = sharedDay.slotA;
    const patientB = { name: uniqueName('Paciente RF14 B'), phone: uniquePhone() };
    await page.goto(`${CLINIC_B_ORIGIN}/agendar`);
    await selectSlotInPicker(page, targetB);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.locator('#pac-nombre').fill(patientB.name);
    await page.locator('#pac-telefono').fill(patientB.phone);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await verifyPublicPhone(page, apiB, patientB.phone);
    await page.getByRole('button', { name: 'Confirmar cita' }).click();
    await expect(page.getByRole('heading', { name: '¡Tu cita quedó agendada!' })).toBeVisible();

    // A booking of clinic A on the same date, so the agenda of A really lists that day
    // and the absence below cannot pass because nothing was rendered.
    const patientA = { name: uniqueName('Paciente RF14 A'), phone: uniquePhone() };
    await bookPublic(api, targetA, patientA);

    // «La cita de B no aparece en la agenda de A.»
    await loginAsAuxiliar(page, CLINIC_A_ORIGIN);
    await openAgendaAtDate(page, targetB.date, CLINIC_A_ORIGIN);
    await expect(agendaAppointment(page, targetA.dentist.name, patientA.name)).toBeVisible();
    await expect(page.getByText(patientB.name)).toHaveCount(0);

    // The same appointment is in the agenda of B, so the isolation above is a boundary
    // and not a booking that never happened.
    await loginAsAuxiliar(page, CLINIC_B_ORIGIN);
    await openAgendaAtDate(page, targetB.date, CLINIC_B_ORIGIN);
    await expect(agendaAppointment(page, targetB.dentist.name, patientB.name)).toBeVisible();
    await expect(page.getByText(patientA.name)).toHaveCount(0);
  } finally {
    await apiB.dispose();
  }
});
