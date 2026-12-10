import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import {
  ClinicEmailDto,
  ClinicEmailPayload,
  ClinicMetricsDto,
  ClinicWhatsAppDto,
  ClinicWhatsAppPayload,
  CreateClinicPayload,
  EmbeddedSignupCompletionPayload,
  EmbeddedSignupIntentDto,
  PlatformClinicDto,
  WhatsAppStatusDto,
} from '../../../core/api/api.types';
import { clickButton, settle, text, typeInto } from '../../../shared/testing/dom';
import { PAGE_HOST } from '../platform-host';
import { PlatformClinicsPage } from './platform-clinics-page';

const VILLADENT: PlatformClinicDto = {
  id: 1,
  slug: 'villadent',
  name: 'Centro Odontológico Villadent',
  shortName: 'Villadent',
  timeZone: 'America/Bogota',
  countryCode: '57',
  active: true,
  customDomain: null,
  invitationDelivered: true,
  deletedAt: null,
  plan: 'PRO',
  planExpiresOn: '2027-01-31',
};

const DEMO: PlatformClinicDto = {  id: 7,
  slug: 'demo-dos',
  name: 'Clínica Demo Dos',
  shortName: 'Demo Dos',
  timeZone: 'America/Bogota',
  countryCode: '57',
  active: false,
  customDomain: 'clinica-demo.com',
  invitationDelivered: true,
  deletedAt: null,
  plan: 'GRATIS',
  planExpiresOn: null,
};

const DISCONNECTED_WHATSAPP: WhatsAppStatusDto = {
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

/** Double of `ClinicApi` for the platform endpoints (PlatformClinicController). */
class FakeClinicApi {
  clinics: PlatformClinicDto[] = [VILLADENT, DEMO];
  readonly platformStaff = vi.fn(async () => [
    { id: 7, name: 'Test Assistant', email: 'staff@example.test', active: true, role: 'AUXILIAR' },
  ]);
  readonly platformClinics = vi.fn(async (): Promise<PlatformClinicDto[]> => this.clinics);
  /** RNF08: Villadent has usage; the demo clinic never had a staff sign-in. */
  readonly platformClinicMetrics = vi.fn(
    async (id: number): Promise<ClinicMetricsDto> => ({
      appointmentsThisMonth: id === VILLADENT.id ? 4 : 0,
      patients: id === VILLADENT.id ? 12 : 0,
      activeDentists: id === VILLADENT.id ? 2 : 0,
      remindersSent30d: id === VILLADENT.id ? 30 : 0,
      remindersFailed30d: id === VILLADENT.id ? 1 : 0,
      lastStaffLoginAt: id === VILLADENT.id ? '2026-12-08T15:04:00Z' : null,
    }),
  );
  readonly createClinic = vi.fn(
    async (payload: CreateClinicPayload): Promise<PlatformClinicDto> => {
      const created: PlatformClinicDto = {
        id: 9,
        slug: payload.slug,
        name: payload.name,
        shortName: payload.shortName,
        // S1: el alta ya no envía estos dos valores; el backend los fija en Colombia.
        timeZone: 'America/Bogota',
        countryCode: '57',
        active: true,
        customDomain: null,
        invitationDelivered: true,
        deletedAt: null,
        plan: 'PRO',
        planExpiresOn: null,
      };
      this.clinics = [...this.clinics, created];
      return created;
    },
  );
  readonly setClinicActive = vi.fn(
    async (id: number, active: boolean): Promise<PlatformClinicDto> => {
      const updated = { ...this.find(id), active };
      this.replace(updated);
      return updated;
    },
  );
  readonly setClinicDomain = vi.fn(
    async (id: number, customDomain: string): Promise<PlatformClinicDto> => {
      const updated = { ...this.find(id), customDomain };
      this.replace(updated);
      return updated;
    },
  );
  readonly setClinicPlan = vi.fn(
    async (
      id: number,
      payload: { plan: PlatformClinicDto['plan']; expiresOn: string | null },
    ): Promise<PlatformClinicDto> => {
      const updated = { ...this.find(id), plan: payload.plan, planExpiresOn: payload.expiresOn };
      this.replace(updated);
      return updated;
    },
  );
  readonly saveClinicWhatsApp = vi.fn(
    async (id: number, payload: ClinicWhatsAppPayload): Promise<ClinicWhatsAppDto> => ({
      clinicId: id,
      phoneNumberId: payload.phoneNumberId,
      businessNumber: payload.businessNumber,
      reminderTemplate: payload.reminderTemplate,
      confirmationTemplate: payload.confirmationTemplate ?? null,
      verificationTemplate: payload.verificationTemplate ?? null,
      templateLanguage: payload.templateLanguage ?? 'es',
      active: true,
    }),
  );

  readonly saveClinicEmail = vi.fn(
    async (id: number, payload: ClinicEmailPayload): Promise<ClinicEmailDto> => ({
      clinicId: id,
      host: payload.host,
      port: payload.port,
      user: payload.user,
      sender: payload.sender,
      senderName: payload.senderName ?? null,
      active: true,
    }),
  );

  readonly resendAssistantVerification = vi.fn(async (id: number): Promise<void> => {
    void id;
  });

  /** S3: the export the platform keeps before deleting a clinic. */
  readonly exportPlatformClinic = vi.fn(
    async (id: number): Promise<{ blob: Blob; filename: string }> => ({
      blob: new Blob(['{}'], { type: 'application/json' }),
      filename: `clinica-${this.find(id).slug}.json`,
    }),
  );

  /** S2/S4: deletes only when the typed slug matches the clinic. */
  readonly deletePlatformClinic = vi.fn(
    async (id: number, confirmSlug: string): Promise<void> => {
      const clinic = this.find(id);
      if (confirmSlug !== clinic.slug) {
        throw new ApiError(400, 'CLINIC_SLUG_MISMATCH', 'El slug no coincide con la clínica.');
      }
      this.replace({ ...clinic, active: false, deletedAt: new Date(0).toISOString() });
    },
  );

  readonly platformWhatsAppStatus = vi.fn(async (id: number): Promise<WhatsAppStatusDto> => {
    void id;
    return DISCONNECTED_WHATSAPP;
  });
  readonly createPlatformWhatsAppSignupIntent = vi.fn(
    async (id: number): Promise<EmbeddedSignupIntentDto> => ({
      intentId: `intent-${id}`,
      state: 'state',
      appId: 'app',
      configId: 'config',
      graphVersion: 'v23.0',
      expiresAt: '2026-12-02T00:10:00Z',
    }),
  );
  readonly completePlatformWhatsAppSignup = vi.fn(
    async (id: number, payload: EmbeddedSignupCompletionPayload): Promise<WhatsAppStatusDto> => {
      void payload;
      return {
        ...DISCONNECTED_WHATSAPP,
        connected: true,
        origin: 'embedded',
        state: 'conectado_sin_plantillas',
        phoneNumberId: `phone-${id}`,
      };
    },
  );
  readonly savePlatformWhatsAppTemplates = vi.fn(
    async (id: number): Promise<WhatsAppStatusDto> => {
      void id;
      return DISCONNECTED_WHATSAPP;
    },
  );

  private find(id: number): PlatformClinicDto {
    const clinic = this.clinics.find((entry) => entry.id === id);
    if (!clinic) throw new Error(`No clinic ${id}`);
    return clinic;
  }

  private replace(clinic: PlatformClinicDto): void {
    this.clinics = this.clinics.map((entry) => (entry.id === clinic.id ? clinic : entry));
  }
}

describe('PlatformClinicsPage', () => {
  let api: FakeClinicApi;

  beforeEach(() => {
    api = new FakeClinicApi();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: ClinicApi, useValue: api }] });
  });

  async function open(): Promise<ComponentFixture<PlatformClinicsPage>> {
    const fixture = TestBed.createComponent(PlatformClinicsPage);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    return fixture;
  }

  function el(fixture: ComponentFixture<PlatformClinicsPage>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function byId<T extends HTMLElement>(
    fixture: ComponentFixture<PlatformClinicsPage>,
    id: string,
  ): T {
    const element = el(fixture).querySelector<T>(`#${id}`);
    if (!element) throw new Error(`No element #${id}`);
    return element;
  }

  function row(fixture: ComponentFixture<PlatformClinicsPage>, slug: string): HTMLElement {
    const items = Array.from(el(fixture).querySelectorAll<HTMLElement>('[data-clinica]'));
    const item = items.find((entry) => entry.getAttribute('data-clinica') === slug);
    if (!item) throw new Error(`No row for ${slug}`);
    return item;
  }

  /** Secondary actions live behind «Gestionar», so a test opens the same disclosure a person does. */
  function openActions(fixture: ComponentFixture<PlatformClinicsPage>, id: number): void {
    byId<HTMLButtonElement>(fixture, `gestionar-${id}`).click();
    fixture.detectChanges();
  }

  it('CP-RF15-09: loads the roster inside the selected clinic without replacing its existing actions', async () => {
    const fixture = await open();
    expect(api.platformStaff).not.toHaveBeenCalled();
    openActions(fixture, VILLADENT.id);
    await settle();
    fixture.detectChanges();
    expect(api.platformStaff).toHaveBeenCalledWith(VILLADENT.id);
    expect(row(fixture, VILLADENT.slug).textContent).toContain('staff@example.test');
    expect(row(fixture, DEMO.slug).textContent).not.toContain('staff@example.test');
    expect(byId(fixture, `invitacion-accion-${VILLADENT.id}`).textContent).toContain('Reenviar invitación');
  });

  /** Opens the page on the host the platform screens run on (`admin.<domain>`). */
  function withHost(protocol: string, hostname: string, port = ''): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: ClinicApi, useValue: api },
        { provide: PAGE_HOST, useValue: { protocol, hostname, port } },
      ],
    });
  }

  /** Fills and submits the create form with the minimum the backend asks for. */
  async function createClinic(
    fixture: ComponentFixture<PlatformClinicsPage>,
    slug: string,
    name: string,
  ): Promise<void> {
    clickButton(el(fixture), 'Nueva clínica');
    fixture.detectChanges();
    const values: Record<string, string> = {
      'nueva-slug': slug,
      'nueva-nombre': name,
      'nueva-nombre-corto': 'Prueba',
      'nueva-prefijo': 'PE',
      'nueva-auxiliar-nombre': 'Auxiliar Prueba',
      'nueva-auxiliar-correo': 'auxiliar@prueba.co',
      'nueva-auxiliar-clave': 'clave-segura',
    };
    for (const [id, value] of Object.entries(values))
      typeInto(byId<HTMLInputElement>(fixture, id), value);
    fixture.detectChanges();
    clickButton(el(fixture), 'Crear clínica');
    await settle();
    fixture.detectChanges();
  }

  it('lists every clinic with its slug, its name and whether it is active', async () => {
    const fixture = await open();

    expect(text(el(fixture))).toContain('Clínicas de la plataforma');
    expect(text(row(fixture, 'villadent'))).toContain('Centro Odontológico Villadent');
    expect(text(row(fixture, 'villadent'))).toContain('villadent');
    expect(text(row(fixture, 'villadent'))).toContain('Activa');
    expect(text(row(fixture, 'demo-dos'))).toContain('Clínica Demo Dos');
    expect(text(row(fixture, 'demo-dos'))).toContain('Inactiva');
  });

  it('shows the custom domain of a clinic and says when it has none', async () => {
    const fixture = await open();

    expect(text(row(fixture, 'demo-dos'))).toContain('clinica-demo.com');
    expect(text(row(fixture, 'villadent'))).toContain('Sin dominio propio');
  });

  it('links a clinic to its custom domain', async () => {
    const fixture = await open();
    const visit = byId<HTMLAnchorElement>(fixture, 'visitar-7');

    expect(visit.getAttribute('href')).toBe('https://clinica-demo.com');
    expect(visit.getAttribute('target')).toBe('_blank');
    expect(visit.getAttribute('rel')).toBe('noopener noreferrer');
    expect(visit.getAttribute('aria-label')).toContain('Clínica Demo Dos');
    expect(visit.getAttribute('aria-label')).toContain('se abre en una pestaña nueva');
    expect(text(visit)).toContain('Visitar sitio');
  });

  it('links a clinic without a custom domain to its slug under the platform domain', async () => {
    withHost('https:', 'admin.agendapro.co');
    const fixture = await open();

    expect(byId<HTMLAnchorElement>(fixture, 'visitar-1').getAttribute('href')).toBe(
      'https://villadent.agendapro.co',
    );
  });

  it('omits the visit link when the platform host has no domain to build it from', async () => {
    withHost('http:', 'localhost', '4200');
    const fixture = await open();

    expect(el(fixture).querySelector('#visitar-1')).toBeNull();
  });

  it('deactivates a clinic and shows its new state', async () => {
    const fixture = await open();
    byId<HTMLButtonElement>(fixture, 'activacion-1').click();
    await settle();
    fixture.detectChanges();

    expect(api.setClinicActive).toHaveBeenCalledWith(1, false);
    expect(text(row(fixture, 'villadent'))).toContain('Inactiva');
  });

  it('activates a clinic and shows its new state', async () => {
    const fixture = await open();
    byId<HTMLButtonElement>(fixture, 'activacion-7').click();
    await settle();
    fixture.detectChanges();

    expect(api.setClinicActive).toHaveBeenCalledWith(7, true);
    expect(text(row(fixture, 'demo-dos'))).toContain('Activa');
  });

  it('S5: resends the invitation of a clinic and shows the notice', async () => {
    const fixture = await open();
    openActions(fixture, 7);
    byId<HTMLButtonElement>(fixture, 'invitacion-accion-7').click();
    await settle();
    fixture.detectChanges();

    expect(api.resendAssistantVerification).toHaveBeenCalledWith(7);
    expect(text(el(fixture))).toContain(
      'Reenviamos la invitación al auxiliar de Clínica Demo Dos.',
    );
  });

  it('S5: shows the backend message when the resend fails', async () => {
    const fixture = await open();
    api.resendAssistantVerification.mockRejectedValueOnce(
      new ApiError(409, 'EMAIL_ALREADY_VERIFIED', 'El correo de este usuario ya está verificado.'),
    );
    openActions(fixture, 1);
    byId<HTMLButtonElement>(fixture, 'invitacion-accion-1').click();
    await settle();
    fixture.detectChanges();

    expect(text(row(fixture, 'villadent'))).toContain(
      'El correo de este usuario ya está verificado.',
    );
  });

  it('S5: tells the owner when the invitation did not leave, so it can resend it', async () => {
    withHost('https:', 'admin.agendapro.co');
    const fixture = await open();
    api.createClinic.mockResolvedValueOnce({
      id: 9,
      slug: 'sin-invitacion',
      name: 'Clínica Sin Invitación',
      shortName: 'Sin Invitación',
      timeZone: 'America/Bogota',
      countryCode: '57',
      active: true,
      customDomain: null,
      invitationDelivered: false,
      deletedAt: null,
      plan: 'PRO',
      planExpiresOn: null,
    });
    await createClinic(fixture, 'sin-invitacion', 'Clínica Sin Invitación');

    expect(text(el(fixture))).toContain(
      'La invitación del auxiliar no salió: reenvíala con «Reenviar invitación».',
    );
  });

  it('saves the custom domain of a clinic', async () => {
    const fixture = await open();
    openActions(fixture, 1);
    byId<HTMLButtonElement>(fixture, 'dominio-accion-1').click();
    fixture.detectChanges();
    typeInto(byId<HTMLInputElement>(fixture, 'dominio-1'), '  www.villadent.co  ');
    fixture.detectChanges();
    clickButton(row(fixture, 'villadent'), 'Guardar dominio');
    await settle();
    fixture.detectChanges();

    expect(api.setClinicDomain).toHaveBeenCalledWith(1, 'www.villadent.co');
    expect(text(row(fixture, 'villadent'))).toContain('www.villadent.co');
  });

  // S2/S3: the platform DTO has no domain-verification state, so a saved domain is
  // reported with the address the API answered and the existing helper builds.
  it('CP-RF14-37: shows the public site address after saving a custom domain', async () => {
    const fixture = await open();
    openActions(fixture, 1);
    byId<HTMLButtonElement>(fixture, 'dominio-accion-1').click();
    fixture.detectChanges();
    typeInto(byId<HTMLInputElement>(fixture, 'dominio-1'), '  www.villadent.co  ');
    fixture.detectChanges();
    clickButton(row(fixture, 'villadent'), 'Guardar dominio');
    await settle();
    fixture.detectChanges();

    expect(text(el(fixture))).toContain(
      'Guardamos el dominio propio de la clínica. Su sitio público es https://www.villadent.co.',
    );
  });

  it('CP-RF14-37: shows the subdomain address after clearing the custom domain', async () => {
    withHost('https:', 'admin.agendapro.co');
    const fixture = await open();
    openActions(fixture, 7);
    byId<HTMLButtonElement>(fixture, 'dominio-accion-7').click();
    fixture.detectChanges();
    typeInto(byId<HTMLInputElement>(fixture, 'dominio-7'), '');
    fixture.detectChanges();
    clickButton(row(fixture, 'demo-dos'), 'Guardar dominio');
    await settle();
    fixture.detectChanges();

    expect(api.setClinicDomain).toHaveBeenCalledWith(7, '');
    expect(text(el(fixture))).toContain(
      'Quitamos el dominio propio de la clínica. Su sitio público es https://demo-dos.agendapro.co.',
    );
  });

  it('CP-RF14-37: clears the custom domain without inventing an address the host cannot build', async () => {
    withHost('http:', 'localhost', '4200');
    const fixture = await open();
    openActions(fixture, 7);
    byId<HTMLButtonElement>(fixture, 'dominio-accion-7').click();
    fixture.detectChanges();
    typeInto(byId<HTMLInputElement>(fixture, 'dominio-7'), '');
    fixture.detectChanges();
    clickButton(row(fixture, 'demo-dos'), 'Guardar dominio');
    await settle();
    fixture.detectChanges();

    const page = text(el(fixture));
    expect(page).toContain('Quitamos el dominio propio de la clínica.');
    expect(page).not.toContain('Su sitio público');
    expect(page).not.toMatch(/null|undefined/);
  });

  it('keeps the stored domain and shows the message when another clinic owns the domain', async () => {
    const fixture = await open();
    api.setClinicDomain.mockRejectedValueOnce(
      new ApiError(409, 'CLINIC_DOMAIN_TAKEN', 'Ese dominio ya está registrado por otra clínica.'),
    );
    openActions(fixture, 7);
    byId<HTMLButtonElement>(fixture, 'dominio-accion-7').click();
    fixture.detectChanges();
    typeInto(byId<HTMLInputElement>(fixture, 'dominio-7'), 'www.villadent.co');
    fixture.detectChanges();
    clickButton(row(fixture, 'demo-dos'), 'Guardar dominio');
    await settle();
    fixture.detectChanges();

    expect(text(el(fixture))).toContain('Ese dominio ya está registrado por otra clínica.');
    expect(text(row(fixture, 'demo-dos'))).toContain('clinica-demo.com');
  });

  it('creates a clinic with its first auxiliary, closes the form and lists the new clinic', async () => {
    const fixture = await open();
    clickButton(el(fixture), 'Nueva clínica');
    fixture.detectChanges();

    const values: Record<string, string> = {
      'nueva-slug': 'demo-tres',
      'nueva-nombre': 'Clínica Demo Tres',
      'nueva-nombre-corto': 'Demo Tres',
      'nueva-prefijo': 'D3',
      'nueva-auxiliar-nombre': 'Auxiliar Demo Tres',
      'nueva-auxiliar-correo': 'auxiliar@demo-tres.co',
      'nueva-auxiliar-clave': 'clave-segura',
    };
    for (const [id, value] of Object.entries(values))
      typeInto(byId<HTMLInputElement>(fixture, id), value);
    fixture.detectChanges();
    clickButton(el(fixture), 'Crear clínica');
    await settle();
    fixture.detectChanges();

    // S1: el alta ya no envía la zona horaria ni el código de país; el backend los fija
    // en America/Bogota y 57, así que el payload que sale del formulario no los lleva.
    expect(api.createClinic).toHaveBeenCalledWith({
      slug: 'demo-tres',
      name: 'Clínica Demo Tres',
      shortName: 'Demo Tres',
      appointmentPrefix: 'D3',
      firstAssistant: {
        name: 'Auxiliar Demo Tres',
        email: 'auxiliar@demo-tres.co',
        password: 'clave-segura',
      },
    });
    expect(el(fixture).querySelector('#nueva-slug')).toBeNull();
    expect(text(row(fixture, 'demo-tres'))).toContain('Clínica Demo Tres');
    expect(text(el(fixture))).toContain('Creamos la clínica Clínica Demo Tres.');
  });

  // The owner of a new clinic has to know where the site of that clinic lives.
  it('S8: tells the owner the public address of the clinic it just created', async () => {
    withHost('http:', 'admin.localhost', '4200');
    const fixture = await open();
    await createClinic(fixture, 'prueba-e2e-01', 'Clínica Prueba E2E');

    expect(text(el(fixture))).toContain(
      'Creamos la clínica Clínica Prueba E2E. Su sitio público es http://prueba-e2e-01.localhost:4200.',
    );
  });

  it('S8: builds the address on the domain of the platform host', async () => {
    withHost('https:', 'admin.agendapro.co');
    const fixture = await open();
    await createClinic(fixture, 'mi-clinica', 'Mi Clínica');

    expect(text(el(fixture))).toContain('Su sitio público es https://mi-clinica.agendapro.co.');
  });

  // The panel also runs on hosts without a label to replace (a bare `localhost`, an
  // IPv4). There is no domain to build the address from, but the owner still has to
  // learn where the site of the clinic it just created lives.
  it('S8: names the clinic slug when the host has no label to replace', async () => {
    for (const hostname of ['localhost', '192.168.1.10']) {
      withHost('http:', hostname, '4200');
      const fixture = await open();
      await createClinic(fixture, 'mi-clinica', 'Mi Clínica');
      const notice = text(el(fixture));
      expect(notice).toContain(
        'Creamos la clínica Mi Clínica. Su sitio público se publica con el identificador mi-clinica.',
      );
      // Never an empty or malformed address: no invented host and no `null` in it.
      expect(notice).not.toMatch(/null|undefined/);
      expect(notice).not.toMatch(/https?:\/\//);
    }
  });

  it('keeps the form open and shows the message when the slug is already taken', async () => {
    const fixture = await open();
    api.createClinic.mockRejectedValueOnce(
      new ApiError(409, 'CLINIC_SLUG_TAKEN', 'Ya existe una clínica con ese identificador.'),
    );
    clickButton(el(fixture), 'Nueva clínica');
    fixture.detectChanges();

    const values: Record<string, string> = {
      'nueva-slug': 'villadent',
      'nueva-nombre': 'Otra Villadent',
      'nueva-nombre-corto': 'Otra',
      'nueva-prefijo': 'OV',
      'nueva-auxiliar-nombre': 'Auxiliar Otra',
      'nueva-auxiliar-correo': 'auxiliar@otra.co',
      'nueva-auxiliar-clave': 'clave-segura',
    };
    for (const [id, value] of Object.entries(values))
      typeInto(byId<HTMLInputElement>(fixture, id), value);
    fixture.detectChanges();
    clickButton(el(fixture), 'Crear clínica');
    await settle();
    fixture.detectChanges();

    expect(text(el(fixture))).toContain('Ya existe una clínica con ese identificador.');
    expect(el(fixture).querySelector('#nueva-slug')).not.toBeNull();
  });

  // S8: the token never comes back from the API and the screen never renders it again.
  it('saves the WhatsApp credentials without ever rendering the token again', async () => {
    const fixture = await open();
    openActions(fixture, 7);
    byId<HTMLButtonElement>(fixture, 'whatsapp-accion-7').click();
    fixture.detectChanges();

    typeInto(byId<HTMLInputElement>(fixture, 'whatsapp-numero-id'), '1234567890');
    typeInto(byId<HTMLInputElement>(fixture, 'whatsapp-negocio'), '573001112233');
    typeInto(byId<HTMLInputElement>(fixture, 'whatsapp-token'), 'EAAB-secreto');
    typeInto(byId<HTMLInputElement>(fixture, 'whatsapp-plantilla'), 'recordatorio_cita');
    typeInto(
      byId<HTMLInputElement>(fixture, 'whatsapp-plantilla-confirmacion'),
      'confirmacion_cita',
    );
    fixture.detectChanges();
    clickButton(el(fixture), 'Guardar credenciales');
    await settle();
    fixture.detectChanges();

    expect(api.saveClinicWhatsApp).toHaveBeenCalledWith(7, {
      phoneNumberId: '1234567890',
      businessNumber: '573001112233',
      token: 'EAAB-secreto',
      reminderTemplate: 'recordatorio_cita',
      confirmationTemplate: 'confirmacion_cita',
      verificationTemplate: null,
      templateLanguage: 'es',
    });
    expect(text(el(fixture))).toContain('El token no se vuelve a mostrar.');
    expect(text(el(fixture))).toContain('573001112233');
    expect(text(el(fixture))).toContain('recordatorio_cita');
    // The form is closed, so not even an input value keeps the secret on screen.
    expect(el(fixture).querySelector('#whatsapp-token')).toBeNull();
    expect(el(fixture).innerHTML).not.toContain('EAAB-secreto');
  });

  it('reopens the WhatsApp form empty, asking for the token again', async () => {
    const fixture = await open();
    openActions(fixture, 7);
    byId<HTMLButtonElement>(fixture, 'whatsapp-accion-7').click();
    fixture.detectChanges();
    typeInto(byId<HTMLInputElement>(fixture, 'whatsapp-numero-id'), '1234567890');
    typeInto(byId<HTMLInputElement>(fixture, 'whatsapp-negocio'), '573001112233');
    typeInto(byId<HTMLInputElement>(fixture, 'whatsapp-token'), 'EAAB-secreto');
    typeInto(byId<HTMLInputElement>(fixture, 'whatsapp-plantilla'), 'recordatorio_cita');
    typeInto(
      byId<HTMLInputElement>(fixture, 'whatsapp-plantilla-confirmacion'),
      'confirmacion_cita',
    );
    fixture.detectChanges();
    clickButton(el(fixture), 'Guardar credenciales');
    await settle();
    fixture.detectChanges();

    byId<HTMLButtonElement>(fixture, 'whatsapp-accion-7').click();
    fixture.detectChanges();

    expect(byId<HTMLInputElement>(fixture, 'whatsapp-token').value).toBe('');
    expect(text(el(fixture))).toContain(
      'El token no se vuelve a mostrar después de guardar: si necesitas cambiarlo, escribe uno nuevo.',
    );
  });

  // S4: the application password never comes back from the API and the screen never renders it again.
  it('saves the SMTP credentials without ever rendering the application password again', async () => {
    const fixture = await open();
    openActions(fixture, 7);
    byId<HTMLButtonElement>(fixture, 'correo-accion-7').click();
    fixture.detectChanges();

    typeInto(byId<HTMLInputElement>(fixture, 'correo-servidor'), 'smtp.gmail.com');
    typeInto(byId<HTMLInputElement>(fixture, 'correo-puerto'), '587');
    typeInto(byId<HTMLInputElement>(fixture, 'correo-usuario'), 'clinica@villadent.co');
    typeInto(byId<HTMLInputElement>(fixture, 'correo-contrasena'), 'abcd efgh ijkl mnop');
    typeInto(byId<HTMLInputElement>(fixture, 'correo-remitente'), 'citas@villadent.co');
    fixture.detectChanges();
    clickButton(row(fixture, 'demo-dos'), 'Guardar credenciales');
    await settle();
    fixture.detectChanges();

    expect(api.saveClinicEmail).toHaveBeenCalledWith(7, {
      host: 'smtp.gmail.com',
      port: 587,
      user: 'clinica@villadent.co',
      secret: 'abcd efgh ijkl mnop',
      sender: 'citas@villadent.co',
      senderName: null,
    });
    expect(text(el(fixture))).toContain('El secreto no se vuelve a mostrar.');
    expect(text(row(fixture, 'demo-dos'))).toContain('citas@villadent.co');
    expect(text(row(fixture, 'demo-dos'))).toContain('smtp.gmail.com');
    // The form is closed, so not even an input value keeps the secret on screen.
    expect(el(fixture).querySelector('#correo-contrasena')).toBeNull();
    expect(el(fixture).innerHTML).not.toContain('abcd efgh ijkl mnop');
  });

  it('reopens the SMTP form empty, asking for the application password again', async () => {
    const fixture = await open();
    openActions(fixture, 7);
    byId<HTMLButtonElement>(fixture, 'correo-accion-7').click();
    fixture.detectChanges();
    typeInto(byId<HTMLInputElement>(fixture, 'correo-servidor'), 'smtp.gmail.com');
    typeInto(byId<HTMLInputElement>(fixture, 'correo-puerto'), '587');
    typeInto(byId<HTMLInputElement>(fixture, 'correo-usuario'), 'clinica@villadent.co');
    typeInto(byId<HTMLInputElement>(fixture, 'correo-contrasena'), 'abcd efgh ijkl mnop');
    typeInto(byId<HTMLInputElement>(fixture, 'correo-remitente'), 'citas@villadent.co');
    fixture.detectChanges();
    clickButton(row(fixture, 'demo-dos'), 'Guardar credenciales');
    await settle();
    fixture.detectChanges();

    byId<HTMLButtonElement>(fixture, 'correo-accion-7').click();
    fixture.detectChanges();

    expect(byId<HTMLInputElement>(fixture, 'correo-contrasena').value).toBe('');
    expect(text(el(fixture))).toContain(
      'El secreto no se vuelve a mostrar después de guardar: si necesitas cambiarlo, escribe uno nuevo.',
    );
  });

  it('shows a load failure with a way to try again', async () => {
    api.platformClinics.mockRejectedValueOnce(new ApiError(500, null, 'Falla'));
    const fixture = await open();

    expect(text(el(fixture))).toContain('No pudimos cargar las clínicas. Intenta de nuevo.');
    clickButton(el(fixture), 'Reintentar');
    await settle();
    fixture.detectChanges();

    expect(text(row(fixture, 'villadent'))).toContain('Centro Odontológico Villadent');
  });
  it('S8: leaves the canvas padding to the platform shell', async () => {
    const fixture = await open();

    const host = el(fixture);
    expect(host.className).toContain('flex');
    expect(host.className).toContain('gap-6');
    expect(host.className).not.toContain('px-4');
  });

  it('summarizes how many clinics there are and how many are active', async () => {
    const fixture = await open();

    expect(text(el(fixture))).toContain('2 clínicas · 1 activa');
  });

  it('discloses the secondary actions on demand and announces the state', async () => {
    const fixture = await open();
    const trigger = byId<HTMLButtonElement>(fixture, 'gestionar-1');

    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(el(fixture).querySelector('#acciones-1')).toBeNull();

    openActions(fixture, 1);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(el(fixture).querySelector('#acciones-1')).not.toBeNull();
  });

  it('keeps a failure on the row that asked for it', async () => {
    const fixture = await open();
    api.resendAssistantVerification.mockRejectedValueOnce(
      new ApiError(409, 'EMAIL_ALREADY_VERIFIED', 'El correo de este usuario ya está verificado.'),
    );
    openActions(fixture, 7);
    byId<HTMLButtonElement>(fixture, 'invitacion-accion-7').click();
    await settle();
    fixture.detectChanges();

    expect(text(row(fixture, 'demo-dos'))).toContain(
      'El correo de este usuario ya está verificado.',
    );
    expect(text(row(fixture, 'villadent'))).not.toContain(
      'El correo de este usuario ya está verificado.',
    );
  });

  it('offers a way to create the first clinic when there are none', async () => {
    api.clinics = [];
    const fixture = await open();

    expect(text(el(fixture))).toContain('Aún no hay clínicas');
    expect(el(fixture).querySelector('#nueva-clinica')).toBeNull();

    byId<HTMLButtonElement>(fixture, 'nueva-clinica-vacia').click();
    fixture.detectChanges();

    expect(el(fixture).querySelector('app-clinic-create-form')).not.toBeNull();
  });

  it('moves focus into an opened form and back to its trigger on cancel', async () => {
    const fixture = await open();
    openActions(fixture, 7);
    byId<HTMLButtonElement>(fixture, 'whatsapp-accion-7').click();
    fixture.detectChanges();
    await settle();

    expect(document.activeElement?.id).toBe('whatsapp-numero-id');

    clickButton(row(fixture, 'demo-dos'), 'Cancelar');
    fixture.detectChanges();
    await settle();

    expect(document.activeElement?.id).toBe('whatsapp-accion-7');
  });

  it('closes the new clinic form on «Cancelar», creating nothing and discarding what was typed', async () => {
    const fixture = await open();
    clickButton(el(fixture), 'Nueva clínica');
    fixture.detectChanges();
    typeInto(byId<HTMLInputElement>(fixture, 'nueva-slug'), 'clinica-abandonada');
    typeInto(byId<HTMLInputElement>(fixture, 'nueva-nombre'), 'Clínica Abandonada');
    fixture.detectChanges();

    clickButton(el(fixture), 'Cancelar');
    await settle();
    fixture.detectChanges();

    expect(el(fixture).querySelector('app-clinic-create-form')).toBeNull();
    expect(api.createClinic).not.toHaveBeenCalled();
    expect(text(el(fixture))).not.toContain('Clínica Abandonada');

    clickButton(el(fixture), 'Nueva clínica');
    fixture.detectChanges();

    expect(byId<HTMLInputElement>(fixture, 'nueva-slug').value).toBe('');
    expect(byId<HTMLInputElement>(fixture, 'nueva-nombre').value).toBe('');
  });

  // S2/S3/S4 — offboarding: export the copy, then delete a suspended clinic by typing its slug.
  it('CP-RF16-08: hides the offboarding actions for an active clinic', async () => {
    const fixture = await open();
    openActions(fixture, VILLADENT.id);

    expect(el(fixture).querySelector(`#exportar-${VILLADENT.id}`)).toBeNull();
    expect(el(fixture).querySelector(`#eliminar-accion-${VILLADENT.id}`)).toBeNull();
  });

  it('CP-RF16-08: offers export and delete for a suspended clinic', async () => {
    const fixture = await open();
    openActions(fixture, DEMO.id);

    expect(text(row(fixture, DEMO.slug))).toContain('Exportar datos');
    expect(text(row(fixture, DEMO.slug))).toContain('Eliminar clínica');

    byId<HTMLButtonElement>(fixture, `eliminar-accion-${DEMO.id}`).click();
    fixture.detectChanges();

    const dialog = el(fixture).querySelector('app-modal');
    expect(dialog).not.toBeNull();
    expect(text(dialog as HTMLElement)).toContain('Eliminar definitivamente');
    expect(text(dialog as HTMLElement)).toContain(
      'Escribe el slug de la clínica para confirmar',
    );
    expect(byId<HTMLButtonElement>(fixture, `eliminar-confirmar-${DEMO.id}`).disabled).toBe(true);
  });

  it('CP-RF16-08: keeps the confirmation disabled until the slug matches', async () => {
    const fixture = await open();
    openActions(fixture, DEMO.id);
    byId<HTMLButtonElement>(fixture, `eliminar-accion-${DEMO.id}`).click();
    fixture.detectChanges();

    const confirm = byId<HTMLButtonElement>(fixture, `eliminar-confirmar-${DEMO.id}`);
    typeInto(byId<HTMLInputElement>(fixture, `eliminar-slug-${DEMO.id}`), 'demo');
    fixture.detectChanges();
    expect(confirm.disabled).toBe(true);

    typeInto(byId<HTMLInputElement>(fixture, `eliminar-slug-${DEMO.id}`), DEMO.slug);
    fixture.detectChanges();
    expect(confirm.disabled).toBe(false);
  });

  it('CP-RF16-08: deletes the clinic after the slug is typed', async () => {
    const fixture = await open();
    openActions(fixture, DEMO.id);
    byId<HTMLButtonElement>(fixture, `eliminar-accion-${DEMO.id}`).click();
    fixture.detectChanges();
    typeInto(byId<HTMLInputElement>(fixture, `eliminar-slug-${DEMO.id}`), DEMO.slug);
    fixture.detectChanges();
    byId<HTMLButtonElement>(fixture, `eliminar-confirmar-${DEMO.id}`).click();
    await settle();
    fixture.detectChanges();

    expect(api.deletePlatformClinic).toHaveBeenCalledWith(DEMO.id, DEMO.slug);
    expect(text(row(fixture, DEMO.slug))).toContain('Eliminada');
    expect(el(fixture).querySelector(`#gestionar-${DEMO.id}`)).toBeNull();
    expect(text(el(fixture))).toContain('Clínica eliminada.');
  });

  it('CP-RF16-08: shows the backend message when the deletion is rejected', async () => {
    const fixture = await open();
    api.deletePlatformClinic.mockRejectedValueOnce(
      new ApiError(409, 'CLINIC_ACTIVE', 'Suspende la clínica antes de eliminarla.'),
    );
    openActions(fixture, DEMO.id);
    byId<HTMLButtonElement>(fixture, `eliminar-accion-${DEMO.id}`).click();
    fixture.detectChanges();
    typeInto(byId<HTMLInputElement>(fixture, `eliminar-slug-${DEMO.id}`), DEMO.slug);
    fixture.detectChanges();
    byId<HTMLButtonElement>(fixture, `eliminar-confirmar-${DEMO.id}`).click();
    await settle();
    fixture.detectChanges();

    const dialog = el(fixture).querySelector('app-modal');
    expect(text(dialog as HTMLElement)).toContain('Suspende la clínica antes de eliminarla.');
    expect(text(row(fixture, DEMO.slug))).not.toContain('Eliminada');
  });

  it('CP-RF16-08: downloads the clinic export as clinica-{slug}.json', async () => {
    const fixture = await open();
    const createObjectUrl = vi.fn(() => 'blob:clinica');
    const revokeObjectUrl = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectUrl;
    URL.revokeObjectURL = revokeObjectUrl;
    let downloaded = '';
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloaded = this.download;
      });

    try {
      openActions(fixture, DEMO.id);
      byId<HTMLButtonElement>(fixture, `exportar-${DEMO.id}`).click();
      await settle();
      fixture.detectChanges();

      expect(api.exportPlatformClinic).toHaveBeenCalledWith(DEMO.id);
      expect(createObjectUrl).toHaveBeenCalled();
      expect(click).toHaveBeenCalled();
      expect(downloaded).toBe(`clinica-${DEMO.slug}.json`);
      expect(revokeObjectUrl).toHaveBeenCalled();
    } finally {
      click.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('CP-RF16-08: renders a clinic already deleted by the backend without actions', async () => {
    api.clinics = [{ ...DEMO, deletedAt: '2026-01-01T00:00:00Z' }];
    const fixture = await open();

    expect(text(row(fixture, DEMO.slug))).toContain('Eliminada');
    expect(el(fixture).querySelector(`#gestionar-${DEMO.id}`)).toBeNull();
    expect(el(fixture).querySelector(`#activacion-${DEMO.id}`)).toBeNull();
    expect(el(fixture).querySelector(`#visitar-${DEMO.id}`)).toBeNull();
  });

  it('CP-RF19-03: shows the plan and its expiry in the clinics list', async () => {
    const fixture = await open();

    const pro = text(row(fixture, 'villadent'));
    expect(pro).toContain('Pro');
    expect(pro).toContain('31/01/2027');
    const gratis = text(row(fixture, 'demo-dos'));
    expect(gratis).toContain('Gratis');
    expect(gratis).not.toContain('Vence');
  });

  it('CP-RF19-03: changes a clinic to Pro with an expiry date', async () => {
    const fixture = await open();
    openActions(fixture, DEMO.id);
    byId<HTMLButtonElement>(fixture, `plan-accion-${DEMO.id}`).click();
    fixture.detectChanges();
    byId<HTMLInputElement>(fixture, `plan-pro-${DEMO.id}`).click();
    fixture.detectChanges();
    typeInto(byId<HTMLInputElement>(fixture, `plan-vencimiento-${DEMO.id}`), '2027-06-30');
    fixture.detectChanges();
    clickButton(row(fixture, DEMO.slug), 'Guardar plan');
    await settle();
    fixture.detectChanges();

    expect(api.setClinicPlan).toHaveBeenCalledWith(DEMO.id, {
      plan: 'PRO',
      expiresOn: '2027-06-30',
    });
    const rowText = text(row(fixture, DEMO.slug));
    expect(rowText).toContain('Pro');
    expect(rowText).toContain('30/06/2027');
    expect(text(el(fixture))).toContain('Actualizamos el plan de la clínica.');
  });

  it('CP-RF19-03: downgrades a clinic to Gratis and clears the expiry', async () => {
    const fixture = await open();
    openActions(fixture, VILLADENT.id);
    byId<HTMLButtonElement>(fixture, `plan-accion-${VILLADENT.id}`).click();
    fixture.detectChanges();
    byId<HTMLInputElement>(fixture, `plan-gratis-${VILLADENT.id}`).click();
    fixture.detectChanges();
    clickButton(row(fixture, VILLADENT.slug), 'Guardar plan');
    await settle();
    fixture.detectChanges();

    expect(api.setClinicPlan).toHaveBeenCalledWith(VILLADENT.id, {
      plan: 'GRATIS',
      expiresOn: null,
    });
    const rowText = text(row(fixture, VILLADENT.slug));
    expect(rowText).toContain('Gratis');
    expect(rowText).not.toContain('Vence');
  });

  it('CP-RF19-03: shows the backend message when the plan change is rejected', async () => {
    const fixture = await open();
    api.setClinicPlan.mockRejectedValueOnce(
      new ApiError(400, 'PLAN_EXPIRY_REQUIRED', 'Indica la fecha de vencimiento del plan Pro.'),
    );
    openActions(fixture, DEMO.id);
    byId<HTMLButtonElement>(fixture, `plan-accion-${DEMO.id}`).click();
    fixture.detectChanges();
    clickButton(row(fixture, DEMO.slug), 'Guardar plan');
    await settle();
    fixture.detectChanges();

    expect(text(row(fixture, DEMO.slug))).toContain(
      'Indica la fecha de vencimiento del plan Pro.',
    );
  });

  it('CP-RNF08-02: shows each clinic metrics and its last staff access', async () => {
    const fixture = await open();

    expect(api.platformClinicMetrics).toHaveBeenCalledWith(VILLADENT.id);
    expect(api.platformClinicMetrics).toHaveBeenCalledWith(DEMO.id);

    const villadent = row(fixture, VILLADENT.slug).querySelector('dl');
    if (!villadent) throw new Error('No metrics for villadent');
    expect(villadent.getAttribute('aria-label')).toBe(
      'Métricas de Centro Odontológico Villadent',
    );
    const villadentText = text(villadent);
    expect(villadentText).toContain('Citas este mes');
    expect(villadentText).toMatch(/Citas este mes\s*4/);
    expect(villadentText).toMatch(/Pacientes\s*12/);
    expect(villadentText).toMatch(/Odontólogos activos\s*2/);
    expect(villadentText).toContain('Recordatorios enviados (30 días)');
    expect(villadentText).toMatch(/Recordatorios enviados \(30 días\)\s*30/);
    expect(villadentText).toMatch(/Recordatorios fallidos \(30 días\)\s*1/);
    expect(villadentText).toContain('Último acceso del personal');
    // 15:04 UTC is 10:04 in America/Bogota.
    expect(villadentText).toContain('08/12/2026 10:04');

    const demo = row(fixture, DEMO.slug).querySelector('dl');
    if (!demo) throw new Error('No metrics for demo');
    expect(text(demo)).toContain('Sin accesos');
  });
});
