import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { formatTime } from '../../../core/domain';
import { ClinicConfig } from '../../../core/clinic/clinic-config.service';
import { whatsappLink } from '../../../core/config/clinic';
import { createFakeStore, FakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { settle, text } from '../../../shared/testing/dom';
import { provideFakeClinicConfig, VILLADENT } from '../../../shared/testing/clinic-config.fixture';
import { NextSlots } from './next-slots';

// Wednesday 2026-10-14 09:10 (the project's fixture instant).
const NOW = new Date(2026, 9, 14, 9, 10);

/** Opening windows the panel must advertise for a weekday and for a Sunday. */
const WEEKDAY_WINDOWS = [
  `${formatTime('08:00')} - ${formatTime('12:00')}`,
  `${formatTime('14:00')} - ${formatTime('18:00')}`,
];
const SUNDAY_WINDOWS = [`${formatTime('08:00')} - ${formatTime('13:00')}`];

describe('NextSlots', () => {
  let fixture: ComponentFixture<NextSlots>;
  let el: HTMLElement;
  let store: FakeStore;

  async function render(
    options: {
      availability?: string[];
      catalogFailure?: boolean;
      availabilityFailure?: boolean;
      now?: Date;
      clinic?: ClinicConfig;
    } = {},
  ): Promise<void> {
    store = createFakeStore({ now: options.now ?? NOW, session: null });
    store.availability.mockResolvedValue(options.availability ?? ['09:00', '10:00', '11:00']);
    if (options.catalogFailure) {
      store.ensureCatalogs.mockRejectedValue(new Error('Catalog offline'));
    }
    if (options.availabilityFailure) {
      store.availability.mockRejectedValue(new Error('Availability offline'));
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideFakeStore(store),
        provideFakeClinicConfig(options.clinic ?? VILLADENT),
      ],
    });
    fixture = TestBed.createComponent(NextSlots);
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
    expect(text(el.querySelector('[role="status"]')!)).toBe('Buscando los próximos horarios…');
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();
  }

  /** Day label plus the windows advertised under it. */
  function days(): { label: string; windows: string[] }[] {
    return [...el.querySelectorAll('li')].map((li) => {
      const [label, ...windows] = [...li.querySelectorAll('span')].map((span) => text(span));
      return { label, windows };
    });
  }

  it('advertises the next open days with their real windows', async () => {
    await render();
    expect(text(el)).toContain('Próximos horarios');
    expect(days()).toEqual([
      { label: 'Hoy', windows: WEEKDAY_WINDOWS },
      { label: 'Jue', windows: WEEKDAY_WINDOWS },
      { label: 'Vie', windows: WEEKDAY_WINDOWS },
    ]);
    const open = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => text(button) === 'Ver todos los horarios',
    );
    expect(open).toBeDefined();
    expect(el.querySelector('a[target="_blank"]')).toBeNull();
    open!.click();
    fixture.detectChanges();
    const dialog = el.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(text(dialog)).toContain('Horarios de atención');
    const rows = [...dialog.querySelectorAll('li')].map((li) =>
      [...li.querySelectorAll('span')].map((span) => text(span)),
    );
    expect(rows).toEqual([
      ['Lunes', WEEKDAY_WINDOWS.join(' y ')],
      ['Martes', WEEKDAY_WINDOWS.join(' y ')],
      ['Miércoles', WEEKDAY_WINDOWS.join(' y ')],
      ['Jueves', WEEKDAY_WINDOWS.join(' y ')],
      ['Viernes', WEEKDAY_WINDOWS.join(' y ')],
      ['Sábado', 'Cerrado'],
      ['Domingo', SUNDAY_WINDOWS.join(' y ')],
    ]);
  });

  it('stacks each day windows as equal full-width bars', async () => {
    await render();
    const group = el.querySelector('li div') as HTMLElement;
    // `grid` makes every window take the full card width, so the column reads symmetric
    // instead of leaving a ragged edge on a phone.
    expect(group.className).toContain('grid');
    const bars = [...group.querySelectorAll('span')];
    expect(bars.length).toBeGreaterThan(1);
    for (const bar of bars) {
      expect(bar.className).toContain('text-center');
    }
  });

  it('falls back to the clinic schedule when the agenda has no free slots', async () => {
    await render({ availability: [] });
    expect(days().map((day) => day.label)).toEqual(['Hoy', 'Jue', 'Vie']);
    expect(text(el)).not.toContain('No hay cupos');
    expect(text(el)).not.toContain('WhatsApp');
  });

  it('skips a closed Saturday and may advertise Sunday', async () => {
    // Friday 2026-10-16: the next days are Sat 17 (closed), Sun 18 and Mon 19.
    await render({ now: new Date(2026, 9, 16, 9, 10) });
    expect(days()).toEqual([
      { label: 'Hoy', windows: WEEKDAY_WINDOWS },
      { label: 'Dom', windows: SUNDAY_WINDOWS },
      { label: 'Lun', windows: WEEKDAY_WINDOWS },
    ]);
  });

  it('shows the booking fallback and the WhatsApp link when the load fails', async () => {
    await render({ catalogFailure: true });
    expect(text(el)).toContain(
      'No pudimos cargar los horarios en este momento. Puedes agendar igual y elegir tu horario en el siguiente paso.',
    );
    const link = el.querySelector(`a[href="${whatsappLink(VILLADENT.whatsapp)}"]`) as HTMLAnchorElement;
    expect(text(link)).toBe('Escríbenos por WhatsApp');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener');
    const open = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => text(button) === 'Ver todos los horarios',
    );
    expect(open).toBeDefined();
  });

  it('reports no free slots when the clinic has no schedule either', async () => {
    await render({ availability: [], clinic: { ...VILLADENT, schedule: [] } });
    expect(text(el)).toContain('No hay cupos en los próximos días');
    expect(el.querySelector('ul')).toBeNull();
    expect(el.querySelectorAll('h2')).toHaveLength(1);
  });

  it('never points WhatsApp at nothing when the clinic has no number', async () => {
    await render({ catalogFailure: true, clinic: { ...VILLADENT, whatsapp: '' } });
    expect(el.querySelector('a[target="_blank"]')).toBeNull();
    expect(text(el)).not.toContain('Escríbenos por WhatsApp');
  });
});
