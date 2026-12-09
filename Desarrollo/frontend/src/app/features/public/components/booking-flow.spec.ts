import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import { createFakeStore, DENTISTS, FakeStore, PROCEDURES, provideFakeStore } from '../../../shared/testing/fake-store';
import { provideFakeClinicConfig } from '../../../shared/testing/clinic-config.fixture';
import { clickButton, getByText, settle, text, typeInto } from '../../../shared/testing/dom';
import { formatCop } from '../../../shared/booking/slot-picker';
import { BookingFlow } from './booking-flow';

// Wednesday 2026-10-14 09:10; Thursday 15 at 10:00 is free for Dra. Villamizar (d1).
const NOW = new Date(2026, 9, 14, 9, 10);
const WHATSAPP_URL = 'https://wa.me/573160992256?text=Mi%20c%C3%B3digo';

type FakeApi = {
  startPhoneVerification: ReturnType<typeof vi.fn>;
  exchangeVerificationToken: ReturnType<typeof vi.fn>;
};

describe('BookingFlow', () => {
  let fixture: ComponentFixture<BookingFlow>;
  let el: HTMLElement;
  let store: FakeStore;
  let api: FakeApi;

  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    vi.spyOn(window, 'open').mockImplementation(() => null);
    store = createFakeStore({ now: NOW });
    // The store converts the ids to numbers for the API, so the catalogs keep the numeric suffix.
    store.dentistsState.set(DENTISTS.map((dentist) => ({ ...dentist, id: dentist.id.slice(1) })));
    store.proceduresState.set(PROCEDURES.map((procedure) => ({ ...procedure, id: procedure.id.slice(1) })));
    api = {
      startPhoneVerification: vi.fn(async () => ({
        verificationId: 'v-1',
        code: '482913',
        whatsappUrl: WHATSAPP_URL,
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
      })),
      exchangeVerificationToken: vi.fn(async () => ({ verificationToken: 'vt-1', activeAppointment: false })),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideFakeStore(store), { provide: ClinicApi, useValue: api }, provideFakeClinicConfig()],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  function create(): void {
    fixture = TestBed.createComponent(BookingFlow);
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  }

  /** Renders, lets the fake store's promises resolve, and renders the result. */
  async function refresh(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();
  }

  async function click(selector: string, label: string): Promise<void> {
    getByText<HTMLButtonElement>(el, selector, label).click();
    await refresh();
  }

  async function pickSlot(): Promise<void> {
    const procedure = el.querySelector<HTMLSelectElement>('#sp-proc-select') as HTMLSelectElement;
    procedure.value = store.procedures()[0].id;
    procedure.dispatchEvent(new Event('change'));
    await refresh();
    await click('[aria-label="Odontólogo"] button', 'Dra. Laura Villamizar');
    await click('[aria-label="Día"] button', '15');
    await click('[aria-label="Horarios de la mañana"] button', '10:00 AM');
  }

  async function fillPatient(name: string, phone: string): Promise<void> {
    typeInto(el.querySelector('#pac-nombre') as HTMLInputElement, name);
    fixture.detectChanges();
    typeInto(el.querySelector('#pac-telefono') as HTMLInputElement, phone);
    fixture.detectChanges();
    clickButton(el, 'Continuar');
    await refresh();
  }

  /** Starts the verification and lets the first poll answer (verified by default). */
async function verifyPhone(): Promise<void> {
  clickButton(el, 'Verificar por WhatsApp');
  await refresh();
}

async function acceptConsent(): Promise<void> {
  const box = el.querySelector('#booking-consent') as HTMLInputElement;
  box.click();
  await refresh();
}

  it('starts on step 1 with the continue button focusable and explained', () => {
    create();
    expect(el.querySelector('h1')?.textContent).toContain('Elige tu horario');
    expect(text(el)).toContain('Empieza por el procedimiento y elige al odontólogo que lo realiza.');
    const button = getByText<HTMLButtonElement>(el, 'button', 'Continuar');
    expect(button.disabled).toBe(false);
    // The control is enabled and validates on click (CP-RNF02-02): it is not disabled.
    expect(button.hasAttribute('aria-disabled')).toBe(false);
    const describedBy = button.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(el.querySelector(`#${describedBy}`)?.textContent).toContain('odontólogo');
    expect(el.querySelector('li[aria-current="step"]')?.textContent).toContain('Elige tu horario');
  });

  it('draws a single three-step bar stepper with the flow labels', () => {
    create();
    const steppers = el.querySelectorAll('ol[aria-label="Progreso"]');
    expect(steppers).toHaveLength(1);
    const items = Array.from(steppers[0].querySelectorAll('li'));
    expect(items).toHaveLength(3);
    const labels = items.map((li) => text(li));
    expect(labels[0]).toContain('Elige tu horario');
    expect(labels[1]).toContain('Tus datos');
    expect(labels[2]).toContain('Confirma tu cita');
    expect(items[0].getAttribute('aria-current')).toBe('step');
    expect(items[1].getAttribute('aria-current')).toBeNull();
  });

  it('puts the live summary ticket next to the step panel', () => {
    create();
    const ticket = el.querySelector('aside[aria-label="Resumen de tu cita"]') as HTMLElement | null;
    expect(ticket).not.toBeNull();
    expect(text(ticket as HTMLElement)).toContain('Resumen de tu cita');
    expect(text(ticket as HTMLElement)).toContain('Por definir');
  });

  it('updates the ticket once the visitor picks a slot', async () => {
    create();
    await pickSlot();
    const ticket = el.querySelector('aside[aria-label="Resumen de tu cita"]') as HTMLElement;
    expect(text(ticket)).toContain('Limpieza');
    expect(text(ticket)).toContain(formatCop(30000).replace(/\s+/g, ' '));
    expect(text(ticket)).toContain('Dra. Laura Villamizar');
    expect(text(ticket)).toContain('15/10/2026');
    expect(text(ticket)).toContain('10:00 AM');
    expect(text(ticket)).toContain('30 min');
  });

  it('announces the requirement in a live region when continuing with an incomplete selection', () => {
    create();
    getByText<HTMLButtonElement>(el, 'button', 'Continuar').click();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Selecciona el procedimiento, el odontólogo, el día y la hora para continuar.',
    );
  });

  it('CP-RNF02-02: keeps incomplete selection feedback next to the focused action', () => {
    create();
    const button = getByText<HTMLButtonElement>(el, 'button', 'Continuar');
    button.focus();
    button.click();
    fixture.detectChanges();
    const alerts = el.querySelectorAll('[role="alert"]');
    expect(alerts).toHaveLength(1);
    expect(alerts[0].textContent?.trim()).toBe(
      'Selecciona el procedimiento, el odontólogo, el día y la hora para continuar.',
    );
    expect(button.previousElementSibling).toBe(alerts[0]);
    expect(document.activeElement).toBe(button);
    expect(text(el.querySelector('h1')!)).toBe('Elige tu horario');
  });

  it('moves focus to the step heading on step change', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await refresh();
    expect(document.activeElement?.tagName).toBe('H1');
    expect(document.activeElement?.textContent).toContain('Tus datos');
  });

  it('hides decorative icons from assistive technology and avoids hard-coded colors', () => {
    create();
    const svgs = Array.from(el.querySelectorAll('svg'));
    expect(svgs.length).toBeGreaterThan(0);
    for (const svg of svgs) {
      expect(svg.getAttribute('aria-hidden') === 'true' || svg.closest('[aria-hidden="true"]') !== null).toBe(true);
    }
    expect(el.innerHTML).not.toContain('oklch');
  });

  it('books an appointment through the three steps', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    expect(el.querySelector('h1')?.textContent).toContain('Tus datos');
    expect(text(el)).toContain(
      '10 dígitos. Lo verificaremos por WhatsApp y a este número enviaremos el recordatorio.',
    );

    await fillPatient('Ana Pérez', '300 999 8877');
    expect(el.querySelector('h1')?.textContent).toContain('Confirma tu cita');
    expect(text(el)).toContain('Revisa que todo esté correcto antes de confirmar.');
    expect(text(el)).toContain('el día anterior (14/10/2026) a las 6:00 PM');
    expect(getByText<HTMLButtonElement>(el, 'button', 'Verificar por WhatsApp')).toBeTruthy();

    await verifyPhone();
    await acceptConsent();
    expect(api.startPhoneVerification).toHaveBeenCalledWith('3009998877');
    expect(api.exchangeVerificationToken).toHaveBeenCalledWith('v-1');
    const confirmButton = getByText<HTMLButtonElement>(el, 'button', 'Confirmar cita');
    expect(confirmButton.className).toContain('flex-1');
    expect(confirmButton.className).toContain('min-h-16');
    confirmButton.click();
    await refresh();

    // The store owns the public booking and the conflict mapping; the flow only adds the token.
    expect(store.createAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        dentistId: '1',
        procedureId: '1',
        date: '2026-10-15',
        time: '10:00',
        patientPhone: '3009998877',
        patientName: 'Ana Pérez',
        origin: 'Web',
        verificationToken: 'vt-1',
        dataConsent: true,
      }),
    );
    expect(text(el)).toContain('¡Tu cita quedó agendada!');
    expect(text(el)).toContain('Guarda este código: VD-3000');
    expect(text(el)).toContain('Apenas agendes te enviamos una confirmación por WhatsApp');
    expect(text(el)).toContain('Además, recibirás un recordatorio');
    // The confirmation paints its own summary; the live ticket is not repeated there.
    expect(el.querySelector('aside[aria-label="Resumen de tu cita"]')).toBeNull();
  });

  // E7/#5: step 2 asked for the patient's data with nothing on the screen saying which
  // appointment that data belonged to; the full summary only appeared on step 3.
  it('#5: recalls the chosen appointment on step 2, before the patient writes anything', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();

    const reminder = el.querySelector('#booking-eleccion') as HTMLElement;
    expect(reminder).not.toBeNull();
    expect(text(reminder)).toContain('Limpieza');
    expect(text(reminder)).toContain('30 min');
    expect(text(reminder)).toContain('Dra. Laura Villamizar');
    expect(text(reminder)).toContain('15/10/2026');
    expect(text(reminder)).toContain('10:00 AM');
    // It is a reminder, not the summary: the appointment summary stays on step 3.
    // The only description list on step 2 belongs to the live ticket.
    const summaries = Array.from(el.querySelectorAll('dl'));
    expect(summaries.every((dl) => dl.closest('aside[aria-label="Resumen de tu cita"]') !== null)).toBe(true);
    // And it comes before the form that asks for the patient's data.
    const form = el.querySelector('#pac-nombre') as HTMLElement;
    expect(reminder.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('CP-RNF03-06: links the privacy policy from the patient data step', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();

    expect(el.querySelector('h1')?.textContent).toContain('Tus datos');
    expect(text(el)).toContain(
      'Al continuar aceptas el tratamiento de tus datos según la Política de privacidad.',
    );

    const link = Array.from(el.querySelectorAll('a')).find(
      (anchor) => text(anchor) === 'Política de privacidad',
    );
    expect(link?.getAttribute('href')).toBe('/privacidad');
  });

  it('CP-RF16-01: shows an unchecked consent box with a privacy link on the final step', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '3009998877');

    const box = el.querySelector('#booking-consent') as HTMLInputElement;
    expect(box).not.toBeNull();
    expect(box.type).toBe('checkbox');
    expect(box.checked).toBe(false);
    expect(text(el)).toContain(
      'Autorizo el tratamiento de mis datos personales y el envío de mensajes por WhatsApp según la',
    );
    const link = Array.from(el.querySelectorAll('a')).find(
      (anchor) => text(anchor) === 'política de privacidad',
    );
    expect(link?.getAttribute('href')).toBe('/privacidad');
  });

  it('CP-RF16-01: blocks booking until the patient authorizes data processing', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '3009998877');
    await verifyPhone();

    clickButton(el, 'Confirmar cita');
    await refresh();

    expect(store.createAppointment).not.toHaveBeenCalled();
    const error = el.querySelector('#booking-consent-error') as HTMLElement;
    expect(error).not.toBeNull();
    expect(error.getAttribute('role')).toBe('alert');
    expect(text(error)).toContain('Debes autorizar el tratamiento de tus datos para agendar la cita.');
    const box = el.querySelector('#booking-consent') as HTMLInputElement;
    expect(box.getAttribute('aria-describedby')).toBe('booking-consent-error');
    expect(box.getAttribute('aria-invalid')).toBe('true');

    box.click();
    fixture.detectChanges();
    expect(box.getAttribute('aria-describedby')).toBeNull();
    expect(el.querySelector('#booking-consent-error')).toBeNull();
  });

  it('keeps the patient on step 2 while the data is invalid', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana', '123');
    expect(el.querySelector('h1')?.textContent).toContain('Tus datos');
    expect(text(el)).toContain('Escribe nombre y apellido.');
    expect(text(el)).toContain('El celular debe tener 10 dígitos.');
  });

  it('blocks a phone that already has an active appointment', async () => {
    store.createAppointment.mockResolvedValue({ ok: false, reason: 'cita-activa' });
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Rosa Elvira Jaimes', '313 555 6677');
    await verifyPhone();
    await acceptConsent();
    clickButton(el, 'Confirmar cita');
    await refresh();

    expect(text(el)).toContain('Ya tienes una cita programada');
    expect(text(el)).toContain('Con el celular 313 555 6677 ya existe una cita activa.');
    expect(text(el)).toContain('Usa el enlace personal de tu recordatorio para reprogramarla o cancelarla.');
  });

  it('CP-RF07-06: warns about the active appointment as soon as the phone is verified', async () => {
    api.exchangeVerificationToken.mockResolvedValue({ verificationToken: 'vt-1', activeAppointment: true });
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Rosa Elvira Jaimes', '313 555 6677');
    await verifyPhone();

    expect(text(el)).toContain('Ya tienes una cita programada');
    expect(text(el)).toContain('Con el celular 313 555 6677 ya existe una cita activa.');
    expect(el.textContent).not.toContain('Confirmar cita');
    expect(store.createAppointment).not.toHaveBeenCalled();
  });

  it('CP-RF07-06: keeps the confirmation step when the verified phone has no active appointment', async () => {
    api.exchangeVerificationToken.mockResolvedValue({ verificationToken: 'vt-1', activeAppointment: false });
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Rosa Elvira Jaimes', '313 555 6677');
    await verifyPhone();

    expect(text(el)).toContain('Número verificado');
    expect(getByText<HTMLButtonElement>(el, 'button', 'Confirmar cita').disabled).toBe(false);
  });

  it('returns to step 1 with the conflict message when the slot was just taken', async () => {
    store.createAppointment.mockResolvedValue({ ok: false, reason: 'conflicto' });
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');

    await verifyPhone();
    await acceptConsent();
    clickButton(el, 'Confirmar cita');
    await refresh();

    expect(el.querySelector('h1')?.textContent).toContain('Elige tu horario');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Este horario acaba de ser ocupado. Por favor elige otro.',
    );
  });

  // Outside the clinic hours the server names the weekday and the real windows, so the
  // flow must repeat that message instead of the taken-slot or the connection wording.
  it('returns to step 1 with the server out-of-hours message when the clinic is closed', async () => {
    const outOfHours = 'La clínica no atiende a esa hora: lunes 08:00-12:00 y 14:00-18:00.';
    store.createAppointment.mockResolvedValue({ ok: false, reason: 'fuera-de-horario', message: outOfHours });
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');

    await verifyPhone();
    await acceptConsent();
    clickButton(el, 'Confirmar cita');
    await refresh();

    expect(el.querySelector('h1')?.textContent).toContain('Elige tu horario');
    const alerts = Array.from(el.querySelectorAll('[role="alert"]')).map((a) => text(a));
    expect(alerts).toContain(outOfHours);
    expect(text(el)).not.toContain('Este horario acaba de ser ocupado');
    expect(text(el)).not.toContain('Revisa tu conexión');
  });

  // A weekday without shifts has no valid hour at all, so the flow repeats the server's
  // own sentence and starts the day over instead of keeping a day nobody can fill.
  it('returns to step 1 with the server closed-day message and no chosen day', async () => {
    const closed = 'La clínica no abre los sábados. Elige otro día.';
    store.createAppointment.mockResolvedValue({ ok: false, reason: 'cerrado', message: closed });
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');

    await verifyPhone();
    await acceptConsent();
    clickButton(el, 'Confirmar cita');
    await refresh();

    expect(el.querySelector('h1')?.textContent).toContain('Elige tu horario');
    const alerts = Array.from(el.querySelectorAll('[role="alert"]')).map((a) => text(a));
    expect(alerts).toContain(closed);
    expect(text(el)).not.toContain('Este horario acaba de ser ocupado');
    expect(text(el)).not.toContain('Revisa tu conexión');
    // Closed for the whole weekday: the chosen day and hour are gone, not just the hour.
    expect(getByText(el, '[aria-label="Día"] button', '15').getAttribute('aria-checked')).toBe('false');
    expect(text(el)).toContain('Selecciona el procedimiento, el odontólogo y el día para ver los horarios disponibles.');
  });

  it('announces its step changes in a live region of its own', async () => {
    create();
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Elige tu horario');

    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Tus datos');
  });

  it('hooks the continue hint through aria-describedby only while the hint applies', async () => {
    create();
    const button = () => getByText<HTMLButtonElement>(el, 'button', 'Continuar');
    expect(button().getAttribute('aria-describedby')).toBe('booking-continue-hint');

    await pickSlot();
    expect(button().getAttribute('aria-describedby')).toBeNull();
    expect(el.querySelector('#booking-continue-hint')).toBeNull();
  });

  it('moves focus back to the heading when returning to a previous step', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await refresh();

    clickButton(el, 'Atrás');
    await refresh();
    await refresh();
    expect(document.activeElement?.tagName).toBe('H1');
    expect(document.activeElement?.textContent).toContain('Elige tu horario');
  });

  it('focuses the first invalid field when the patient data is rejected', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();

    await fillPatient('Ana', '300 999 8877');
    await refresh();
    expect(document.activeElement?.id).toBe('pac-nombre');

    await fillPatient('Ana Pérez', '123');
    await refresh();
    expect(document.activeElement?.id).toBe('pac-telefono');
  });

  it('gives the inline help link the full-opacity focus ring', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');
    const link = getByText(el, 'a', 'vuelve al inicio');
    expect(link.className).toContain('focus-visible:ring-2');
    expect(link.className).toContain('focus-visible:ring-ring');
  });

  it('paints the booked confirmation with the success token', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');
    await verifyPhone();
    await acceptConsent();
    clickButton(el, 'Confirmar cita');
    await refresh();

    expect(el.querySelector('[class*="bg-success/10"]')).not.toBeNull();
    expect(el.innerHTML).not.toContain('text-emerald-');
  });

  it('CP-RF02-10: opens WhatsApp, shows the code and polls until the number is verified', async () => {
    api.exchangeVerificationToken.mockRejectedValue(
      new ApiError(409, 'VERIFICATION_PENDING', 'Aún no recibimos tu mensaje de WhatsApp.'),
    );
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');

    expect(el.querySelectorAll('ol[aria-label="Progreso"] li')).toHaveLength(3);

    vi.useFakeTimers();
    getByText<HTMLButtonElement>(el, 'button', 'Verificar por WhatsApp').click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(api.startPhoneVerification).toHaveBeenCalledWith('3009998877');
    expect(window.open).toHaveBeenCalledWith(WHATSAPP_URL, '_blank', 'noopener');
    const openLink = el.querySelector<HTMLAnchorElement>(`a[href="${WHATSAPP_URL}"]`);
    expect(openLink).not.toBeNull();
    expect(openLink?.textContent).toContain('Abrir WhatsApp');
    expect(openLink?.target).toBe('_blank');
    expect(openLink?.rel).toContain('noopener');
    expect(text(el)).toContain('Tu código: 482913');
    expect(text(el)).toContain('Envía el mensaje que preparamos en WhatsApp sin cambiarlo.');
    const live = el.querySelector('[aria-live="polite"]');
    expect(text(live as HTMLElement)).toContain('Esperando tu mensaje de WhatsApp…');
    expect(el.querySelectorAll('ol[aria-label="Progreso"] li')).toHaveLength(3);
    const confirm = () => getByText<HTMLButtonElement>(el, 'button', 'Confirmar cita');
    expect(confirm().disabled).toBe(true);
    expect(api.exchangeVerificationToken).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(3_000);
    fixture.detectChanges();
    expect(api.exchangeVerificationToken).toHaveBeenCalledTimes(2);
    expect(confirm().disabled).toBe(true);

    api.exchangeVerificationToken.mockResolvedValue({ verificationToken: 'vt-1' });
    await vi.advanceTimersByTimeAsync(3_000);
    fixture.detectChanges();
    expect(text(el)).toContain('Número verificado');
    expect(confirm().disabled).toBe(false);
    expect(el.querySelector(`a[href="${WHATSAPP_URL}"]`)).toBeNull();

    (el.querySelector('#booking-consent') as HTMLInputElement).click();
    fixture.detectChanges();
    confirm().click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(store.createAppointment).toHaveBeenCalledWith(
      expect.objectContaining({ verificationToken: 'vt-1', dataConsent: true }),
    );
    expect(text(el)).toContain('¡Tu cita quedó agendada!');
  });

  it('stops polling and offers a new code when the verification expires', async () => {
    api.exchangeVerificationToken.mockRejectedValue(
      new ApiError(409, 'VERIFICATION_PENDING', 'Aún no recibimos tu mensaje de WhatsApp.'),
    );
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');

    vi.useFakeTimers();
    getByText<HTMLButtonElement>(el, 'button', 'Verificar por WhatsApp').click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    await vi.advanceTimersByTimeAsync(600_000);
    fixture.detectChanges();
    expect(text(el)).toContain('El código venció. Solicita uno nuevo.');
    expect(getByText<HTMLButtonElement>(el, 'button', 'Generar un código nuevo')).toBeTruthy();

    const calls = api.exchangeVerificationToken.mock.calls.length;
    await vi.advanceTimersByTimeAsync(9_000);
    expect(api.exchangeVerificationToken).toHaveBeenCalledTimes(calls);
  });

  it('stops polling when the token endpoint reports too many attempts', async () => {
    api.exchangeVerificationToken.mockRejectedValue(
      new ApiError(400, 'TOO_MANY_ATTEMPTS', 'Superaste los intentos permitidos. Solicita un código nuevo.'),
    );
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');

    vi.useFakeTimers();
    getByText<HTMLButtonElement>(el, 'button', 'Verificar por WhatsApp').click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(text(el)).toContain('Superaste los intentos permitidos. Solicita un código nuevo.');
    expect(getByText<HTMLButtonElement>(el, 'button', 'Generar un código nuevo')).toBeTruthy();

    const calls = api.exchangeVerificationToken.mock.calls.length;
    await vi.advanceTimersByTimeAsync(9_000);
    expect(api.exchangeVerificationToken).toHaveBeenCalledTimes(calls);
  });

  it('stops polling when the patient leaves step 3', async () => {
    api.exchangeVerificationToken.mockRejectedValue(
      new ApiError(409, 'VERIFICATION_PENDING', 'Aún no recibimos tu mensaje de WhatsApp.'),
    );
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');

    vi.useFakeTimers();
    getByText<HTMLButtonElement>(el, 'button', 'Verificar por WhatsApp').click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    getByText<HTMLButtonElement>(el, 'button', 'Atrás').click();
    fixture.detectChanges();
    const calls = api.exchangeVerificationToken.mock.calls.length;
    await vi.advanceTimersByTimeAsync(9_000);
    expect(api.exchangeVerificationToken).toHaveBeenCalledTimes(calls);
  });

  it('stops polling when the component is destroyed', async () => {
    api.exchangeVerificationToken.mockRejectedValue(
      new ApiError(409, 'VERIFICATION_PENDING', 'Aún no recibimos tu mensaje de WhatsApp.'),
    );
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');

    vi.useFakeTimers();
    getByText<HTMLButtonElement>(el, 'button', 'Verificar por WhatsApp').click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    const calls = api.exchangeVerificationToken.mock.calls.length;
    fixture.destroy();
    await vi.advanceTimersByTimeAsync(9_000);
    expect(api.exchangeVerificationToken).toHaveBeenCalledTimes(calls);
  });

  it('shows the phone-not-verified error and asks for a new code', async () => {
    store.createAppointment.mockRejectedValue(
      new ApiError(400, 'PHONE_NOT_VERIFIED', 'Verifica tu número de celular para confirmar la cita.'),
    );
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');
    await verifyPhone();
    await acceptConsent();
    clickButton(el, 'Confirmar cita');
    await refresh();

    expect(text(el)).toContain('Verifica tu número de celular para confirmar la cita.');
    expect(getByText<HTMLButtonElement>(el, 'button', 'Generar un código nuevo')).toBeTruthy();
    expect(el.querySelector('h1')?.textContent).toContain('Confirma tu cita');
  });

  it('shows the start error inline when the phone asked for too many codes', async () => {
    api.startPhoneVerification.mockRejectedValue(
      new ApiError(429, 'TOO_MANY_CODE_REQUESTS', 'Has solicitado demasiados códigos. Intenta de nuevo más tarde.'),
    );
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');
    await verifyPhone();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Has solicitado demasiados códigos. Intenta de nuevo más tarde.',
    );
    expect(text(el)).not.toContain('Tu código:');
    expect(getByText<HTMLButtonElement>(el, 'button', 'Verificar por WhatsApp')).toBeTruthy();
  });

  it('shows the backend detail inline when WhatsApp verification is unavailable', async () => {
    api.startPhoneVerification.mockRejectedValue(
      new ApiError(503, null, 'La verificación por WhatsApp no está disponible en este momento.'),
    );
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');
    await verifyPhone();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'La verificación por WhatsApp no está disponible en este momento.',
    );
    expect(text(el)).not.toContain('Tu código:');
  });

  it('shows a visible success notice when the number is verified', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');
    await verifyPhone();

    const notices = Array.from(el.querySelectorAll('[role="status"]')).map((node) => text(node as HTMLElement));
    expect(notices.some((notice) => notice.includes('Número verificado') && notice.includes('Ya puedes confirmar tu cita.'))).toBe(
      true,
    );
    expect(getByText<HTMLButtonElement>(el, 'button', 'Confirmar cita').disabled).toBe(false);
  });

  it('keeps the verification when the patient goes back without changing the phone', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');
    await verifyPhone();
    expect(text(el)).toContain('Número verificado');

    clickButton(el, 'Atrás');
    await refresh();
    expect(el.querySelector('h1')?.textContent).toContain('Tus datos');

    clickButton(el, 'Continuar');
    await refresh();
    expect(text(el)).toContain('Número verificado');
    expect(getByText<HTMLButtonElement>(el, 'button', 'Confirmar cita').disabled).toBe(false);
  });

  it('discards the verification when the patient changes the phone', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');
    await verifyPhone();
    expect(text(el)).toContain('Número verificado');

    clickButton(el, 'Atrás');
    await refresh();
    typeInto(el.querySelector('#pac-telefono') as HTMLInputElement, '301 111 2233');
    fixture.detectChanges();
    clickButton(el, 'Continuar');
    await refresh();

    expect(text(el)).not.toContain('Número verificado');
    expect(getByText<HTMLButtonElement>(el, 'button', 'Verificar por WhatsApp')).toBeTruthy();
  });

  it('restores the verification after a reload within 15 minutes', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');
    await verifyPhone();
    expect(text(el)).toContain('Número verificado');
    fixture.destroy();

    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');

    expect(text(el)).toContain('Número verificado');
    expect(getByText<HTMLButtonElement>(el, 'button', 'Confirmar cita').disabled).toBe(false);
    expect(api.startPhoneVerification).toHaveBeenCalledTimes(1);
  });

  it('does not restore the verification for a different phone', async () => {
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');
    await verifyPhone();
    fixture.destroy();

    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '301 111 2233');

    expect(text(el)).not.toContain('Número verificado');
    expect(getByText<HTMLButtonElement>(el, 'button', 'Verificar por WhatsApp')).toBeTruthy();
  });

  it('expires the verified state after 15 minutes', async () => {
    api.exchangeVerificationToken.mockRejectedValue(
      new ApiError(409, 'VERIFICATION_PENDING', 'Aún no recibimos tu mensaje de WhatsApp.'),
    );
    create();
    await pickSlot();
    clickButton(el, 'Continuar');
    await refresh();
    await fillPatient('Ana Pérez', '300 999 8877');

    vi.useFakeTimers();
    getByText<HTMLButtonElement>(el, 'button', 'Verificar por WhatsApp').click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    api.exchangeVerificationToken.mockResolvedValue({ verificationToken: 'vt-1' });
    await vi.advanceTimersByTimeAsync(3_000);
    fixture.detectChanges();
    expect(text(el)).toContain('Número verificado');

    await vi.advanceTimersByTimeAsync(15 * 60 * 1_000);
    fixture.detectChanges();
    expect(text(el)).toContain('Tu verificación venció. Genera un código nuevo.');
    expect(getByText<HTMLButtonElement>(el, 'button', 'Generar un código nuevo')).toBeTruthy();
  });
});

/**
 * S3: the home page hands a slot over as `/agendar?paso=2&...`. The flow trusts it only
 * after the API confirms the slot is still free.
 */
describe('BookingFlow prefill from the home page (S3)', () => {
  function createWith(params: Record<string, string>): ComponentFixture<BookingFlow> {
    const fixtureStore = createFakeStore({ now: NOW });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideFakeStore(fixtureStore),
        provideFakeClinicConfig(),
        {
          provide: ClinicApi,
          useValue: {
            startPhoneVerification: vi.fn(),
            exchangeVerificationToken: vi.fn(),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(params) } },
        },
      ],
    });
    const created = TestBed.createComponent(BookingFlow);
    created.detectChanges();
    return created;
  }

  async function refresh(fixture: ComponentFixture<BookingFlow>): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();
  }

  it('opens step 2 with the slot the visitor chose on the home page', async () => {
    const fixture = createWith({
      paso: '2',
      odontologo: 'd1',
      procedimiento: 'p1',
      fecha: '2026-10-15',
      hora: '10:00',
    });
    await refresh(fixture);

    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('Tus datos');
    expect(text(el)).toContain('Limpieza');
    expect(text(el)).toContain('Dra. Laura Villamizar');
    expect(text(el)).toContain('10:00 AM');
  });

  it('starts at step 1 when the slot was taken meanwhile', async () => {
    const fixture = createWith({
      paso: '2',
      odontologo: 'd1',
      procedimiento: 'p1',
      fecha: '2026-10-15',
      hora: '08:00',
    });
    await refresh(fixture);

    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('Elige tu horario');
    expect(text(el)).toContain('Este horario acaba de ser ocupado. Por favor elige otro.');
  });

  it('ignores an incomplete hand-off and stays at step 1', async () => {
    const fixture = createWith({ paso: '2', odontologo: 'd1' });
    await refresh(fixture);

    expect(text(fixture.nativeElement)).toContain('Elige tu horario');
  });
});
