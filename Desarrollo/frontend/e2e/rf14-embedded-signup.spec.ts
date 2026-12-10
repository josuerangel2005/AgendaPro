import { expect, test } from './support/fixtures';
import { BASE_URL } from './support/hosts';

/**
 * CP-RF14-32 — Embedded Signup E2E with the Facebook SDK intercepted.
 *
 * The real Meta window cannot run inside CI, so the Facebook SDK is replaced by a
 * script that reports the same `WA_EMBEDDED_SIGNUP / CANCEL` message the real dialog
 * sends from `https://www.facebook.com`. The platform endpoints are stubbed as well:
 * the assertion is the browser copy and the state machine, not the backend.
 */

const CLINIC = {
  id: 1,
  slug: 'villadent',
  name: 'Villadent',
  shortName: 'Villadent',
  timeZone: 'America/Bogota',
  countryCode: 'CO',
  active: true,
  customDomain: null,
  invitationDelivered: true,
};

const DISCONNECTED_STATUS = {
  connected: false,
  origin: null,
  state: 'sin_conexion',
  wabaId: null,
  phoneNumberId: null,
  businessNumber: null,
  reminderTemplate: null,
  confirmationTemplate: null,
  verificationTemplate: null,
  templateLanguage: null,
  connectedAt: null,
};

const INTENT = {
  intentId: 'intent-e2e',
  state: 'state-e2e',
  appId: 'app-e2e',
  configId: 'config-e2e',
  graphVersion: 'v23.0',
  expiresAt: '2026-12-02T00:10:00Z',
};

/**
 * The panel only exists on the platform host: a bare `localhost` is the default clinic
 * site by design, and `admin.localhost` is the local spelling `isPlatformHost` accepts.
 */
const platformUrl = new URL(BASE_URL);
platformUrl.hostname = 'admin.localhost';

/**
 * Fake SDK: `FB.login` opens the Meta dialog; the cancelled dialog answers with the
 * `WA_EMBEDDED_SIGNUP` message from a `facebook.com` origin. `MessageEvent` accepts an
 * `origin` in its init, so the listener sees the same cross-origin shape as production.
 */
const SDK_SCRIPT = `
window.FB = {
  init: function () {},
  login: function (_options, _callback) {
    setTimeout(function () {
      window.dispatchEvent(new MessageEvent('message', {
        origin: 'https://www.facebook.com',
        data: { type: 'WA_EMBEDDED_SIGNUP', event: 'CANCEL' }
      }));
    }, 50);
  }
};
`;

test('CP-RF14-32: shows the cancel copy after cancelling in the Meta window', async ({ page }) => {
  // The e2e stack has no seeded PLATAFORMA account (its bootstrap requires MFA), so the
  // platform session is injected where `AppStore` reads it.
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
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([CLINIC]) }),
  );
  await page.route('**/api/v1/platform/clinics/1/staff', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
  await page.route('**/api/v1/platform/clinics/1/whatsapp', (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(DISCONNECTED_STATUS),
    });
  });
  await page.route('**/api/v1/platform/clinics/1/whatsapp/embedded-signup-intents', (route) =>
    route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(INTENT) }),
  );
  await page.route('https://connect.facebook.net/en_US/sdk.js', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: SDK_SCRIPT }),
  );

  await page.goto(`${platformUrl.origin}/plataforma`);
  const card = page.locator('[data-clinica="villadent"]');
  await expect(card).toBeVisible();

  await page.locator('#gestionar-1').click();
  await page.locator('#whatsapp-accion-1').click();
  await page.locator('#whatsapp-conectar').click();

  await expect(page.locator('body')).toContainText(
    'Cancelaste la conexión con Meta. Puedes intentarlo de nuevo cuando quieras.',
  );
});
