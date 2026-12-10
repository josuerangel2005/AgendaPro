import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Assistant, Dentist, Procedure } from '../../../core/models';
import { ClinicConfig } from '../../../core/clinic/clinic-config.service';
import { DEFAULT_SITE, SiteContent } from '../../../core/clinic/site-content';
import {
  ASSISTANTS,
  createFakeStore,
  DENTISTS,
  FakeStore,
  PROCEDURES,
  provideFakeStore,
} from '../../../shared/testing/fake-store';
import { getByText, settle, text, typeInto } from '../../../shared/testing/dom';
import { provideFakeClinicConfig, VILLADENT } from '../../../shared/testing/clinic-config.fixture';
import { LandingPage } from './landing-page';

// Wednesday 2026-10-14 09:10 (the project's fixture instant).
const NOW = new Date(2026, 9, 14, 9, 10);
const TODAY_HOURS = '8:00 AM - 12:00 PM y 2:00 PM - 6:00 PM';

describe('LandingPage', () => {
  let fixture: ComponentFixture<LandingPage>;
  let el: HTMLElement;
  let store: FakeStore;
  let router: Router;

  async function render(
    options: {
      dentists?: Dentist[];
      assistants?: Assistant[];
      procedures?: Procedure[];
      now?: Date;
      /** Clinic that answered this host; `null` is a host with no clinic. */
      clinic?: ClinicConfig | null;
    } = {},
  ): Promise<void> {
    store = createFakeStore({ now: options.now ?? NOW, session: null });
    if (options.dentists) store.dentistsState.set(options.dentists);
    // The team section is asserted per case: a case that names no assistant gets none.
    store.assistantsState.set(options.assistants ?? []);
    if (options.procedures) store.proceduresState.set(options.procedures);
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

  function byId(id: string): HTMLElement {
    return el.querySelector(`#${id}`) as HTMLElement;
  }

  /** The clinic with its own photos; the landing hero must ignore them now. */
  const WITH_PHOTOS: ClinicConfig = {
    ...VILLADENT,
    gallery: [
      { id: 1, url: 'https://res.example.test/fachada.png', alt: 'Fachada de la clínica', position: 0 },
      { id: 2, url: 'https://res.example.test/sala.png', alt: 'Sala de espera', position: 1 },
    ],
  };

  it('S1: opens with a static hero, not the carousel of clinic photos', async () => {
    await render({ clinic: WITH_PHOTOS });
    const hero = byId('inicio');
    expect(hero.querySelector('app-clinic-gallery')).toBeNull();
    expect(hero.querySelectorAll('img')).toHaveLength(1);
    expect(hero.querySelector('img')?.getAttribute('src')).toBe('marketing/hero.webp');
    expect(text(hero)).toContain('Tu cita en Villadent');
    expect(text(hero)).toContain('en menos de un minuto.');
    expect(text(hero)).toContain('Agendar cita');
    expect(text(hero)).toContain('Ver precios');
  });

  it('S1: shows a live open/closed badge and today\'s real hours, never a next free slot', async () => {
    await render();
    const hero = byId('inicio');
    expect(text(hero)).toContain('Abierto ahora');
    expect(text(hero)).toContain('Horario de hoy');
    expect(text(hero)).toContain(TODAY_HOURS);
    expect(text(hero)).not.toContain('Próximo cupo');
  });

  it('S1: says «Cerrado hoy» when the clinic does not open, never an invented hour', async () => {
    await render({ clinic: { ...VILLADENT, schedule: [] } });
    const hero = byId('inicio');
    expect(text(hero)).toContain('Cerrado hoy');
    expect(text(hero)).not.toContain('Abierto');
    expect(text(hero)).not.toContain('Próximo cupo');
  });

  it('S2: shows a quick info strip with today\'s hours, address and WhatsApp', async () => {
    await render();
    const strip = el.querySelector('section[aria-label="Información rápida"]') as HTMLElement;
    expect(strip).not.toBeNull();
    expect(text(strip)).toContain('Horario de hoy');
    expect(text(strip)).toContain(TODAY_HOURS);
    expect(text(strip)).toContain(VILLADENT.address);
    expect(text(strip)).toContain('WhatsApp');

    const links = Array.from(strip.querySelectorAll('a'));
    expect(links[0].getAttribute('href')).toBe('#horarios');
    expect(links[1].getAttribute('href')).toBe('#horarios');
    expect(links[2].getAttribute('href')).toBe('https://wa.me/573144223133');
    expect(links[2].getAttribute('target')).toBe('_blank');
    expect(links[2].getAttribute('rel')).toBe('noopener');
  });

  it('S3: keeps the booking card and hands the chosen slot to /agendar', async () => {
    await render();
    const booking = byId('agendar');
    expect(booking).not.toBeNull();
    expect(text(booking)).toContain('Reserva tu cita en pocos pasos');
    expect(text(booking)).toContain('Limpieza');
    expect(text(booking)).toContain('1. ¿Qué procedimiento necesitas?');
    expect(text(booking)).toContain('Continuar');

    getByText<HTMLButtonElement>(booking, '[aria-label="Procedimiento"] button', 'Limpieza').click();
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();
    const dentist = booking.querySelector<HTMLSelectElement>('#sp-dentista-select');
    expect(dentist).not.toBeNull();
    dentist!.value = 'd1';
    dentist!.dispatchEvent(new Event('change'));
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
    const ticket = booking.querySelector('aside[appBookingTicket]');
    expect(ticket).not.toBeNull();
    expect(text(ticket!)).toContain('Limpieza');
    expect(text(ticket!)).toContain('Dra. Laura Villamizar');
    expect(text(ticket!)).toContain('10:00 AM');
    expect(text(ticket!)).not.toContain('Por definir');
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

  it('S3: names what is missing when Continuar is pressed too early', async () => {
    await render();
    const booking = byId('agendar');
    getByText<HTMLButtonElement>(booking, 'button', 'Continuar').click();
    fixture.detectChanges();
    expect(text(booking)).toContain(
      'Selecciona el procedimiento, el odontólogo, el día y la hora para continuar.',
    );
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('S3: starts the landing summary with every field pending', async () => {
    await render();
    const ticket = byId('agendar').querySelector('aside[appBookingTicket]');
    expect(ticket).not.toBeNull();
    expect(text(ticket!)).toContain('Resumen de tu cita');
    expect(text(ticket!)).toContain('Por definir');
  });

  it('S4: keeps the order hero, booking, services, team, hours and contact, then the footer', async () => {
    await render({ assistants: ASSISTANTS });
    const ids = Array.from(el.querySelectorAll<HTMLElement>('main section[id]')).map(
      (section) => section.id,
    );
    expect(ids).toEqual([
      'inicio',
      'informacion',
      'agendar',
      'servicios',
      'equipo',
      'horarios',
      'contacto',
    ]);
    expect(el.querySelector('footer')).not.toBeNull();
  });

  it('S5: lists the catalog rows with the real duration and reference price', async () => {
    await render();
    const services = byId('servicios');
    const rows = Array.from(services.querySelectorAll('li'));
    expect(rows).toHaveLength(PROCEDURES.length);
    expect(text(rows[0])).toContain(PROCEDURES[0].name);
    expect(text(rows[0])).toContain(`${PROCEDURES[0].durationMinutes} min`);
    expect(text(rows[0])).toContain('30.000');
    expect(rows[0].querySelector('svg')).not.toBeNull();
    expect(text(services)).toContain('Valores de referencia en pesos colombianos');
    expect(text(services)).toContain('Aceptamos efectivo');
    expect(text(services)).not.toMatch(/villadent/i);
  });

  it('S5: a «Consultar» row is used when the catalog has no price', async () => {
    await render({
      procedures: [{ id: 'p0', name: 'Consulta', durationMinutes: 20, priceCop: 0 }],
    });
    expect(text(byId('servicios'))).toContain('Consultar');
  });

  it('S5: the Agendar action preselects the procedure in the landing booking', async () => {
    await render();
    const row = byId('servicios').querySelector('li') as HTMLElement;
    getByText<HTMLButtonElement>(row, 'button', 'Agendar').click();
    fixture.detectChanges();

    const radio = Array.from(
      byId('agendar').querySelectorAll<HTMLButtonElement>('[role="radio"]'),
    ).find((option) => text(option).includes(PROCEDURES[0].name));
    expect(radio?.getAttribute('aria-checked')).toBe('true');
  });

  it('S6: lays the team out as a looping carousel with real names, roles, descriptions and initials', async () => {
    await render({ assistants: ASSISTANTS });
    const team = byId('equipo');
    const cards = Array.from(team.querySelectorAll('ul > li:not([aria-hidden])'));
    expect(cards).toHaveLength(DENTISTS.length + ASSISTANTS.length);
    expect(team.querySelectorAll('ul > li')).toHaveLength(
      (DENTISTS.length + ASSISTANTS.length) * 3,
    );
    expect(team.querySelector('[aria-label="Ver el personal anterior"]')).not.toBeNull();
    expect(team.querySelector('[aria-label="Ver más personal"]')).not.toBeNull();

    const first = cards[0];
    expect(text(first)).toContain(DENTISTS[0].name);
    expect(text(first)).toContain(DENTISTS[0].specialty);
    expect(text(first)).toContain(DENTISTS[0].description);
    expect(text(first)).toContain(DENTISTS[0].initials);
    // The model has no per-dentist schedule, so no invented weekly days are printed.
    expect(text(first)).not.toMatch(/Lun|Mar|Mié|Jue|Vie/);
  });

  it('S6: a dentist preselects the professional only after a procedure exists', async () => {
    await render();
    const lauraCard = Array.from(
      byId('equipo').querySelectorAll<HTMLElement>('ul > li:not([aria-hidden])'),
    ).find((card) => text(card).includes('Agendar con Laura')) as HTMLElement;

    // With no procedure the booking has no dentist control yet: the action only scrolls.
    getByText<HTMLButtonElement>(lauraCard, 'button', 'Agendar con Laura').click();
    fixture.detectChanges();
    expect(byId('agendar').querySelector('#sp-dentista-select')).toBeNull();

    // With a procedure chosen, the action preselects that dentist.
    const row = byId('servicios').querySelector('li') as HTMLElement;
    getByText<HTMLButtonElement>(row, 'button', 'Agendar').click();
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    getByText<HTMLButtonElement>(lauraCard, 'button', 'Agendar con Laura').click();
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    const dentist = byId('agendar').querySelector<HTMLSelectElement>('#sp-dentista-select');
    expect(dentist?.value).toBe('d1');
  });

  it('S7: prints the hours table with today highlighted and a «Hoy» chip', async () => {
    await render();
    const hours = byId('horarios');
    const rows = Array.from(hours.querySelectorAll('tbody tr'));
    expect(rows).toHaveLength(7);
    expect(text(rows[0])).toContain('Lunes');
    expect(text(rows[0])).toContain(TODAY_HOURS);
    expect(text(rows[2])).toContain('Miércoles');
    expect(text(rows[2])).toContain('Hoy');
    expect(text(rows[5])).toContain('Sábado');
    expect(text(rows[5])).toContain('Cerrado');
    expect(text(hours)).toContain('Abierto ahora');
  });

  it('S8: builds the location card with the clinic image and address links', async () => {
    await render();
    const location = byId('ubicacion');
    expect(location.querySelector('img')?.getAttribute('src')).toBe('marketing/clinica.webp');
    expect(text(location)).toContain(VILLADENT.address);

    const [maps, waze] = Array.from(location.querySelectorAll('a'));
    expect(maps.getAttribute('href')).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(VILLADENT.address)}`,
    );
    expect(maps.getAttribute('target')).toBe('_blank');
    expect(maps.getAttribute('rel')).toBe('noopener');
    expect(waze.getAttribute('href')).toBe(
      `https://waze.com/ul?q=${encodeURIComponent(VILLADENT.address)}`,
    );
  });

  it('S9: the contact form opens WhatsApp with the visitor\'s own message', async () => {
    await render();
    const contact = byId('contacto');
    typeInto(contact.querySelector('#contact-name') as HTMLInputElement, 'Ana');
    typeInto(
      contact.querySelector('#contact-message') as unknown as HTMLInputElement,
      'Quiero saber el precio de la valoración.',
    );
    fixture.detectChanges();

    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    contact.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(open).toHaveBeenCalledTimes(1);
    const url = String(open.mock.calls[0][0]);
    expect(url).toContain('https://wa.me/573144223133?text=');
    expect(decodeURIComponent(url)).toContain(
      'Hola, soy Ana. Quiero saber el precio de la valoración.',
    );
  });

  it('S9: blocks the WhatsApp message until the name and the message are complete', async () => {
    await render();
    const contact = byId('contacto');
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    contact.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(open).not.toHaveBeenCalled();
    expect(text(contact)).toContain('mínimo 2 caracteres');
    expect(text(contact)).toContain('mínimo 10 caracteres');
  });

  it('CP-RF20-18: hides the contact form only when showMessageForm is false', async () => {
    const site = editBlock(DEFAULT_SITE, 'b-contact', { showMessageForm: false });
    await render({ clinic: { ...VILLADENT, site } });

    expect(byId('contacto').querySelector('form')).toBeNull();
  });

  it('S7: names the clinic of the host in the heading', async () => {
    const SONRISA: ClinicConfig = {
      ...VILLADENT,
      slug: 'sonrisa',
      name: 'Clínica Odontológica Sonrisa',
      shortName: 'Sonrisa',
    };
    await render({ clinic: SONRISA });

    const hero = byId('inicio');
    expect(text(hero)).toContain('Tu cita en Sonrisa');
    expect(text(hero)).not.toMatch(/villadent/i);
  });

  it('S7: keeps the heading neutral when no clinic answered', async () => {
    await render({ clinic: null });

    const hero = byId('inicio');
    expect(text(hero)).toContain('Tu cita en tu clínica');
    expect(text(hero)).not.toMatch(/villadent/i);
  });

  it('carries no clinic literal in its own source (S7)', () => {
    const source = readFileSync(
      join(resolve(process.cwd()), 'src/app/features/public/pages/landing-page.ts'),
      'utf8',
    );
    expect(source).not.toMatch(/villadent/i);
  });

  it('CP-RF11-12: opens an accessible dentist dialog from a card and returns focus on close', async () => {
    const [first, second] = DENTISTS;
    await render();

    const triggers = Array.from(
      byId('equipo').querySelectorAll<HTMLButtonElement>(
        'ul > li:not([aria-hidden]) [aria-haspopup="dialog"]',
      ),
    );
    expect(triggers).toHaveLength(DENTISTS.length);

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

  it('publishes the clinic phone in the footer when it differs from its WhatsApp number', async () => {
    await render({ clinic: { ...VILLADENT, phone: '+57 607 5550000' } });
    const footer = el.querySelector('footer') as HTMLElement;
    expect(text(footer)).toContain('Teléfono +57 607 5550000');
    expect(text(footer)).toContain('WhatsApp +57 314 4223133');
  });

  it('CP-RF11-17: lists the assistants with photo or initials and their own profile control', async () => {
    await render({ assistants: ASSISTANTS });
    const team = byId('equipo');

    const cards = Array.from(team.querySelectorAll('ul > li:not([aria-hidden])'));
    expect(cards).toHaveLength(DENTISTS.length + ASSISTANTS.length);
    expect(
      team.querySelectorAll('ul > li:not([aria-hidden]) [aria-haspopup="dialog"]'),
    ).toHaveLength(DENTISTS.length + ASSISTANTS.length);

    const [withPhoto, noPhoto] = ASSISTANTS;
    const photoCard = cards.find((li) => text(li).includes(withPhoto.name)) as HTMLElement;
    expect(text(photoCard)).toContain(withPhoto.position);
    expect(text(photoCard)).toContain(withPhoto.description);
    expect(photoCard.querySelector('img')?.getAttribute('src')).toBe(withPhoto.photoUrl);

    const inkCard = cards.find((li) => text(li).includes(noPhoto.name)) as HTMLElement;
    expect(text(inkCard)).toContain(noPhoto.position);
    expect(text(inkCard)).toContain(noPhoto.description);
    expect(inkCard.querySelector('img')).toBeNull();
    expect(text(inkCard)).toContain(noPhoto.initials);
  });

  it('CP-RF11-18: opens the assistant sheet from her card and returns focus on close', async () => {
    const [withPhoto, noPhoto] = ASSISTANTS;
    await render({ assistants: ASSISTANTS });

    const cardOf = (name: string) =>
      Array.from(
        byId('equipo').querySelectorAll('ul > li:not([aria-hidden])'),
      ).find((li) => text(li).includes(name)) as HTMLElement;

    const photoTrigger = cardOf(withPhoto.name).querySelector(
      '[aria-haspopup="dialog"]',
    ) as HTMLButtonElement;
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
    expect(text(dialog)).toContain(withPhoto.position);

    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    expect(el.querySelector('dialog[open]')).toBeNull();
    expect(document.activeElement).toBe(photoTrigger);

    // The card without a photo opens her sheet too, with the initials plate.
    const inkTrigger = cardOf(noPhoto.name).querySelector(
      '[aria-haspopup="dialog"]',
    ) as HTMLButtonElement;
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

    const team = byId('equipo');
    expect(team).not.toBeNull();
    expect(text(team)).toContain(assistant.name);
    expect(team.querySelectorAll('[aria-haspopup="dialog"]')).toHaveLength(1);
  });

  it('omits the team section when neither dentists nor assistants are available', async () => {
    await render({ dentists: [], assistants: [] });
    expect(el.querySelector('#equipo')).toBeNull();
  });

  /** Shallow-merges new keys into one block's data (S6 options). */
  function editBlock(site: SiteContent, id: string, patch: Record<string, unknown>): SiteContent {
    return {
      ...site,
      blocks: site.blocks.map((block) =>
        block.id === id ? ({ ...block, data: { ...block.data, ...patch } } as typeof block) : block,
      ),
    };
  }

  it('CP-RF20-15: renders the testimonials block with its quotes and authors', async () => {
    const site: SiteContent = {
      ...DEFAULT_SITE,
      blocks: [
        ...DEFAULT_SITE.blocks,
        {
          id: 'b-testimonials',
          type: 'testimonials',
          hidden: false,
          anchor: 'testimonios',
          data: {
            title: 'Lo que dicen nuestros pacientes',
            items: [
              { quote: 'Agendé en un minuto.', author: 'María Fernanda' },
              { quote: 'Precios claros.', author: 'Jorge Ramírez' },
            ],
          },
        },
      ],
    };
    await render({ clinic: { ...VILLADENT, site } });

    const section = byId('testimonios');
    expect(section).not.toBeNull();
    expect(section.querySelectorAll('figure')).toHaveLength(2);
    expect(text(section)).toContain('Agendé en un minuto.');
    expect(text(section)).toContain('María Fernanda');
    expect(text(section)).toContain('Precios claros.');
    expect(text(section)).toContain('Jorge Ramírez');
  });

  it('CP-RF20-16: highlights *text* in a block title and drops the asterisks', async () => {
    const site = editBlock(DEFAULT_SITE, 'b-services', {
      title: 'Precios *claros* desde el inicio',
    });
    await render({ clinic: { ...VILLADENT, site } });

    const heading = byId('servicios').querySelector('h2') as HTMLElement;
    expect(text(heading)).toBe('Precios claros desde el inicio');
    expect(text(heading)).not.toContain('*');
    expect(heading.querySelector('span.text-primary')?.textContent?.trim()).toBe('claros');
  });

  it('CP-RF20-18: keeps the header sticky by default and releases it when disabled', async () => {
    const site = { ...DEFAULT_SITE, header: { ...DEFAULT_SITE.header, sticky: false } };
    await render({ clinic: { ...VILLADENT, site } });

    const header = el.querySelector('header[appPublicHeader]') as HTMLElement;
    expect(header.className).not.toContain('sticky');
    expect(header.className).not.toContain('top-0');
  });

  it('CP-RF20-18: shows the floating WhatsApp shortcut when enabled', async () => {
    const site = {
      ...DEFAULT_SITE,
      header: { ...DEFAULT_SITE.header, whatsappShortcut: true },
    };
    await render({ clinic: { ...VILLADENT, site } });

    const shortcut = el.querySelector('a[aria-label="Escríbenos por WhatsApp"]');
    expect(shortcut).not.toBeNull();
    expect(shortcut?.getAttribute('href')).toBe('https://wa.me/573144223133');
    expect(shortcut?.getAttribute('target')).toBe('_blank');
  });

  it('CP-RF20-18: hides the WhatsApp shortcut when the clinic has no number', async () => {
    const site = {
      ...DEFAULT_SITE,
      header: { ...DEFAULT_SITE.header, whatsappShortcut: true },
    };
    await render({ clinic: { ...VILLADENT, whatsapp: '', site } });

    expect(el.querySelector('a[aria-label="Escríbenos por WhatsApp"]')).toBeNull();
  });

  it('CP-RF20-18: shows the maps and call buttons by default', async () => {
    await render();

    const location = byId('ubicacion');
    expect(location.querySelector('a[href^="https://www.google.com/maps"]')).not.toBeNull();
    expect(location.querySelector('a[href^="https://waze.com"]')).not.toBeNull();
    expect(location.querySelector('a[href^="tel:"]')).not.toBeNull();
    expect(text(location)).toContain('Llamar a la clínica');
  });

  it('CP-RF20-18: hides the maps and call buttons when disabled', async () => {
    const site = editBlock(DEFAULT_SITE, 'b-hours', {
      showMapsButtons: false,
      showCallButton: false,
    });
    await render({ clinic: { ...VILLADENT, site } });

    const location = byId('ubicacion');
    expect(location.querySelector('a[href^="https://www.google.com/maps"]')).toBeNull();
    expect(location.querySelector('a[href^="https://waze.com"]')).toBeNull();
    expect(location.querySelector('a[href^="tel:"]')).toBeNull();
    expect(text(location)).not.toContain('Llamar a la clínica');
  });

  it('CP-RF20-18: shows the member specialty by default and hides it when disabled', async () => {
    await render();
    expect(byId('equipo').querySelectorAll('p.text-sm.text-primary').length).toBeGreaterThan(0);
  });

  it('CP-RF20-18: hides the member specialty when team.showSpecialty is false', async () => {
    const site = editBlock(DEFAULT_SITE, 'b-team', { showSpecialty: false });
    await render({ clinic: { ...VILLADENT, site } });

    expect(byId('equipo').querySelectorAll('p.text-sm.text-primary')).toHaveLength(0);
  });

  it('CP-RF20-18: a document without the new fields renders as today', async () => {
    await render();

    const header = el.querySelector('header[appPublicHeader]') as HTMLElement;
    expect(header.className).toContain('sticky');
    expect(el.querySelector('a[aria-label="Escríbenos por WhatsApp"]')).toBeNull();
    expect(byId('ubicacion').querySelector('a[href^="https://www.google.com/maps"]')).not.toBeNull();
    // The contact form already exists on every clinic site, so it stays visible.
    expect(byId('contacto').querySelector('form')).not.toBeNull();
    expect(byId('testimonios')).toBeNull();
  });

  it('S7: applies the published SEO metadata to the document', async () => {
    const site = {
      ...DEFAULT_SITE,
      seo: {
        title: 'Villadent · Odontología familiar',
        description: 'Cuidamos tu sonrisa con precios claros.',
        image: { url: 'asset:hero', alt: 'Compartir Villadent' },
      },
    };
    await render({ clinic: { ...VILLADENT, site } });

    expect(document.title).toBe('Villadent · Odontología familiar');
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(
      'Cuidamos tu sonrisa con precios claros.',
    );
    expect(document.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(
      'Villadent · Odontología familiar',
    );
    expect(document.querySelector('meta[property="og:description"]')?.getAttribute('content')).toBe(
      'Cuidamos tu sonrisa con precios claros.',
    );
    expect(document.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(
      'marketing/hero.webp',
    );
  });

  it('S7: a document without SEO leaves no share metadata behind', async () => {
    await render();

    expect(document.querySelector('meta[property="og:title"]')).toBeNull();
    expect(document.querySelector('meta[property="og:description"]')).toBeNull();
    expect(document.querySelector('meta[property="og:image"]')).toBeNull();
  });

  it('S4: the landing root is a size container so preview blocks respond to their frame', async () => {
    await render();

    expect(el.classList.contains('@container')).toBe(true);
  });
});
