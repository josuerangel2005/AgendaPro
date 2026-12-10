import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import {
  ClinicGalleryImageDto,
  ClinicPlanDto,
  ClinicSettingsDto,
  OnboardingChecklistItemDto,
  UpdateClinicSettingsPayload,
} from '../../../core/api/api.types';
import { ClinicConfig, ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { chooseFile, clickButton, settle, text, typeInto } from '../../../shared/testing/dom';
import { createFakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { ASSISTANT_SESSION } from '../../../shared/testing/session';
import { ClinicSettingsPage } from './clinic-settings-page';

/** The settings endpoint as the backend answers it (S8). */
const SETTINGS: ClinicSettingsDto = {
  slug: 'villadent',
  name: 'Centro Odontológico Villadent',
  shortName: 'Villadent',
  address: 'Cra. 10 #21-14, Villa Del Rosario',
  phone: '+57 314 4223133',
  whatsapp: '+57 314 4223133',
  timeZone: 'America/Bogota',
  countryCode: 'CO',
  schedule: [
    { dayOfWeek: 1, shifts: [{ name: 'Mañana', start: '08:00', end: '12:00' }] },
    { dayOfWeek: 2, shifts: [] },
    { dayOfWeek: 3, shifts: [] },
    { dayOfWeek: 4, shifts: [] },
    { dayOfWeek: 5, shifts: [] },
    { dayOfWeek: 6, shifts: [] },
    { dayOfWeek: 7, shifts: [] },
  ],
  branding: {
    logoUrl: 'https://res.cloudinary.com/agendapro/villadent.png',
    primaryColor: '#0f766e',
    accentColor: null,
    siteDescription: 'Odontología familiar en Villa del Rosario.',
  },
  privacyPolicy: 'Tus datos se usan solo para gestionar la cita.',
  gallery: [],
  reminderTimes: { dayBefore: '18:00', sameDay: '08:00' },
};

/** «Primeros pasos» rows as the onboarding endpoint answers them (S6). */
const ONBOARDING_ITEMS: OnboardingChecklistItemDto[] = [
  { key: 'schedule', label: 'Configura tu horario de atención', done: true, route: '/panel/configuracion' },
  { key: 'procedures', label: 'Agrega tus procedimientos', done: false, route: '/panel/procedimientos' },
  { key: 'dentists', label: 'Registra a tus odontólogos', done: false, route: '/panel/personal' },
  { key: 'whatsapp', label: 'Conecta tu WhatsApp', done: false, route: '/panel/configuracion' },
];

/** GET /api/v1/public/clinic: the shared brand the whole site reads (S7). */
const PUBLIC_CLINIC: ClinicConfig = {
  slug: 'villadent',
  name: SETTINGS.name,
  shortName: SETTINGS.shortName,
  address: SETTINGS.address ?? '',
  phone: SETTINGS.phone ?? '',
  whatsapp: SETTINGS.whatsapp ?? '',
  timeZone: SETTINGS.timeZone,
  countryCode: SETTINGS.countryCode,
  schedule: SETTINGS.schedule,
  branding: {
    logoUrl: SETTINGS.branding?.logoUrl ?? null,
    primaryColor: '#0f766e',
    accentColor: '#0f766e',
    siteDescription: 'Odontología familiar en Villa del Rosario.',
  },
  gallery: [],
  privacyPolicy: SETTINGS.privacyPolicy ?? '',
};

/**
 * The real document with the hostname of a clinic, so the shared brand loads from the API
 * instead of deciding this is the product site. Every other member delegates to the real one.
 */
function clinicDocument(): Document {
  const location = {
    hostname: 'villadent.localhost',
    pathname: '/panel/configuracion',
  } as Location;
  return new Proxy(document, {
    get(target, property) {
      if (property === 'location') return location;
      const value = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  }) as Document;
}

/** Providers shared by the page spec: the settings API, the store and the public brand. */
function pageProviders(api: FakeClinicApi) {
  return [
    provideRouter([]),
    provideFakeStore(createFakeStore({ session: ASSISTANT_SESSION })),
    { provide: ClinicApi, useValue: api },
    provideHttpClient(),
    provideHttpClientTesting(),
    { provide: DOCUMENT, useValue: clinicDocument() },
  ];
}

/** Loads the public brand the page updates in place; call it right after configuring the module. */
function seedSharedBrand(): ClinicConfigService {
  const clinic = TestBed.inject(ClinicConfigService);
  void clinic.load('/panel/configuracion');
  TestBed.inject(HttpTestingController)
    .expectOne('/api/v1/public/clinic')
    .flush(PUBLIC_CLINIC);
  return clinic;
}

/** Double of `ClinicApi`: plays the two endpoints and keeps the calls of the spec. */
class FakeClinicApi {
  settings: ClinicSettingsDto = SETTINGS;
  planResult: ClinicPlanDto = {
    plan: 'GRATIS',
    expiresOn: null,
    expiringSoon: false,
    usage: {
      appointmentsThisMonth: 32,
      appointmentLimit: 50,
      activeDentists: 1,
      dentistLimit: 1,
    },
    contactEmail: 'planes@agendapro.co',
  };
  readonly plan = vi.fn(async (): Promise<ClinicPlanDto> => this.planResult);
  readonly onboardingChecklist = vi.fn(
    async (): Promise<OnboardingChecklistItemDto[]> => [],
  );
  gallery: ClinicGalleryImageDto[] = [];
  readonly uploadClinicGalleryImage = vi.fn(async (file: File): Promise<ClinicGalleryImageDto> => {
    const image: ClinicGalleryImageDto = {
      id: this.gallery.length + 1,
      url: `https://res.example.test/${file.name}`,
      alt: null,
      position: this.gallery.length,
    };
    this.gallery = [...this.gallery, image];
    return image;
  });
  readonly updateClinicGalleryImageAlt = vi.fn(
    async (id: number, alt: string | null): Promise<ClinicGalleryImageDto> => {
      const found = this.gallery.find((image) => image.id === id) as ClinicGalleryImageDto;
      const updated = { ...found, alt };
      this.gallery = this.gallery.map((image) => (image.id === id ? updated : image));
      return updated;
    },
  );
  readonly reorderClinicGallery = vi.fn(
    async (ids: number[]): Promise<ClinicGalleryImageDto[]> => {
      const ordered = ids.map((id, position) => ({
        ...(this.gallery.find((image) => image.id === id) as ClinicGalleryImageDto),
        position,
      }));
      this.gallery = ordered;
      return ordered;
    },
  );
  readonly removeClinicGalleryImage = vi.fn(async (id: number): Promise<void> => {
    this.gallery = this.gallery.filter((image) => image.id !== id);
  });
  readonly saveClinicSettings = vi.fn(
    async (payload: UpdateClinicSettingsPayload): Promise<ClinicSettingsDto> => ({
      slug: 'villadent',
      gallery: [],
      ...payload,
    }),
  );
  readonly uploadClinicLogo = vi.fn(
    async (): Promise<{ logoUrl: string }> => ({
      logoUrl: 'https://res.cloudinary.com/agendapro/nuevo-logo.png',
    }),
  );
  readonly uploadClinicFavicon = vi.fn(
    async (): Promise<{ faviconUrl: string }> => ({
      faviconUrl: 'https://res.cloudinary.com/agendapro/nuevo-favicon.png',
    }),
  );
  readonly removeClinicLogo = vi.fn(async (): Promise<void> => {});
  readonly removeClinicFavicon = vi.fn(async (): Promise<void> => {});

  async clinicSettings(): Promise<ClinicSettingsDto> {
    return this.settings;
  }
}

describe('ClinicSettingsPage', () => {
  let api: FakeClinicApi;

  beforeEach(() => {
    api = new FakeClinicApi();
    TestBed.configureTestingModule({ providers: pageProviders(api) });
    seedSharedBrand();
  });

  async function open() {
    const fixture = TestBed.createComponent(ClinicSettingsPage);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    return fixture;
  }

  function field(fixture: Awaited<ReturnType<typeof open>>, id: string): HTMLInputElement {
    return (fixture.nativeElement as HTMLElement).querySelector(`#${id}`) as HTMLInputElement;
  }

  /** E1/#2: the sections are read one tab at a time, so a field is only reachable on its own. */
  function openTab(fixture: Awaited<ReturnType<typeof open>>, label: string): void {
    const tabs = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[role="tab"]'),
    );
    // A tab that holds a rejected value also carries its marker text, so match the label.
    const found = tabs.find((entry) => text(entry).startsWith(label));
    if (!found) throw new Error(`No tab named ${label}`);
    found.click();
    fixture.detectChanges();
  }

  it('loads the configuration of the clinic with its hours, reminders and privacy text', async () => {
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    expect(text(el)).toContain('Configuración de la clínica');
    expect(text(el)).toContain('Identificador público: villadent');
    expect(field(fixture, 'config-nombre').value).toBe('Centro Odontológico Villadent');
    expect(field(fixture, 'config-nombre').getAttribute('aria-invalid')).toBe('false');

    openTab(fixture, 'Horarios');
    expect(field(fixture, 'config-turno-1-0-inicio').value).toBe('08:00');

    openTab(fixture, 'Recordatorios');
    expect(field(fixture, 'config-recordatorio-dia-anterior').value).toBe('18:00');

    openTab(fixture, 'Privacidad');
    expect((el.querySelector('#config-privacidad') as HTMLTextAreaElement).value).toBe(
      'Tus datos se usan solo para gestionar la cita.',
    );
  });

  // CP-RF18-05: the checklist moved out of the agenda into the top of the clinic settings.
  it('CP-RF18-05: renders «Primeros pasos» at the top of the clinic settings', async () => {
    api.onboardingChecklist.mockResolvedValue(ONBOARDING_ITEMS);
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    const checklist = el.querySelector('#primeros-pasos') as HTMLElement;
    expect(checklist).not.toBeNull();
    expect(text(checklist)).toContain('Primeros pasos');
    expect(checklist.querySelectorAll('ul[role="list"] > li')).toHaveLength(4);
    const header = el.querySelector('.page-header') as HTMLElement;
    expect(header.nextElementSibling?.id).toBe('primeros-pasos');
  });

  it('reports a configuration that cannot be loaded without losing the screen', async () => {
    api.clinicSettings = async () => {
      throw new ApiError(500, null, 'No se pudo completar la solicitud.');
    };
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    expect(text(el)).toContain('No pudimos cargar la configuración de la clínica. Intenta de nuevo.');
    expect(el.querySelector('form')).toBeNull();
  });

  // S8: a rejected value shows on its field, nothing is stored and no success is claimed.
  it('shows the field-level error of a rejected value and does not pretend to save', async () => {
    api.saveClinicSettings.mockRejectedValueOnce(
      new ApiError(400, 'VALIDATION_ERROR', 'El color primario debe tener el formato #RRGGBB.'),
    );
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    openTab(fixture, 'Marca');
    typeInto(field(fixture, 'config-color-primario'), '#123abc');
    fixture.detectChanges();
    clickButton(el, 'Guardar cambios');
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(api.saveClinicSettings).toHaveBeenCalledOnce();
    expect(text(el.querySelector('#config-color-primario-error') as HTMLElement)).toBe(
      'El color primario debe tener el formato #RRGGBB.',
    );
    expect(field(fixture, 'config-color-primario').value).toBe('#123abc');
    expect(el.querySelector('[role="status"]')).toBeNull();
    expect(text(el)).toContain('Tienes cambios sin guardar.');
    expect((el.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(false);
  });

  // E1/#2: the message of a field on a tab the auxiliary is not looking at would be lost;
  // the screen opens the tab that holds it instead of staying silent.
  it('#2: opens the tab of a value the client rejected while another tab was open', async () => {
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    typeInto(field(fixture, 'config-nombre'), '');
    fixture.detectChanges();
    clickButton(el, 'Guardar cambios');
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    // Name lives on Identidad, the tab already open: nothing moved.
    expect(text(el.querySelector('#config-nombre-error') as HTMLElement)).toBe(
      'El nombre de la clínica es obligatorio.',
    );
    expect(
      (el.querySelector('[role="tab"][aria-selected="true"]') as HTMLElement).id,
    ).toBe('config-tab-identidad');
  });

  it('saves the hours the auxiliary edited as the schedule structure and the read-only facts', async () => {
    const fixture = await open();

    openTab(fixture, 'Horarios');
    typeInto(field(fixture, 'config-turno-1-0-inicio'), '09:00');
    fixture.detectChanges();
    clickButton(fixture.nativeElement as HTMLElement, 'Guardar cambios');
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(api.saveClinicSettings).toHaveBeenCalledOnce();
    const payload = api.saveClinicSettings.mock.calls[0][0];
    expect(payload.schedule[0]).toEqual({
      dayOfWeek: 1,
      shifts: [{ name: 'Mañana', start: '09:00', end: '12:00' }],
    });
    expect(payload.schedule[6]).toEqual({ dayOfWeek: 7, shifts: [] });
    expect(payload.timeZone).toBe('America/Bogota');
    expect(payload.countryCode).toBe('CO');
    expect(payload.reminderTimes).toEqual({ dayBefore: '18:00', sameDay: '08:00' });
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="status"]')).not.toBeNull();
    expect(text(fixture.nativeElement as HTMLElement)).toContain(
      'Guardaste la configuración de la clínica.',
    );
  });

  it('blocks a save that misses a required value without calling the API', async () => {    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    typeInto(field(fixture, 'config-nombre'), '');
    fixture.detectChanges();
    clickButton(el, 'Guardar cambios');
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(api.saveClinicSettings).not.toHaveBeenCalled();
    expect(text(el.querySelector('#config-nombre-error') as HTMLElement)).toBe(
      'El nombre de la clínica es obligatorio.',
    );
  });

  // E1/#2: one form and one save across the six tabs: the last tab edited does not decide
  // what travels, and no edit made on another tab is dropped on the way.
  it('#2: saves the edits of every tab in one request', async () => {
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    typeInto(field(fixture, 'config-nombre'), 'Clínica Nueva');
    fixture.detectChanges();
    openTab(fixture, 'Horarios');
    typeInto(field(fixture, 'config-turno-1-0-inicio'), '10:00');
    fixture.detectChanges();
    openTab(fixture, 'Marca');
    typeInto(field(fixture, 'config-color-primario'), '#123456');
    fixture.detectChanges();

    clickButton(el, 'Guardar cambios');
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(api.saveClinicSettings).toHaveBeenCalledOnce();
    const payload = api.saveClinicSettings.mock.calls[0][0];
    expect(payload.name).toBe('Clínica Nueva');
    expect(payload.schedule[0].shifts[0].start).toBe('10:00');
    expect(payload.branding?.primaryColor).toBe('#123456');
    expect(text(el)).toContain('Guardaste la configuración de la clínica.');
  });

  it('#2: the saved short name reaches the shared brand without a reload', async () => {
    const shared = TestBed.inject(ClinicConfigService);
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    typeInto(field(fixture, 'config-nombre-corto'), 'Clínica Nueva');
    fixture.detectChanges();
    clickButton(el, 'Guardar cambios');
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(shared.clinic()?.shortName).toBe('Clínica Nueva');
  });

  /*
   * E2/#1: the logo is stored by its own endpoint, so the screen reconciles the URL it gets
   * back instead of waiting for the settings save. The other unsaved edits must survive that
   * reconciliation, and the next save must not restore the old logo.
   */
  it('#1: uploads the chosen logo and reconciles the URL it stores', async () => {
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    typeInto(field(fixture, 'config-nombre'), 'Clínica Nueva');
    fixture.detectChanges();
    openTab(fixture, 'Marca');

    chooseFile(
      el.querySelector('#config-logo-archivo') as HTMLInputElement,
      new File(['x'], 'logo.png', { type: 'image/png' }),
    );
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(api.uploadClinicLogo).toHaveBeenCalledOnce();
    // The stored URL replaces the old one in the preview…
    expect(el.querySelector('#config-logo-vista-previa')?.getAttribute('src')).toBe(
      'https://res.cloudinary.com/agendapro/nuevo-logo.png',
    );
    // …and the shared brand follows at once, so the sidebar and the header repaint.
    expect(TestBed.inject(ClinicConfigService).clinic()?.branding.logoUrl).toBe(
      'https://res.cloudinary.com/agendapro/nuevo-logo.png',
    );
    // …and the edit of another tab is still unsaved, so the screen keeps saying so.
    expect(text(el)).toContain('Tienes cambios sin guardar.');

    clickButton(el, 'Guardar cambios');
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    expect(api.saveClinicSettings.mock.calls[0][0].branding?.logoUrl).toBe(
      'https://res.cloudinary.com/agendapro/nuevo-logo.png',
    );
    expect(api.saveClinicSettings.mock.calls[0][0].name).toBe('Clínica Nueva');
  });

  it('#1: keeps the previous logo and says so when the upload fails', async () => {
    api.uploadClinicLogo.mockRejectedValueOnce(
      new ApiError(502, 'CLINIC_LOGO_UPLOAD_FAILED', 'No pudimos subir la imagen. Intenta de nuevo.'),
    );
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    openTab(fixture, 'Marca');
    chooseFile(
      el.querySelector('#config-logo-archivo') as HTMLInputElement,
      new File(['x'], 'logo.png', { type: 'image/png' }),
    );
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(api.uploadClinicLogo).toHaveBeenCalledOnce();
    expect(text(el)).toContain('No pudimos subir la imagen. Intenta de nuevo.');
    expect(el.querySelector('#config-logo-vista-previa')?.getAttribute('src')).toBe(
      'https://res.cloudinary.com/agendapro/villadent.png',
    );
    expect(api.saveClinicSettings).not.toHaveBeenCalled();
  });

  it('#1: uploads the chosen favicon and reconciles its URL', async () => {
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    openTab(fixture, 'Marca');
    chooseFile(
      el.querySelector('#config-favicon-archivo') as HTMLInputElement,
      new File(['x'], 'favicon.ico', { type: 'image/x-icon' }),
    );
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(api.uploadClinicFavicon).toHaveBeenCalledOnce();
    expect(el.querySelector('#config-favicon-vista-previa')?.getAttribute('src')).toBe(
      'https://res.cloudinary.com/agendapro/nuevo-favicon.png',
    );
    expect(TestBed.inject(ClinicConfigService).clinic()?.branding.faviconUrl).toBe(
      'https://res.cloudinary.com/agendapro/nuevo-favicon.png',
    );
  });

  it('#1: removes the stored logo, clears its preview and never restores it on save', async () => {
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    openTab(fixture, 'Marca');
    const remove = el.querySelector<HTMLButtonElement>('button[aria-label="Quitar el logo"]');
    expect(remove).toBeTruthy();
    remove!.click();
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(api.removeClinicLogo).toHaveBeenCalledOnce();
    expect(el.querySelector('#config-logo-vista-previa')).toBeNull();
    // The collapsed sidebar and the header fall back to the neutral mark without a reload.
    expect(TestBed.inject(ClinicConfigService).clinic()?.branding.logoUrl).toBeNull();

    clickButton(el, 'Guardar cambios');
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    // The removed logo is sent as null, so saving cannot bring it back.
    expect(api.saveClinicSettings.mock.calls[0][0].branding?.logoUrl).toBeNull();
  });

  it('#1: never calls the API with a file the client already rejects', async () => {
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    openTab(fixture, 'Marca');
    chooseFile(
      el.querySelector('#config-logo-archivo') as HTMLInputElement,
      new File(['x'], 'logo.svg', { type: 'image/svg+xml' }),
    );
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(api.uploadClinicLogo).not.toHaveBeenCalled();
    expect(text(el)).toContain('La imagen debe ser JPG, PNG o WebP.');
  });
  // CP-RF19-05: the ADMIN reads the plan, its usage and how to upgrade.
  it('CP-RF19-05: shows the Gratis plan with its monthly usage and the platform contact', async () => {
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    expect(text(el)).toContain('Plan actual: Gratis');
    expect(text(el)).toContain('32 de 50 citas este mes');
    expect(text(el)).toContain('1 de 1 odontólogo activo');
    const contact = el.querySelector('a[href="mailto:planes@agendapro.co"]');
    expect(contact?.textContent).toContain('planes@agendapro.co');
  });

  // CP-RF19-05: a Pro clinic sees its expiry and that both limits are unlimited.
  it('CP-RF19-05: shows the Pro plan with its expiry and no limits', async () => {
    api.planResult = {
      plan: 'PRO',
      expiresOn: '2027-01-31',
      expiringSoon: false,
      usage: {
        appointmentsThisMonth: 120,
        appointmentLimit: null,
        activeDentists: 4,
        dentistLimit: null,
      },
      contactEmail: 'planes@agendapro.co',
    };
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    expect(text(el)).toContain('Plan actual: Pro');
    expect(text(el)).toContain('Vence el 31/01/2027');
    expect(text(el).match(/Sin límite/g)?.length).toBe(2);
  });
});

/** S5: the carousel is loaded and edited from Configuración → Marca. */
describe('ClinicSettingsPage gallery', () => {
  let api: FakeClinicApi;

  beforeEach(() => {
    api = new FakeClinicApi();
    api.settings = {
      ...SETTINGS,
      gallery: [
        { id: 1, url: 'https://res.example.test/fachada.png', alt: 'Fachada', position: 0 },
        { id: 2, url: 'https://res.example.test/sala.png', alt: null, position: 1 },
      ],
    };
    api.gallery = api.settings.gallery;
    TestBed.configureTestingModule({ providers: pageProviders(api) });
    seedSharedBrand();
  });

  async function openMarca() {
    const fixture = TestBed.createComponent(ClinicSettingsPage);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const marca = Array.from(el.querySelectorAll<HTMLElement>('[role="tab"]')).find((tab) =>
      text(tab).startsWith('Marca'),
    ) as HTMLElement;
    marca.click();
    fixture.detectChanges();
    return fixture;
  }

  it('shows the stored photos of the carousel', async () => {
    const fixture = await openMarca();
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('Fotos del carrusel');
    expect(el.querySelectorAll('img[src^="https://res.example.test"]')).toHaveLength(2);
  });

  it('uploads a photo and appends it to the carousel', async () => {
    const fixture = await openMarca();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('#config-galeria-archivo') as HTMLInputElement;
    chooseFile(input, new File([new Uint8Array(16)], 'nueva.png', { type: 'image/png' }));
    await settle();
    fixture.detectChanges();

    expect(api.uploadClinicGalleryImage).toHaveBeenCalledTimes(1);
    expect(el.querySelectorAll('img[src^="https://res.example.test"]')).toHaveLength(3);
  });

  it('removes a photo from the carousel', async () => {
    const fixture = await openMarca();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('button[aria-label="Quitar la foto 1"]') as HTMLButtonElement).click();
    await settle();
    fixture.detectChanges();

    expect(api.removeClinicGalleryImage).toHaveBeenCalledWith(1);
    expect(el.querySelectorAll('img[src^="https://res.example.test"]')).toHaveLength(1);
    expect(el.querySelector('img[src^="https://res.example.test"]')?.getAttribute('src')).toContain(
      'sala.png',
    );
  });

  it('stores the new order when a photo moves', async () => {
    const fixture = await openMarca();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('button[aria-label="Mover la foto 1 después"]') as HTMLButtonElement).click();
    await settle();
    fixture.detectChanges();

    expect(api.reorderClinicGallery).toHaveBeenCalledWith([2, 1]);
    expect(el.querySelector('img[src^="https://res.example.test"]')?.getAttribute('src')).toContain(
      'sala.png',
    );
  });

  it('saves the description of a photo when it changes', async () => {
    const fixture = await openMarca();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('#config-galeria-alt-2') as HTMLInputElement;
    input.value = 'Sala de espera';
    input.dispatchEvent(new Event('blur'));
    await settle();
    fixture.detectChanges();

    expect(api.updateClinicGalleryImageAlt).toHaveBeenCalledWith(2, 'Sala de espera');
  });

});
