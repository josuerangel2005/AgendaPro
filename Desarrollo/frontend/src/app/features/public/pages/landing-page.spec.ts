import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Assistant, Dentist } from '../../../core/models';
import { ClinicConfig } from '../../../core/clinic/clinic-config.service';
import {
  ASSISTANTS,
  createFakeStore,
  DENTISTS,
  FakeStore,
  provideFakeStore,
} from '../../../shared/testing/fake-store';
import { getByText, settle, text } from '../../../shared/testing/dom';
import { provideFakeClinicConfig, VILLADENT } from '../../../shared/testing/clinic-config.fixture';
import { LandingPage } from './landing-page';

// Wednesday 2026-10-14 09:10 (the project's fixture instant).
const NOW = new Date(2026, 9, 14, 9, 10);

describe('LandingPage', () => {
  let fixture: ComponentFixture<LandingPage>;
  let el: HTMLElement;
  let store: FakeStore;
  let router: Router;

  async function render(
    options: {
      dentists?: Dentist[];
      assistants?: Assistant[];
      now?: Date;
      /** Clinic that answered this host; `null` is a host with no clinic. */
      clinic?: ClinicConfig | null;
    } = {},
  ): Promise<void> {
    store = createFakeStore({ now: options.now ?? NOW, session: null });
    if (options.dentists) store.dentistsState.set(options.dentists);
    // The team section is asserted per case: a case that names no assistant gets none.
    store.assistantsState.set(options.assistants ?? []);
    store.availability.mockResolvedValue(['09:00', '10:00', '11:00']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideFakeStore(store),
        provideFakeClinicConfig(options.clinic === undefined ? VILLADENT : options.clinic),
      ],
    });
    fixture = TestBed.createComponent(LandingPage);
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();
  }

  function sections(): HTMLElement[] {
    return Array.from(el.querySelectorAll<HTMLElement>('main > section'));
  }

  function gallerySection(): HTMLElement {
    return sections()[0];
  }

  function team(): HTMLElement {
    return el.querySelector('[aria-labelledby="equipo"]') as HTMLElement;
  }

  /** The clinic with its own photos, as the settings screen leaves it. */
  const WITH_PHOTOS: ClinicConfig = {
    ...VILLADENT,
    gallery: [
      { id: 1, url: 'https://res.example.test/fachada.png', alt: 'Fachada de la clínica', position: 0 },
      { id: 2, url: 'https://res.example.test/sala.png', alt: 'Sala de espera', position: 1 },
    ],
  };

  it('S1: starts with the carousel of the clinic photos, in their order', async () => {
    await render({ clinic: WITH_PHOTOS });
    const first = sections()[0];
    // S15: full-bleed and glued to the header, outside the page container.
    expect(first.className).toContain('w-full');
    expect(first.className).not.toContain('public-container');
    // S12: one ratio per breakpoint, 10 % shorter than the original frame.
    const frame = first.firstElementChild as HTMLElement;
    expect(frame.className).toContain('aspect-[3/2]');
    expect(frame.className).toContain('sm:aspect-[16/9]');
    expect(frame.className).toContain('lg:aspect-[13/5]');
    // S16: zoom or a short screen never turns the banner into a wall: the height is capped.
    expect(frame.className).toContain('max-h-[min(63vh,30.6rem)]');
    expect(frame.className).toContain('min-h-[12.6rem]');

    /** The photo the visitor sees: the only one not hidden from assistive tech. */
    const visible = () =>
      Array.from(first.querySelectorAll('img')).find(
        (image) => image.getAttribute('aria-hidden') !== 'true',
      );
    expect(visible()?.getAttribute('src')).toBe('https://res.example.test/fachada.png');
    expect(visible()?.getAttribute('alt')).toBe('Fachada de la clínica');
    // S13: no counter of photos over the image.
    expect(text(first)).not.toMatch(/\d\s*\/\s*\d/);

    (first.querySelector('button[aria-label="Foto siguiente"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(visible()?.getAttribute('src')).toBe('https://res.example.test/sala.png');
    expect(visible()?.getAttribute('alt')).toBe('Sala de espera');
  });

  it('S1: a clinic with no photos still shows its mark, never an empty frame', async () => {
    await render();
    const first = sections()[0];
    expect(first.querySelector('app-clinic-gallery')).toBeNull();
    expect(first.querySelector('img')?.getAttribute('src')).toContain('villadent.png');
  });

  it('S3: renders the first step of the booking under the carousel', async () => {
    await render();
    const booking = el.querySelector('[aria-labelledby="agendar"]') as HTMLElement;
    expect(booking).not.toBeNull();
    expect(text(booking)).toContain('Agenda tu cita en Villadent');
    expect(text(booking)).toContain('Limpieza');
    expect(text(booking)).toContain('1. ¿Qué procedimiento necesitas?');
    expect(text(booking)).toContain('Continuar');
  });

  it('S9: puts «Próximos horarios» to the right of the reduced first step', async () => {
    await render();
    const booking = el.querySelector('[aria-labelledby="agendar"]') as HTMLElement;
    const panel = booking.querySelector('app-next-slots') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(text(panel)).toContain('Próximos horarios');

    const grid = panel.parentElement as HTMLElement;
    expect(grid.className).toContain('lg:grid-cols-[minmax(0,1fr)_20rem]');
    // The step keeps the wide column on the left; the panel takes the 20rem column on
    // its right from 1024 up, and stays below the step on a phone.
    expect((grid.firstElementChild as HTMLElement).className).toContain('lg:col-start-1');
    expect(panel.className).toContain('lg:col-start-2');
    expect(grid.querySelector('app-booking-step-one')).not.toBeNull();
  });

  it('S3: names what is missing when Continuar is pressed too early', async () => {
    await render();
    const booking = el.querySelector('[aria-labelledby="agendar"]') as HTMLElement;
    getByText<HTMLButtonElement>(booking, 'button', 'Continuar').click();
    fixture.detectChanges();
    expect(text(booking)).toContain(
      'Selecciona el procedimiento, el odontólogo, el día y la hora para continuar.',
    );
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('S3: hands the chosen slot over to the second step of /agendar', async () => {
    await render();
    const booking = el.querySelector('[aria-labelledby="agendar"]') as HTMLElement;

    const procedure = booking.querySelector<HTMLSelectElement>('#sp-proc-select') as HTMLSelectElement;
    procedure.value = 'p1';
    procedure.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();
    getByText<HTMLButtonElement>(
      booking,
      '[aria-label="Odontólogo"] button',
      'Dra. Laura Villamizar',
    ).click();
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();
    getByText<HTMLButtonElement>(booking, '[aria-label="Día"] button', '15').click();
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();
    getByText<HTMLButtonElement>(
      booking,
      '[aria-label="Horarios de la mañana"] button',
      '10:00 AM',
    ).click();
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();
    getByText<HTMLButtonElement>(booking, 'button', 'Continuar').click();

    expect(router.navigate).toHaveBeenCalledWith(['/agendar'], {
      queryParams: {
        paso: '2',
        odontologo: 'd1',
        procedimiento: 'p1',
        fecha: expect.stringMatching(/^2026-10-\d{2}$/),
        hora: '10:00',
      },
    });
  });

  it('S4: keeps the order carousel, booking, team, footer', async () => {
    await render({ assistants: ASSISTANTS });
    const list = sections().map((section) => section.getAttribute('aria-labelledby'));
    expect(list).toEqual([null, 'agendar', 'equipo']);
    expect(el.querySelector('footer')).not.toBeNull();
  });

  it('S7: names the clinic of the host in the heading and the subtext', async () => {
    const SONRISA: ClinicConfig = {
      ...VILLADENT,
      slug: 'sonrisa',
      name: 'Clínica Odontológica Sonrisa',
      shortName: 'Sonrisa',
    };
    await render({ clinic: SONRISA });

    const booking = el.querySelector('[aria-labelledby="agendar"]') as HTMLElement;
    expect(text(booking)).toContain('Agenda tu cita en Sonrisa');
    expect(text(booking)).toContain('escoge tu horario en Sonrisa');
    expect(text(booking)).not.toMatch(/villadent/i);
  });

  it('S7: keeps the heading and subtext neutral when no clinic answered', async () => {
    await render({ clinic: null });

    const booking = el.querySelector('[aria-labelledby="agendar"]') as HTMLElement;
    expect(text(booking)).toContain('Agenda tu cita');
    expect(text(booking)).toContain(
      'Sin llamadas ni esperas: escoge tu horario, déjanos tu celular',
    );
    expect(text(booking)).not.toMatch(/villadent/i);
  });

  it('carries no clinic literal in its own source (S7)', () => {
    const source = readFileSync(
      join(resolve(process.cwd()), 'src/app/features/public/pages/landing-page.ts'),
      'utf8',
    );
    expect(source).not.toMatch(/villadent/i);
  });

  it('renders no eyebrow or kicker label and no "Paso N" scenario tags', async () => {
    await render();
    expect(el.querySelectorAll('[class*="uppercase"]').length).toBe(0);
    expect(text(el)).not.toContain('Paso ');
  });

  it('S20: lays the team out as a horizontal row of cards with the photo on top', async () => {
    await render({ assistants: ASSISTANTS });
    const row = team().querySelector('ul') as HTMLElement;
    expect(row.className).toContain('flex');
    expect(row.className).toContain('overflow-x-auto');

    const cards = Array.from(team().querySelectorAll('li:not([aria-hidden])'));
    expect(cards).toHaveLength(DENTISTS.length + ASSISTANTS.length);
    for (const card of cards) expect(card.className).toContain('shrink-0');

    const first = cards[0].querySelector('button') as HTMLElement;
    const avatar = first.firstElementChild as HTMLElement;
    expect(['IMG', 'SPAN']).toContain(avatar.tagName);
    expect(avatar.className).toContain('rounded-full');
    expect(avatar.className).toContain('size-24');
    expect(text(first)).toContain(DENTISTS[0].name);
    expect(text(first)).toContain(DENTISTS[0].specialty);
    // The card keeps the name and the role; the description lives in the sheet.
    expect(text(first)).not.toContain(DENTISTS[0].description);

    // More than two people: the row can be moved with the arrows.
    expect(team().querySelector('button[aria-label="Ver el personal anterior"]')).not.toBeNull();
    expect(team().querySelector('button[aria-label="Ver más personal"]')).not.toBeNull();
  });

  it('S21: repeats the row so the team never stops at either end', async () => {
    await render({ assistants: ASSISTANTS });
    const count = DENTISTS.length + ASSISTANTS.length;
    const all = Array.from(team().querySelectorAll('li'));
    expect(all).toHaveLength(count * 3);
    // Only the middle copy is real: the other two are out of the a11y tree and the tab order.
    expect(team().querySelectorAll('li[aria-hidden="true"]')).toHaveLength(count * 2);
    const clone = team().querySelector('li[aria-hidden="true"] button') as HTMLButtonElement;
    expect(clone.getAttribute('tabindex')).toBe('-1');
  });

  it('CP-RF11-12: opens an accessible dentist dialog from a card and returns focus on close', async () => {
    const [first, second] = DENTISTS;
    await render();

    const triggers = Array.from(
      team().querySelectorAll<HTMLButtonElement>('li:not([aria-hidden]) button'),
    );
    expect(triggers.length).toBe(DENTISTS.length);

    // First card has no photo: the dialog must fall back to the initials plate.
    const trigger = triggers[0];
    trigger.focus();
    trigger.click();
    fixture.detectChanges();

    const dialog = el.querySelector('dialog[open]') as HTMLDialogElement;
    expect(dialog).not.toBeNull();
    const labelId = dialog.getAttribute('aria-labelledby');
    expect(labelId).not.toBeNull();
    expect(text(dialog.querySelector(`#${labelId}`)!)).toBe(first.name);
    expect(dialog.querySelector('img')).toBeNull();
    expect(text(dialog)).toContain(first.initials);
    expect(text(dialog)).toContain(first.specialty);
    for (const title of first.academicTitles ?? []) expect(text(dialog)).toContain(title);
    expect(text(dialog)).toContain(first.description);

    // Esc closes it (the native cancel event) and focus returns to the card.
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    expect(el.querySelector('dialog[open]')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Second card has a photo: the dialog shows it, and the close button closes.
    triggers[1].click();
    fixture.detectChanges();
    const photoDialog = el.querySelector('dialog[open]') as HTMLDialogElement;
    expect(photoDialog).not.toBeNull();
    expect(photoDialog.querySelector('img')?.getAttribute('src')).toBe(second.photoUrl);
    expect(text(photoDialog)).toContain(second.name);

    (photoDialog.querySelector('button[aria-label="Cerrar"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    expect(el.querySelector('dialog[open]')).toBeNull();
  });

  /**
   * The page publishes the contact data of the clinic it serves: a phone that is not the
   * WhatsApp number reaches the public site through the footer.
   */
  it('publishes the clinic phone in the footer when it differs from its WhatsApp number', async () => {
    await render({ clinic: { ...VILLADENT, phone: '+57 607 5550000' } });
    const footer = el.querySelector('footer') as HTMLElement;
    expect(text(footer)).toContain('Teléfono +57 607 5550000');
    expect(text(footer)).toContain('WhatsApp +57 314 4223133');
  });

  /**
   * S5: «Nuestro equipo» lists the active assistants beside the dentists. Each of them
   * opens her own sheet, and a card without a photo falls back to the initials plate.
   */
  it('CP-RF11-17: lists the assistants of «Nuestro equipo» with photo or initials and their own control', async () => {
    await render({ assistants: ASSISTANTS });
    expect(team()).not.toBeNull();

    const cards = Array.from(team().querySelectorAll('li:not([aria-hidden])'));
    expect(cards).toHaveLength(DENTISTS.length + ASSISTANTS.length);
    // One control per person: the dentists and the assistants are all buttons.
    expect(team().querySelectorAll('li:not([aria-hidden]) button')).toHaveLength(DENTISTS.length + ASSISTANTS.length);

    const [withPhoto, noPhoto] = ASSISTANTS;
    const photoCard = cards.find((li) => text(li).includes(withPhoto.name)) as HTMLElement;
    // S5: her cargo is its own line under the name.
    expect(text(photoCard)).toContain(withPhoto.position);
    expect(photoCard.querySelector('img')?.getAttribute('src')).toBe(withPhoto.photoUrl);
    expect(photoCard.querySelector('button')).not.toBeNull();

    const inkCard = cards.find((li) => text(li).includes(noPhoto.name)) as HTMLElement;
    expect(text(inkCard)).toContain(noPhoto.position);
    expect(inkCard.querySelector('img')).toBeNull();
    expect(text(inkCard)).toContain(noPhoto.initials);
    expect(inkCard.querySelector('button')).not.toBeNull();
  });

  it('CP-RF11-18: opens the assistant sheet from her card and returns focus on close', async () => {
    const [withPhoto, noPhoto] = ASSISTANTS;
    await render({ assistants: ASSISTANTS });

    const cardOf = (name: string) =>
      Array.from(team().querySelectorAll('li:not([aria-hidden])')).find((li) => text(li).includes(name)) as HTMLElement;

    const photoTrigger = cardOf(withPhoto.name).querySelector('button') as HTMLButtonElement;
    expect(photoTrigger.getAttribute('aria-haspopup')).toBe('dialog');
    photoTrigger.focus();
    photoTrigger.click();
    fixture.detectChanges();

    const dialog = el.querySelector('dialog[open]') as HTMLDialogElement;
    expect(dialog).not.toBeNull();
    const labelId = dialog.getAttribute('aria-labelledby');
    expect(text(dialog.querySelector(`#${labelId}`)!)).toBe(withPhoto.name);
    expect(dialog.querySelector('img')?.getAttribute('src')).toBe(withPhoto.photoUrl);
    expect(text(dialog)).toContain(withPhoto.description);
    // S5: the sheet shows her cargo under the name.
    expect(text(dialog)).toContain(withPhoto.position);

    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    expect(el.querySelector('dialog[open]')).toBeNull();
    expect(document.activeElement).toBe(photoTrigger);

    // The card without a photo opens her sheet too, with the initials plate.
    const inkTrigger = cardOf(noPhoto.name).querySelector('button') as HTMLButtonElement;
    inkTrigger.click();
    fixture.detectChanges();
    const inkDialog = el.querySelector('dialog[open]') as HTMLDialogElement;
    expect(inkDialog).not.toBeNull();
    expect(inkDialog.querySelector('img')).toBeNull();
    expect(text(inkDialog)).toContain(noPhoto.initials);
    expect(text(inkDialog)).toContain(noPhoto.description);
    expect(text(inkDialog)).toContain(noPhoto.position);
  });

  it('CP-RF11-17: keeps «Nuestro equipo» visible when only assistants answer', async () => {
    const [assistant] = ASSISTANTS;
    await render({ dentists: [], assistants: [assistant] });

    expect(team()).not.toBeNull();
    expect(text(team())).toContain(assistant.name);
    expect(team().querySelectorAll('li:not([aria-hidden]) button')).toHaveLength(1);
  });

  it('omits the team section when neither dentists nor assistants are available', async () => {
    await render({ dentists: [], assistants: [] });
    expect(el.querySelector('[aria-labelledby="equipo"]')).toBeNull();
  });
});
