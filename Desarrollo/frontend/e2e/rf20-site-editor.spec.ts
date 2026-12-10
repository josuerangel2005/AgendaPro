import { expect, test } from './support/fixtures';
import type { APIRequestContext, Page } from '@playwright/test';
import { DEMO_AUXILIAR, loginApi } from './support/api';
import { CLINIC_A_ORIGIN, CLINIC_B_SLUG } from './support/hosts';
import { loginAsAdmin } from './support/ui';

/**
 * CP-RF20-02 (S5/S7/S8, plan «RF20 — Editor del sitio público»): the hero title and image
 * are edited in the staff editor, saved as a draft (still not public), published, and the
 * public page then shows them. Clinic B is never touched. The plan talks to
 * `GET /api/v1/public/clinic`, so the draft/public checks use that endpoint too.
 */

interface SiteBlock {
  id: string;
  type: string;
  hidden: boolean;
  anchor: string;
  data: Record<string, unknown>;
}

interface SiteContent {
  blocks: SiteBlock[];
  [key: string]: unknown;
}

interface SiteDocumentDto {
  draft: SiteContent;
  published: SiteContent;
  draftVersion: number;
  hasUnpublishedChanges: boolean;
  publishedAt: string | null;
}

interface HeroData {
  title: string;
  image: { url: string; alt: string };
}

interface SiteVersion {
  id: number;
  note: string | null;
  publishedAt: string;
  publishedBy: string;
}

/** A real 1x1 PNG: the editor and backend only accept JPG/PNG/WebP by magic bytes. */
const HERO_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

function heroOf(site: SiteContent): { title: string; imageUrl: string } {
  const hero = site.blocks.find((block) => block.type === 'hero');
  if (!hero) {
    throw new Error('The site document has no hero block');
  }
  const data = hero.data as unknown as HeroData;
  return { title: data.title, imageUrl: data.image.url };
}

async function siteDocument(api: APIRequestContext, token: string): Promise<SiteDocumentDto> {
  const response = await api.get('/api/v1/clinic/site', {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as SiteDocumentDto;
}

async function publicSite(api: APIRequestContext, slug?: string): Promise<SiteContent> {
  const response = await api.get('/api/v1/public/clinic', {
    headers: slug ? { 'X-Clinic-Slug': slug } : {},
  });
  expect(response.status()).toBe(200);
  return ((await response.json()) as { site: SiteContent }).site;
}

async function siteVersions(api: APIRequestContext, token: string): Promise<SiteVersion[]> {
  const response = await api.get('/api/v1/clinic/site/versions', {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as SiteVersion[];
}

/** A copy of the draft document with another hero title, ready to PUT as the draft. */
function draftWithHeroTitle(document: SiteDocumentDto, title: string): SiteContent {
  return {
    ...document.draft,
    blocks: document.draft.blocks.map((block) =>
      block.type === 'hero' ? { ...block, data: { ...block.data, title } } : block,
    ),
  };
}

async function saveDraftViaApi(
  api: APIRequestContext,
  auth: Record<string, string>,
  content: SiteContent,
  draftVersion: number,
): Promise<void> {
  const response = await api.put('/api/v1/clinic/site/draft', {
    headers: auth,
    data: { content, draftVersion },
  });
  expect(response.status()).toBe(200);
}

async function publishViaApi(
  api: APIRequestContext,
  auth: Record<string, string>,
  note?: string,
): Promise<void> {
  const response = await api.post('/api/v1/clinic/site/publish', {
    headers: auth,
    data: note ? { note } : {},
  });
  expect(response.status()).toBe(200);
}

/** Returns clinic A to the document captured before the test and republishes it. */
async function restoreOriginalSite(
  api: APIRequestContext,
  token: string,
  originalDocument: SiteDocumentDto,
): Promise<void> {
  const auth = { Authorization: `Bearer ${token}` };
  const current = await siteDocument(api, token);
  await saveDraftViaApi(api, auth, originalDocument.draft, current.draftVersion);
  await publishViaApi(api, auth);
}

async function selectHeroBlock(page: Page): Promise<void> {
  await page
    .locator('app-site-block-list')
    .getByRole('button', { name: /^Portada/ })
    .click();
}

async function saveDraftFromEditor(page: Page): Promise<void> {
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().endsWith('/api/v1/clinic/site/draft'),
  );
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  expect((await saved).status()).toBe(200);
}

/** Opens the publish dialog, optionally types a note, publishes and waits for the toast. */
async function publishFromDialog(page: Page, note?: string): Promise<void> {
  await page.getByRole('button', { name: 'Publicar' }).click();
  const dialog = page.getByRole('dialog');
  const noteField = dialog.getByLabel(/^Nota de la versión/);
  await expect(noteField).toBeVisible();
  if (note !== undefined) {
    await noteField.fill(note);
  }

  const published = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.url().endsWith('/api/v1/clinic/site/publish'),
  );
  await dialog.getByRole('button', { name: 'Publicar ahora' }).click();
  expect((await published).status()).toBe(200);
  await expect(page.getByText('Cambios publicados.', { exact: true })).toBeVisible();
}

/** Version rows inside «Versiones»: the breadcrumb list items have no restore button. */
function versionRows(page: Page) {
  return page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Restaurar' }) });
}

test('CP-RF20-02: edita el hero, guarda el borrador y publica; el sitio público y la otra clínica quedan como deben', async ({
  api,
  page,
}) => {
  // State the test restores at the end: the default document and both public sites.
  const session = await loginApi(api, DEMO_AUXILIAR.email, DEMO_AUXILIAR.password);
  const auth = { Authorization: `Bearer ${session.token}` };
  const originalDocument = await siteDocument(api, session.token);
  const originalHero = heroOf(await publicSite(api));
  const clinicBHero = heroOf(await publicSite(api, CLINIC_B_SLUG));

  const newTitle = `Portada nueva RF20 ${Date.now()}`;

  try {
    // 1. Configuración → «Sitio web».
    await loginAsAdmin(page);
    await page.goto('/panel/configuracion');
    // The sidebar also links here; this journey follows the card inside the settings page.
    await page.getByRole('main').getByRole('link', { name: 'Sitio web' }).click();
    await expect(page.getByRole('heading', { name: 'Página de inicio' })).toBeVisible();

    // The hero is the first block; select it explicitly so the editor form edits it.
    await expect(page.locator('#site-block-title')).toBeVisible();
    await page
      .locator('app-site-block-list')
      .getByRole('button', { name: /^Portada/ })
      .click();
    await expect(page.locator('#site-block-title')).toHaveValue(originalHero.title);

    // 2. Change the hero title and upload a new image from the editor.
    await page.locator('#site-block-title').fill(newTitle);

    const uploadResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().endsWith('/api/v1/clinic/site/images'),
    );
    await page.locator('#site-block-image-file').setInputFiles({
      name: 'hero-rf20.png',
      mimeType: 'image/png',
      buffer: HERO_PNG,
    });
    const uploaded = await uploadResponse;
    expect(uploaded.status()).toBe(201);
    const { url: newImageUrl } = (await uploaded.json()) as { url: string };
    expect(newImageUrl).toContain('https://res.cloudinary.com/');
    await expect(
      page.locator('app-site-block-form app-site-image-field img').first(),
    ).toHaveAttribute('src', newImageUrl);

    // 3. «Guardar borrador»: 200, «Borrador guardado.» and the «Cambios sin publicar» badge.
    const saveResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' &&
        response.url().endsWith('/api/v1/clinic/site/draft'),
    );
    await page.getByRole('button', { name: 'Guardar borrador' }).click();
    expect((await saveResponse).status()).toBe(200);
    await expect(page.getByText('Borrador guardado.', { exact: true })).toBeVisible();
    await expect(page.getByText('Cambios sin publicar')).toBeVisible();

    // 4. The draft is not public yet: GET /api/v1/public/clinic still returns the old hero.
    const beforePublish = heroOf(await publicSite(api));
    expect(beforePublish).toEqual(originalHero);

    // 5. «Publicar»: 200, «Cambios publicados.», hasUnpublishedChanges false, badge gone.
    const publishResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().endsWith('/api/v1/clinic/site/publish'),
    );
    await page.getByRole('button', { name: 'Publicar' }).click();
    await page.getByRole('button', { name: 'Publicar ahora' }).click();
    const published = await publishResponse;
    expect(published.status()).toBe(200);
    expect(((await published.json()) as SiteDocumentDto).hasUnpublishedChanges).toBe(false);
    await expect(page.getByText('Cambios publicados.', { exact: true })).toBeVisible();
    await expect(page.getByText('Cambios sin publicar')).toHaveCount(0);

    // 6. GET /api/v1/public/clinic now exposes the new title and image; the public page renders them.
    const afterPublish = heroOf(await publicSite(api));
    expect(afterPublish.title).toBe(newTitle);
    expect(afterPublish.imageUrl).toBe(newImageUrl);

    await page.goto(`${CLINIC_A_ORIGIN}/`);
    await expect(page.locator('#inicio-title')).toContainText(newTitle);
    await expect(page.locator('#inicio img').first()).toHaveAttribute('src', newImageUrl);

    // Clinic B never sees clinic A's edits.
    const clinicBAfter = heroOf(await publicSite(api, CLINIC_B_SLUG));
    expect(clinicBAfter).toEqual(clinicBHero);
  } finally {
    // Leave clinic A with its original page again: other E2E cases share this stack.
    const current = await siteDocument(api, session.token);
    const restored = await api.put('/api/v1/clinic/site/draft', {
      headers: auth,
      data: { content: originalDocument.draft, draftVersion: current.draftVersion },
    });
    expect(restored.status()).toBe(200);
    const republished = await api.post('/api/v1/clinic/site/publish', { headers: auth });
    expect(republished.status()).toBe(200);
  }
});

/**
 * CP-RF20-13 (S8/S10): every publish records an immutable version. Publishing with a note
 * stores that note, publishing without one stores `null` and the list falls back to
 * «Actualización del sitio». «Versiones» lists the newest first, shows the author and marks
 * the live one with «En línea».
 */
test('CP-RF20-13: publicar con una nota agrega una versión a «Versiones»', async ({ api, page }) => {
  const session = await loginApi(api, DEMO_AUXILIAR.email, DEMO_AUXILIAR.password);
  const originalDocument = await siteDocument(api, session.token);

  const withNoteTitle = `Portada con nota RF20 ${Date.now()}`;
  const withNote = `Nota de versión RF20 ${Date.now()}`;
  const withoutNoteTitle = `Portada sin nota RF20 ${Date.now()}`;

  try {
    await loginAsAdmin(page);
    await page.goto('/panel/configuracion/sitio');
    await expect(page.getByRole('heading', { name: 'Página de inicio' })).toBeVisible();

    // 1. Publish with a note typed into the «Nota de la versión» dialog.
    await selectHeroBlock(page);
    await page.locator('#site-block-title').fill(withNoteTitle);
    await saveDraftFromEditor(page);
    await publishFromDialog(page, withNote);

    // 2. Publish once more without a note: the note is optional and a version is still recorded.
    await page.locator('#site-block-title').fill(withoutNoteTitle);
    await saveDraftFromEditor(page);
    await publishFromDialog(page);

    // 3. «Versiones» shows the newest first, with note, author and the «En línea» badge.
    await page.getByRole('tab', { name: 'Versiones' }).click();
    await expect(page.getByRole('heading', { name: 'Versiones' })).toBeVisible();
    const rows = versionRows(page);
    const newest = rows.first();
    await expect(newest).toContainText('Actualización del sitio');
    await expect(newest).toContainText('En línea');
    await expect(newest).toContainText(session.user.name);

    const notedRow = rows.filter({ hasText: withNote });
    await expect(notedRow).toHaveCount(1);
    await expect(notedRow).toContainText(session.user.name);
    await expect(notedRow.getByText('En línea')).toHaveCount(0);

    // 4. The API agrees: the newest version has no note, the previous one carries it.
    const list = await siteVersions(api, session.token);
    expect(list[0].note).toBeNull();
    expect(list[0].publishedBy).toBe(session.user.name);
    expect(list[1].note).toBe(withNote);

    // 5. The public page serves the last publish (the one without a note).
    expect(heroOf(await publicSite(api)).title).toBe(withoutNoteTitle);
  } finally {
    await restoreOriginalSite(api, session.token, originalDocument);
  }
});

/**
 * CP-RF20-14 (S8/S10): restoring an old version loads its content as the draft, increments
 * the draft version and leaves everything published untouched. An unknown version answers
 * 404 with «No encontramos esa versión.».
 */
test('CP-RF20-14: restaurar una versión la carga como borrador y el sitio público no cambia', async ({
  api,
  page,
}) => {
  const session = await loginApi(api, DEMO_AUXILIAR.email, DEMO_AUXILIAR.password);
  const auth = { Authorization: `Bearer ${session.token}` };
  const originalDocument = await siteDocument(api, session.token);

  const olderTitle = `Portada anterior RF20 ${Date.now()}`;
  const olderNote = `Versión anterior RF20 ${Date.now()}`;
  const newerTitle = `Portada vigente RF20 ${Date.now()}`;
  const newerNote = `Versión vigente RF20 ${Date.now()}`;

  try {
    // 1. Publish two versions so there is an older one to restore.
    const first = await siteDocument(api, session.token);
    await saveDraftViaApi(api, auth, draftWithHeroTitle(first, olderTitle), first.draftVersion);
    await publishViaApi(api, auth, olderNote);
    const second = await siteDocument(api, session.token);
    await saveDraftViaApi(api, auth, draftWithHeroTitle(second, newerTitle), second.draftVersion);
    await publishViaApi(api, auth, newerNote);

    const published = await siteDocument(api, session.token);
    expect(heroOf(published.published).title).toBe(newerTitle);

    // 2. Restore the older version from «Versiones» and confirm the dialog.
    await loginAsAdmin(page);
    await page.goto('/panel/configuracion/sitio');
    await expect(page.getByRole('heading', { name: 'Página de inicio' })).toBeVisible();
    await page.getByRole('tab', { name: 'Versiones' }).click();
    await expect(page.getByRole('heading', { name: 'Versiones' })).toBeVisible();

    const olderRow = versionRows(page).filter({ hasText: olderNote });
    await expect(olderRow).toHaveCount(1);
    await olderRow.getByRole('button', { name: 'Restaurar' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: '¿Restaurar esta versión?' })).toBeVisible();
    await expect(dialog).toContainText(
      'Se cargará como borrador. Lo que está en línea no cambia hasta que publiques.',
    );

    const restoreResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        /\/api\/v1\/clinic\/site\/versions\/\d+\/restore$/.test(response.url()),
    );
    await dialog.getByRole('button', { name: 'Restaurar' }).click();
    expect((await restoreResponse).status()).toBe(200);
    await expect(
      page.getByText('Se cargó la versión como borrador.', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Cambios sin publicar')).toBeVisible();

    // 3. Draft := the old content, published untouched, draftVersion incremented.
    const restored = await siteDocument(api, session.token);
    expect(heroOf(restored.draft).title).toBe(olderTitle);
    expect(heroOf(restored.published).title).toBe(newerTitle);
    expect(restored.draftVersion).toBe(published.draftVersion + 1);

    // 4. The public site still serves the published version, by API and in the browser.
    expect(heroOf(await publicSite(api)).title).toBe(newerTitle);
    await page.goto(`${CLINIC_A_ORIGIN}/`);
    await expect(page.locator('#inicio-title')).toContainText(newerTitle);

    // 5. The editor loads the restored content as its draft.
    await page.goto('/panel/configuracion/sitio');
    await expect(page.getByRole('heading', { name: 'Página de inicio' })).toBeVisible();
    await selectHeroBlock(page);
    await expect(page.locator('#site-block-title')).toHaveValue(olderTitle);

    // 6. Unknown versions answer 404 with the plan's message.
    const missing = await api.post('/api/v1/clinic/site/versions/999999999/restore', {
      headers: auth,
      data: {},
    });
    expect(missing.status()).toBe(404);
    expect(((await missing.json()) as { detail: string }).detail).toBe(
      'No encontramos esa versión.',
    );
  } finally {
    await restoreOriginalSite(api, session.token, originalDocument);
  }
});
