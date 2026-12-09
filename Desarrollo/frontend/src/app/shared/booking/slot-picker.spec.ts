import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ClinicConfig } from '../../core/clinic/clinic-config.service';
import { Dentist } from '../../core/models';
import { createFakeStore, FakeStore, provideFakeStore } from '../testing/fake-store';
import { getByText, settle, text } from '../testing/dom';
import { provideFakeClinicConfig, VILLADENT } from '../testing/clinic-config.fixture';
import { SlotPicker, SlotSelection } from './slot-picker';

// Wednesday 2026-10-14 09:10. On Thursday 15 Dra. Villamizar (d1) is busy 09:00–09:45.
const NOW = new Date(2026, 9, 14, 9, 10);
const THURSDAY = '2026-10-15';
const SATURDAY = '2026-10-17';
const SUNDAY = '2026-10-18';
const NEXT_MONDAY = '2026-10-19';

/** Villadent's schedule with only the given weekdays closed; 1 = Monday … 7 = Sunday. */
function clinicClosedOn(...closedDays: number[]): ClinicConfig {
  return {
    ...VILLADENT,
    schedule: [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
      dayOfWeek,
      shifts: closedDays.includes(dayOfWeek)
        ? []
        : [{ name: 'Mañana', start: '08:00', end: '12:00' }],
    })),
  };
}

describe('SlotPicker', () => {
  let fixture: ComponentFixture<SlotPicker>;
  let emitted: SlotSelection[];
  let store: FakeStore;

  beforeEach(() => {
    store = createFakeStore({ now: NOW, session: null });
    store.availability.mockImplementation(async (dentistId: string, _procedureId: string, date: string) => {
      if (date !== THURSDAY) return [];
      if (dentistId === 'd3') return ['09:00'];
      if (dentistId === 'd2') return ['10:00'];
      return ['08:00', '08:30', '10:00', '10:30', '11:00', '14:00'];
    });
    TestBed.configureTestingModule({ providers: [provideFakeStore(store), provideFakeClinicConfig()] });
  });

  /** Reloads the module double with another clinic: its schedule owns the closed days. */
  function withClinic(config: ClinicConfig): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideFakeStore(store), provideFakeClinicConfig(config)],
    });
  }

  async function render(value: SlotSelection, extra: Record<string, unknown> = {}): Promise<HTMLElement> {
    fixture = TestBed.createComponent(SlotPicker);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('dentists', store.dentists());
    fixture.componentRef.setInput('procedures', store.procedures());
    fixture.componentRef.setInput('now', NOW);
    for (const [key, v] of Object.entries(extra)) fixture.componentRef.setInput(key, v);
    emitted = [];
    fixture.componentInstance.valueChange.subscribe((v) => emitted.push(v));
    fixture.detectChanges();
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function hours(el: HTMLElement): string[] {
    return Array.from(el.querySelectorAll('[aria-label^="Horarios de la"] button')).map((b) => text(b));
  }

  it('asks for the missing choices before showing hours', async () => {
    const el = await render({ dentistId: '', procedureId: '', date: '', time: '' });
    expect(text(el)).toContain(
      'Selecciona el procedimiento, el odontólogo y el día para ver los horarios disponibles.',
    );
    expect(hours(el)).toEqual([]);
  });

  // The procedure decides which dentists can take the appointment, so it comes first and the
  // dentist list below it only offers the ones who perform it.
  it('asks for the procedure first and then shows only the dentists who perform it', async () => {
    const procedures = [{ id: 'p1', name: 'Blanqueamiento', durationMinutes: 60, priceCop: 90000, dentistIds: ['d2'] }];
    const el = await render({ dentistId: '', procedureId: '', date: '', time: '' }, { procedures });
    expect(Array.from(el.querySelectorAll('h2')).map((heading) => text(heading))).toEqual([
      '1. ¿Qué procedimiento necesitas?',
      '2. ¿Con quién deseas tu cita?',
      '3. Elige el día',
      '4. Elige la hora',
    ]);
    expect(text(el)).toContain('Elige primero el procedimiento para ver los odontólogos que lo realizan.');
    expect(el.querySelector('[aria-label="Odontólogo"]')).toBeNull();

    fixture.componentRef.setInput('value', { dentistId: '', procedureId: 'p1', date: '', time: '' });
    fixture.detectChanges();
    const cards = Array.from(el.querySelectorAll<HTMLElement>('[aria-label="Odontólogo"] button'));
    expect(cards).toHaveLength(1);
    expect(text(cards[0])).toContain('Dr. Andrés Peña');
  });

  it('showcase: offers the procedures as cards instead of a select', async () => {
    const el = await render({ dentistId: '', procedureId: '', date: '', time: '' }, { showcase: true });
    expect(el.querySelector('#sp-proc-select')).toBeNull();

    const group = el.querySelector('[aria-label="Procedimiento"]') as HTMLElement;
    expect(group).not.toBeNull();
    const cards = Array.from(group.querySelectorAll<HTMLButtonElement>('button'));
    expect(cards).toHaveLength(store.procedures().length);
    expect(cards[0].getAttribute('role')).toBe('radio');
    expect(text(cards[0])).toContain(store.procedures()[0].name);
    expect(text(cards[0])).toContain('30 min');

    cards[0].click();
    expect(emitted.at(-1)?.procedureId).toBe(store.procedures()[0].id);

    fixture.componentRef.setInput('value', emitted.at(-1));
    fixture.detectChanges();
    expect(cards[0].getAttribute('aria-checked')).toBe('true');
  });

  it('says so when no active dentist performs the chosen procedure', async () => {
    const procedures = [{ id: 'p1', name: 'Blanqueamiento', durationMinutes: 60, priceCop: 90000, dentistIds: ['d9'] }];
    const el = await render(
      { dentistId: '', procedureId: 'p1', date: '', time: '' },
      { procedures },
    );
    expect(text(el)).toContain('Ningún odontólogo activo realiza este procedimiento. Elige otro procedimiento.');
  });

  it('lets the week range shrink so the row fits a 320px viewport', async () => {
    // Two 48px buttons plus the range must fit inside 288px of content width.
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '' });
    const range = Array.from(el.querySelectorAll('span')).find((span) => span.className.includes('text-center'));
    expect(range, 'week range label').toBeDefined();
    expect(range?.classList.contains('min-w-0')).toBe(true);
    expect(range?.classList.contains('min-w-44')).toBe(false);
    expect(range?.classList.contains('sm:min-w-44')).toBe(true);
  });

  it('renders only the free slots of the chosen dentist and procedure', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '' });
    const shown = hours(el);
    expect(shown).toContain('8:00 AM');
    expect(shown).toContain('8:30 AM');
    expect(shown).toContain('10:00 AM');
    expect(shown).not.toContain('9:00 AM');
    expect(shown).not.toContain('9:30 AM');
    expect(shown).not.toContain('3:00 PM');
    expect(text(el)).toContain('Solo se muestran horarios donde caben los 30 minutos');
  });

  it('hides the starts that overlap the chosen hour', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p4', date: THURSDAY, time: '08:00' });
    const shown = hours(el);
    // Exodoncia lasts 60 minutes: 08:00–09:00 collides with the 08:30 start.
    expect(shown).toContain('8:00 AM');
    expect(shown).not.toContain('8:30 AM');
    expect(shown).toContain('10:00 AM');
  });

  it('uses the agenda of each dentist independently', async () => {
    const el = await render({ dentistId: 'd3', procedureId: 'p1', date: THURSDAY, time: '' });
    expect(hours(el)).toContain('9:00 AM');
  });

  it('emits the chosen hour keeping the rest of the selection', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '' });
    getByText<HTMLButtonElement>(el, '[aria-label="Horarios de la mañana"] button', '10:00 AM').click();
    expect(emitted).toEqual([{ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '10:00' }]);
  });

  it('clears the hour when the dentist changes', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '10:00' });
    getByText<HTMLButtonElement>(el, '[aria-label="Odontólogo"] button', 'Dr. Andrés Peña').click();
    expect(emitted).toEqual([{ dentistId: 'd2', procedureId: 'p1', date: THURSDAY, time: '' }]);
  });

  it('disables past days and the previous-week button in the current week', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: '', time: '' });
    const days = el.querySelectorAll<HTMLButtonElement>('[aria-label="Día"] button');
    expect(days).toHaveLength(7);
    expect(days[0].disabled).toBe(true); // Monday 12
    expect(text(days[0])).toContain('Pasado');
    expect(days[2].disabled).toBe(false); // today
    expect(text(days[2])).toContain('Hoy');
    expect(el.querySelector<HTMLButtonElement>('[aria-label="Semana anterior"]')?.disabled).toBe(true);
    expect(text(el)).toContain('12 - 18 de octubre de 2026');
  });

  it('keeps the four steps in one column and three dentist cards from sm', async () => {
    const el = await render({ dentistId: '', procedureId: 'p1', date: '', time: '' });
    const grid = el.querySelector('[aria-label="Odontólogo"]') as HTMLElement;
    expect(grid.className).toContain('sm:grid-cols-3');
    expect(grid.className).not.toContain('lg:grid-cols-1');
  });

  it('marks Saturday as closed and keeps Sunday selectable', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: '', time: '' });
    const days = Array.from(el.querySelectorAll<HTMLButtonElement>('[aria-label="Día"] button'));
    const saturday = days[5];
    expect(text(saturday)).toContain('Sáb');
    expect(saturday.disabled).toBe(true);
    expect(saturday.getAttribute('aria-label')).toBe('sábado 17 de octubre de 2026: la clínica no abre');
    expect(saturday.tabIndex).toBe(-1);
    const sunday = days[6];
    expect(text(sunday)).toContain('Dom');
    expect(sunday.disabled).toBe(false);
    expect(sunday.getAttribute('aria-label')).toBe('domingo 18 de octubre de 2026');
  });

  it('names every day with its full date and state for assistive tech', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: '', time: '' });
    const days = Array.from(el.querySelectorAll<HTMLButtonElement>('[aria-label="Día"] button'));
    expect(days[0].getAttribute('aria-label')).toBe('lunes 12 de octubre de 2026: día pasado');
    expect(days[2].getAttribute('aria-label')).toBe('miércoles 14 de octubre de 2026, hoy');
    expect(days[3].getAttribute('aria-label')).toBe('jueves 15 de octubre de 2026');
  });

  it('offers the Sunday morning slots when Sunday is chosen', async () => {
    store.availability.mockResolvedValue(['08:00', '08:30', '09:00', '12:00', '12:30']);
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: SUNDAY, time: '' });
    expect(hours(el)).toEqual(['8:00 AM', '8:30 AM', '9:00 AM', '12:00 PM', '12:30 PM']);
    expect(store.availability).toHaveBeenCalledWith('d1', 'p1', SUNDAY, false);
  });

  // The staff screens read the authenticated availability: the public one is throttled per
  // client IP, which the clinic shares with its patients, and the manual panel lost its hours.
  it('asks for the staff availability read when the panel is staff', async () => {
    store.availability.mockResolvedValue(['08:00']);
    await render({ dentistId: 'd1', procedureId: 'p1', date: SUNDAY, time: '' }, { staff: true });
    expect(store.availability).toHaveBeenCalledWith('d1', 'p1', SUNDAY, true);
  });

  it('offers no slot buttons on a closed Saturday', async () => {
    store.availability.mockResolvedValue(['08:00', '08:30']);
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: SATURDAY, time: '' });
    expect(hours(el)).toEqual([]);
    expect(text(el)).toContain('La clínica no abre los sábados. Elige otro día.');
    expect(store.availability).not.toHaveBeenCalled();
  });

  // The closed-day sentence named Saturday whatever day the clinic closes.
  it('names the weekday the clinic is actually closed on', async () => {
    withClinic(clinicClosedOn(1)); // Monday closed, every other day open.
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: NEXT_MONDAY, time: '' });
    expect(text(el)).toContain('La clínica no abre los lunes. Elige otro día.');
    expect(text(el)).not.toContain('La clínica no abre los sábados');
    expect(hours(el)).toEqual([]);
  });

  it('names Sunday on a clinic that closes on Sunday', async () => {
    withClinic(clinicClosedOn(7));
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: SUNDAY, time: '' });
    expect(text(el)).toContain('La clínica no abre los domingos. Elige otro día.');
    expect(text(el)).not.toContain('La clínica no abre los sábados');
  });

  it('navigates to the next week', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: '', time: '' });
    el.querySelector<HTMLButtonElement>('[aria-label="Semana siguiente"]')?.click();
    fixture.detectChanges();
    expect(text(el)).toContain('19 - 25 de octubre de 2026');
    expect(el.querySelector<HTMLButtonElement>('[aria-label="Semana anterior"]')?.disabled).toBe(false);
  });

  it('shows the fixed dentist and procedure when rescheduling', async () => {
    const el = await render(
      { dentistId: 'd1', procedureId: 'p4', date: '', time: '' },
      { fixedDentist: true, fixedProcedure: true },
    );
    expect(el.querySelector('[aria-label="Odontólogo"]')).toBeNull();
    expect(text(el)).toContain('Dra. Laura Villamizar');
    expect(text(el)).toContain('Exodoncia');
    expect(text(el)).toContain('Hora disponible');
  });

  it('uses selects in compact mode, asking for the procedure before the dentist', async () => {
    const el = await render({ dentistId: '', procedureId: '', date: '', time: '' }, { compact: true });
    expect(el.querySelector('#sp-dentista-select')).toBeNull();
    expect(text(el)).toContain('Elige primero el procedimiento para ver los odontólogos que lo realizan.');

    const procedure = el.querySelector<HTMLSelectElement>('#sp-proc-select') as HTMLSelectElement;
    procedure.value = 'p3';
    procedure.dispatchEvent(new Event('change'));
    fixture.componentRef.setInput('value', emitted[0]);
    fixture.detectChanges();

    const select = el.querySelector<HTMLSelectElement>('#sp-dentista-select') as HTMLSelectElement;
    select.value = 'd3';
    select.dispatchEvent(new Event('change'));
    expect(emitted).toEqual([
      { dentistId: '', procedureId: 'p3', date: '', time: '' },
      { dentistId: 'd3', procedureId: 'p3', date: '', time: '' },
    ]);
  });

  it('applies the nav button styles through a real class binding', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: '', time: '' });
    const next = el.querySelector<HTMLButtonElement>('[aria-label="Semana siguiente"]') as HTMLButtonElement;
    expect(next.className).toContain('rounded-md');
    expect(next.className).toContain('size-12');
    expect(next.className).not.toContain('${');
  });

  it('keeps the empty hints as plain text, without dashed placeholder boxes', async () => {
    const el = await render({ dentistId: '', procedureId: '', date: '', time: '' });
    const hint = Array.from(el.querySelectorAll('p')).find((p) =>
      text(p).includes('para ver los horarios disponibles'),
    ) as HTMLElement;
    expect(hint.className).toContain('text-muted-foreground');
    expect(hint.className).not.toContain('border-dashed');
    expect(hint.className).not.toContain('${');
  });

  it('announces the available hours in a dedicated status, not the whole section', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '' });
    const hours = el.querySelector('[aria-labelledby="sp-hora"]') as HTMLElement;
    expect(hours.hasAttribute('aria-live')).toBe(false);
    const status = hours.querySelector('[role="status"]') as HTMLElement;
    expect(status.className).toContain('sr-only');
    expect(text(status)).toBe('6 horarios disponibles el jueves 15 de octubre de 2026.');
  });

  it('keeps the day grid at four columns and the hour chips at the 44px bar', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '' });
    const grid = el.querySelector('[aria-label="Día"]') as HTMLElement;
    expect(grid.className).toContain('grid-cols-4');
    expect(grid.className).toContain('sm:grid-cols-7');
    const chip = el.querySelector('[aria-label="Horarios de la mañana"] button') as HTMLElement;
    expect(chip.className).toContain('min-h-11');
  });

  it('labels the time groups in sentence case', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '' });
    const groups = Array.from(el.querySelectorAll('[aria-label^="Horarios de la"]'));
    expect(groups).toHaveLength(2);
    for (const group of groups) {
      const label = group.previousElementSibling as HTMLElement;
      expect(label.className).not.toContain('uppercase');
      expect(text(label)).toMatch(/^(Mañana|Tarde)$/);
    }
  });

  it('prints «Consultar» when the procedure has no price instead of «$ 0»', async () => {
    const procedures = [
      { id: 'p1', name: 'Valoración', durationMinutes: 30, priceCop: 0, dentistIds: ['d1'] },
    ];
    const el = await render({ dentistId: '', procedureId: '', date: '', time: '' }, { procedures });
    const option = (el.querySelector('#sp-proc-select') as HTMLSelectElement).options[1];
    expect(option.textContent?.trim()).toBe('Valoración · 30 min · Consultar');
  });

  it('supports radiogroups with roving tabindex and arrow keys', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '10:00' });
    expect(el.querySelectorAll('[role="radiogroup"]').length).toBeGreaterThan(0);
    const morning = el.querySelector('[aria-label="Horarios de la mañana"]') as HTMLElement;
    const buttons = Array.from(morning.querySelectorAll<HTMLButtonElement>('button'));
    expect(buttons.length).toBeGreaterThan(1);
    const selected = getByText<HTMLButtonElement>(morning, 'button', '10:00 AM');
    expect(selected.getAttribute('role')).toBe('radio');
    expect(selected.getAttribute('aria-checked')).toBe('true');
    expect(selected.tabIndex).toBe(0);
    expect(buttons.filter((b) => b !== selected).every((b) => b.tabIndex === -1)).toBe(true);
    const next = buttons[buttons.indexOf(selected) + 1];
    selected.focus();
    selected.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(next);
    expect(emitted.length).toBe(1);
    expect(emitted[0].time).not.toBe('10:00');
  });

  // The procedure is a single choice from a catalog that can grow: a dropdown lists every
  // available procedure and starts on the placeholder instead of a preselected card.
  it('offers the procedures in a dropdown that starts on the placeholder', async () => {
    const el = await render({ dentistId: '', procedureId: '', date: '', time: '' });
    const select = el.querySelector<HTMLSelectElement>('#sp-proc-select') as HTMLSelectElement;
    expect(select).not.toBeNull();
    expect(select.options[0].value).toBe('');
    expect(select.options[0].textContent?.trim()).toBe('Selecciona el procedimiento');
    const labels = Array.from(select.options)
      .slice(1)
      .map((option) => option.textContent?.trim());
    expect(labels).toContain('Limpieza · 30 min · $\u00a030.000');
    expect(labels).toContain('Exodoncia · 60 min · $\u00a080.000');

    select.value = 'p3';
    select.dispatchEvent(new Event('change'));
    expect(emitted).toEqual([{ dentistId: '', procedureId: 'p3', date: '', time: '' }]);
  });

  // The chosen dentist card grew: printing the check took 24px + gap away from the name, so
  // the text wrapped into more lines. The check is now painted over the card's edge, outside
  // the row layout, so every card keeps the same text width (and the compact height).
  it('#7: paints the check over the card so choosing a dentist never resizes it', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: '', time: '' });
    const cards = Array.from(el.querySelectorAll<HTMLElement>('[aria-label="Odontólogo"] button'));
    expect(cards).toHaveLength(3);

    const marks = cards.map((card) => card.querySelector('svg'));
    expect(marks.every((mark) => mark !== null)).toBe(true);
    for (const mark of marks) {
      // Out of the flow: no width taken from the name, whichever card is chosen.
      expect(mark?.classList.contains('absolute')).toBe(true);
      expect(mark?.classList.contains('size-5')).toBe(true);
      expect(mark?.getAttribute('aria-hidden')).toBe('true');
    }

    const chosen = cards.find((card) => card.getAttribute('aria-checked') === 'true');
    expect(chosen).toBeDefined();
    const chosenMark = chosen?.querySelector('svg');
    expect(chosenMark?.classList.contains('text-primary')).toBe(true);
    expect(chosenMark?.classList.contains('invisible')).toBe(false);

    // The text column keeps its full width; the check never becomes a flex sibling.
    const text = chosen?.querySelector('span.flex-1');
    expect(text?.contains(chosenMark ?? null)).toBe(false);

    for (const card of cards.filter((card) => card !== chosen)) {
      const mark = card.querySelector('svg');
      expect(mark?.classList.contains('invisible')).toBe(true);
      expect(mark?.classList.contains('text-primary')).toBe(false);
    }
  });

  it('keeps the first enabled day as the tab stop when nothing is checked', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: '', time: '' });
    const days = Array.from(el.querySelectorAll<HTMLButtonElement>('[aria-label="Día"] button'));
    const tabbable = days.filter((d) => d.tabIndex === 0 && !d.disabled);
    expect(tabbable).toHaveLength(1);
    expect(text(tabbable[0])).toContain('Hoy');
  });

  it('CP-RNF02-02: keeps visible dates keyboard reachable when paging away from the selected date', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '' });
    const days = () => Array.from(el.querySelectorAll<HTMLButtonElement>('[aria-label="Día"] button'));
    const checked = () => days().find((day) => day.getAttribute('aria-checked') === 'true');
    const tabStops = () => days().filter((day) => !day.disabled && day.tabIndex === 0);
    expect(tabStops()).toEqual([checked()]);
    el.querySelector<HTMLButtonElement>('[aria-label="Semana siguiente"]')!.click();
    fixture.detectChanges();
    expect(checked()).toBeUndefined();
    expect(tabStops()).toEqual([days().find((day) => !day.disabled)]);
    expect(emitted).toEqual([]);
    el.querySelector<HTMLButtonElement>('[aria-label="Semana anterior"]')!.click();
    fixture.detectChanges();
    expect(checked()).toBeDefined();
    expect(tabStops()).toEqual([checked()]);
  });

  it.each(['10:00', '14:00'])('CP-RNF02-02: keeps both time groups reachable with %s selected', async (time) => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time });
    for (const group of el.querySelectorAll('[aria-label^="Horarios de la"]')) {
      const buttons = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
      const checked = buttons.filter((button) => button.getAttribute('aria-checked') === 'true');
      expect(checked).toHaveLength((time === '10:00') === group.getAttribute('aria-label')!.endsWith('mañana') ? 1 : 0);
      expect(buttons.filter((button) => button.tabIndex === 0)).toEqual([checked[0] ?? buttons[0]]);
    }
    expect(emitted).toEqual([]);
  });

  it('lets a lone dentist span the public choice grid', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: '', time: '' }, {
      dentists: store.dentists().slice(0, 1),
      procedures: store.procedures().slice(0, 1),
    });
    const group = el.querySelector('[role="radiogroup"][aria-label="Odontólogo"]')!;
    const options = group.querySelectorAll('[role="radio"]');
    expect(options).toHaveLength(1);
    expect(options[0].classList.contains('col-span-full')).toBe(true);
    expect(options[0].getAttribute('aria-checked')).toBe('true');
  });

  it('labels picker sections with h2 headings', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '' });
    expect(el.querySelector('h3')).toBeNull();
    expect(el.querySelectorAll('h2')).toHaveLength(4);
  });

  it('formats the week range with a hyphen separator', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: '', time: '' });
    expect(text(el)).toContain('12 - 18 de octubre de 2026');
    expect(text(el)).not.toMatch(/[–—]/);
  });

  it('CP-RF11-09: shows the dentist photo and falls back to initials when absent', async () => {
    const el = await render({ dentistId: '', procedureId: 'p1', date: '', time: '' });
    const andres = getByText<HTMLButtonElement>(el, '[aria-label="Odontólogo"] button', 'Dr. Andrés Peña');
    const photo = andres.querySelector('img');
    expect(photo?.getAttribute('src')).toBe('https://example.test/andres.jpg');
    expect(photo?.getAttribute('alt')).toBe('');

    const laura = getByText<HTMLButtonElement>(el, '[aria-label="Odontólogo"] button', 'Dra. Laura Villamizar');
    expect(laura.querySelector('img')).toBeNull();
    expect(text(laura)).toContain('LV');
  });

  it('CP-RF11-09: shows academic titles and description while keeping the radio role', async () => {
    const el = await render({ dentistId: '', procedureId: 'p1', date: '', time: '' });
    const andres = getByText<HTMLButtonElement>(el, '[aria-label="Odontólogo"] button', 'Dr. Andrés Peña');
    expect(andres.getAttribute('role')).toBe('radio');
    expect(text(andres)).toContain('Ortodoncia');
    expect(text(andres)).toContain('Especialista en ortodoncia con brackets y alineadores.');

    const laura = getByText<HTMLButtonElement>(el, '[aria-label="Odontólogo"] button', 'Dra. Laura Villamizar');
    expect(text(laura)).toContain('Ortodoncia · Estética dental');
  });

  // The card repeated «Ortodoncia» when the description was the specialty itself.
  it('prints the description only when it says more than the specialty', async () => {
    const dentists: Dentist[] = [
      {
        id: 'd1',
        name: 'Dra. Laura Villamizar',
        specialty: 'Ortodoncia',
        description: 'Ortodoncia',
        initials: 'LV',
        photoUrl: null,
      },
      {
        id: 'd2',
        name: 'Dr. Andrés Peña',
        specialty: 'Ortodoncia',
        description: 'Brackets y alineadores.',
        initials: 'AP',
        photoUrl: null,
      },
    ];
    const el = await render({ dentistId: '', procedureId: 'p1', date: '', time: '' }, { dentists });
    const laura = getByText<HTMLButtonElement>(el, '[aria-label="Odontólogo"] button', 'Dra. Laura Villamizar');
    // One readable «Ortodoncia»: the specialty, not the specialty plus the same description.
    expect(text(laura).split('Ortodoncia')).toHaveLength(2);
    const andres = getByText<HTMLButtonElement>(el, '[aria-label="Odontólogo"] button', 'Dr. Andrés Peña');
    expect(text(andres)).toContain('Ortodoncia');
    expect(text(andres)).toContain('Brackets y alineadores.');
  });

  it('CP-RF11-09: keeps the existing dentist selection behavior', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '10:00' });
    getByText<HTMLButtonElement>(el, '[aria-label="Odontólogo"] button', 'Dra. Camila Ortiz').click();
    expect(emitted).toEqual([{ dentistId: 'd3', procedureId: 'p1', date: THURSDAY, time: '' }]);
  });

  it('CP-RF11-10: keeps the chosen procedure selected in the dropdown', async () => {
    const el = await render({ dentistId: '', procedureId: 'p4', date: '', time: '' });
    const select = el.querySelector<HTMLSelectElement>('#sp-proc-select') as HTMLSelectElement;
    expect(select.value).toBe('p4');
  });

  // With a 60-minute procedure the list kept offering 08:30 after 08:00 was chosen, an
  // hour the visitor cannot keep because the procedure already runs 08:00-09:00.
  it('hides the starts that overlap the chosen hour and keeps the rest', async () => {
    store.availability.mockResolvedValue(['08:00', '08:30', '09:00', '10:00', '11:00', '14:00']);
    const el = await render({ dentistId: 'd1', procedureId: 'p4', date: THURSDAY, time: '08:00' });
    const offered = hours(el);
    expect(offered).not.toContain('8:30 AM');
    expect(offered).toContain('9:00 AM');
    expect(offered).toContain('10:00 AM');
    // The chosen hour itself stays on screen, still checked.
    expect(getByText<HTMLButtonElement>(el, '[aria-label="Horarios de la mañana"] button', '8:00 AM')
      .getAttribute('aria-checked')).toBe('true');
  });

  // Nothing is hidden while no hour is chosen: the API's list is painted as it arrives.
  it('keeps every slot offered while no hour is chosen', async () => {
    store.availability.mockResolvedValue(['08:00', '08:30', '09:00', '10:00']);
    const el = await render({ dentistId: 'd1', procedureId: 'p4', date: THURSDAY, time: '' });
    expect(hours(el)).toEqual(['8:00 AM', '8:30 AM', '9:00 AM', '10:00 AM']);
  });

  // The filter follows the chosen hour only, so changing the day or the procedure drops both.
  it('clears the hour when the day or the procedure changes so the overlap filter resets', async () => {
    store.availability.mockResolvedValue(['08:00', '08:30', '09:00']);
    const el = await render({ dentistId: 'd1', procedureId: 'p4', date: THURSDAY, time: '08:00' });
    getByText<HTMLButtonElement>(el, '[aria-label="Día"] button', '16').click();
    expect(emitted).toEqual([{ dentistId: 'd1', procedureId: 'p4', date: '2026-10-16', time: '' }]);

    fixture.componentRef.setInput('value', emitted[0]);
    fixture.detectChanges();
    const procedure = el.querySelector<HTMLSelectElement>('#sp-proc-select') as HTMLSelectElement;
    procedure.value = 'p1';
    procedure.dispatchEvent(new Event('change'));
    expect(emitted[1]).toEqual({ dentistId: 'd1', procedureId: 'p1', date: '2026-10-16', time: '' });
  });

  // CP-RF01-02 keeps its wording: a dentist with no hours that day still says so.
  it('CP-RF01-02: shows the no-availability message when the dentist has no schedule that day', async () => {
    store.availability.mockResolvedValue([]);
    const el = await render({ dentistId: 'd2', procedureId: 'p1', date: THURSDAY, time: '' });
    expect(hours(el)).toEqual([]);
    expect(text(el)).toContain('No hay horarios disponibles este día. Prueba con otro día.');
  });

  it('shows focus with a full-opacity 2px ring on picker controls', async () => {
    const el = await render({ dentistId: 'd1', procedureId: 'p1', date: THURSDAY, time: '' });
    const controls = [
      el.querySelector('[aria-label="Semana siguiente"]') as HTMLElement,
      el.querySelector('[aria-label="Día"] button') as HTMLElement,
      getByText<HTMLButtonElement>(el, '[aria-label="Horarios de la mañana"] button', '8:00 AM'),
    ];
    for (const control of controls) {
      expect(control.className).toContain('focus-visible:ring-2');
      expect(control.className).toContain('focus-visible:ring-ring');
      expect(control.className).not.toContain('ring-4');
    }
  });
});
