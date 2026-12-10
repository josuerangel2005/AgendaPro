import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ClinicConfigService } from '../clinic/clinic-config.service';
import { DEFAULT_SITE } from '../clinic/site-content';
import { SESSION_STORAGE } from '../services/tokens';
import { ApiError } from './api-error';
import { ClinicApi } from './clinic-api';
import { passwordChangeInterceptor } from './password-change.interceptor';
import { SiteApi } from './site-api';

const EMPTY_DOCUMENT = {
  draft: DEFAULT_SITE,
  published: DEFAULT_SITE,
  draftVersion: 3,
  hasUnpublishedChanges: false,
  publishedAt: null,
};

describe('SiteApi', () => {
  let api: SiteApi;
  let clinicApi: ClinicApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([passwordChangeInterceptor])),
        provideHttpClientTesting(),
        { provide: ClinicConfigService, useValue: { slug: () => 'clinic-test' } },
        {
          provide: SESSION_STORAGE,
          useFactory: () => {
            const entries = new Map<string, string>();
            return {
              getItem: (key: string) => entries.get(key) ?? null,
              setItem: (key: string, value: string) => entries.set(key, value),
              removeItem: (key: string) => entries.delete(key),
            };
          },
        },
      ],
    });
    api = TestBed.inject(SiteApi);
    clinicApi = TestBed.inject(ClinicApi);
    http = TestBed.inject(HttpTestingController);
    clinicApi.setToken('jwt-staff');
  });

  afterEach(() => {
    http.verify();
  });

  it('CP-RF20-02: loads the site document of the clinic', async () => {
    const promise = api.site();

    const request = http.expectOne('/api/v1/clinic/site');
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    request.flush(EMPTY_DOCUMENT);

    await expect(promise).resolves.toEqual(EMPTY_DOCUMENT);
  });

  it('CP-RF20-02: saves the draft with its content and version', async () => {
    const promise = api.saveDraft(DEFAULT_SITE, 3);

    const request = http.expectOne('/api/v1/clinic/site/draft');
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    expect(request.request.body).toEqual({ content: DEFAULT_SITE, draftVersion: 3 });
    request.flush({ ...EMPTY_DOCUMENT, hasUnpublishedChanges: true });

    await expect(promise).resolves.toEqual({ ...EMPTY_DOCUMENT, hasUnpublishedChanges: true });
  });

  it('CP-RF20-08: propagates the stale draft conflict message verbatim', async () => {
    const promise = api.saveDraft(DEFAULT_SITE, 2);

    const request = http.expectOne('/api/v1/clinic/site/draft');
    request.flush(
      { code: 'DRAFT_CONFLICT', detail: 'Otra persona modificó el borrador. Recarga para ver la última versión.' },
      { status: 409, statusText: 'Conflict' },
    );

    await expect(promise).rejects.toEqual(
      new ApiError(409, 'DRAFT_CONFLICT', 'Otra persona modificó el borrador. Recarga para ver la última versión.'),
    );
  });

  it('CP-RF20-03: publishes the current draft', async () => {
    const promise = api.publish();

    const request = http.expectOne('/api/v1/clinic/site/publish');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    request.flush({ ...EMPTY_DOCUMENT, draftVersion: 4, publishedAt: '2026-10-14T09:10:00Z' });

    await expect(promise).resolves.toEqual({
      ...EMPTY_DOCUMENT,
      draftVersion: 4,
      publishedAt: '2026-10-14T09:10:00Z',
    });
  });

  it('CP-RF20-13: publishes the draft with an optional version note', async () => {
    const promise = api.publish('Actualizamos precios de diciembre');

    const request = http.expectOne('/api/v1/clinic/site/publish');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ note: 'Actualizamos precios de diciembre' });
    request.flush(EMPTY_DOCUMENT);

    await expect(promise).resolves.toEqual(EMPTY_DOCUMENT);
  });

  it('CP-RF20-13: publishes without a note when it is blank', async () => {
    const promise = api.publish('  ');

    const request = http.expectOne('/api/v1/clinic/site/publish');
    expect(request.request.body).toEqual({});
    request.flush(EMPTY_DOCUMENT);

    await expect(promise).resolves.toEqual(EMPTY_DOCUMENT);
  });

  it('CP-RF20-14: lists the published versions', async () => {
    const versions = [
      { id: 7, note: 'Diciembre', publishedAt: '2026-10-14T09:10:00Z', publishedBy: 'Ana' },
      { id: 6, note: null, publishedAt: '2026-10-01T09:10:00Z', publishedBy: 'Luis' },
    ];
    const promise = api.versions();

    const request = http.expectOne('/api/v1/clinic/site/versions');
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    request.flush(versions);

    await expect(promise).resolves.toEqual(versions);
  });

  it('CP-RF20-14: restores a version as a draft', async () => {
    const promise = api.restoreVersion(7);

    const request = http.expectOne('/api/v1/clinic/site/versions/7/restore');
    expect(request.request.method).toBe('POST');
    request.flush({ ...EMPTY_DOCUMENT, hasUnpublishedChanges: true });

    await expect(promise).resolves.toEqual({ ...EMPTY_DOCUMENT, hasUnpublishedChanges: true });
  });

  it('CP-RF20-14: propagates the missing version message verbatim', async () => {
    const promise = api.restoreVersion(99);

    const request = http.expectOne('/api/v1/clinic/site/versions/99/restore');
    request.flush(
      { code: 'VERSION_NOT_FOUND', detail: 'No encontramos esa versión.' },
      { status: 404, statusText: 'Not Found' },
    );

    await expect(promise).rejects.toEqual(new ApiError(404, 'VERSION_NOT_FOUND', 'No encontramos esa versión.'));
  });

  it('CP-RF20-03: discards the draft with its published version', async () => {
    const promise = api.discard();

    const request = http.expectOne('/api/v1/clinic/site/discard');
    expect(request.request.method).toBe('POST');
    request.flush(EMPTY_DOCUMENT);

    await expect(promise).resolves.toEqual(EMPTY_DOCUMENT);
  });

  it('CP-RF20-02: uploads an image under the image part', async () => {
    const file = new File(['image-bytes'], 'hero.png', { type: 'image/png' });
    const promise = api.uploadImage(file);

    const request = http.expectOne('/api/v1/clinic/site/images');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    const body = request.request.body as FormData;
    expect(body.get('image')).toBe(file);
    request.flush({ url: 'https://res.cloudinary.com/demo/image/upload/hero.png' }, { status: 201, statusText: 'Created' });

    await expect(promise).resolves.toEqual({ url: 'https://res.cloudinary.com/demo/image/upload/hero.png' });
  });

  it('CP-RF20-07: propagates the image validation message verbatim', async () => {
    const file = new File(['image-bytes'], 'hero.png', { type: 'image/png' });
    const promise = api.uploadImage(file);

    const request = http.expectOne('/api/v1/clinic/site/images');
    request.flush(
      { code: 'IMAGE_TYPE', detail: 'La imagen debe ser JPG, PNG o WebP.' },
      { status: 400, statusText: 'Bad Request' },
    );

    await expect(promise).rejects.toEqual(new ApiError(400, 'IMAGE_TYPE', 'La imagen debe ser JPG, PNG o WebP.'));
  });
});
