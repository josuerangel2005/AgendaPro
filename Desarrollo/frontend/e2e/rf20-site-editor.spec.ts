import { expect, test } from './support/fixtures';
import type { APIRequestContext } from '@playwright/test';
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
