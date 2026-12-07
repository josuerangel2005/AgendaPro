import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DENTISTS, PROCEDURES } from '../../../shared/testing/fake-store';
import { STATUS_STYLES } from '../../../core/data/status-styles';
import { ClinicConfig } from '../../../core/clinic/clinic-config.service';
import { Appointment, Dentist, Procedure } from '../../../core/models';
import { makeAppointment } from '../../../core/testing/appointment.fixture';
import { text } from '../../../shared/testing/dom';
import { provideFakeClinicConfig, VILLADENT } from '../../../shared/testing/clinic-config.fixture';
import { DayAgenda } from './day-agenda';

const DAY = '2026-10-14';
const SATURDAY = '2026-10-17';
const SUNDAY = '2026-10-18';
const MONDAY = '2026-10-19';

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

/** A 15-minute procedure, the shortest slot: its block is the smallest touch target. */
const SHORT_PROCEDURE: Procedure = { id: 'test-short', name: 'Revisión', durationMinutes: 15, priceCop: 20000 };

function withShortProcedure<T>(run: () => T): T {
  (PROCEDURES as unknown as Procedure[]).push(SHORT_PROCEDURE);
  try {
    return run();
  } finally {
    (PROCEDURES as unknown as Procedure[]).pop();
  }
}

const APPOINTMENTS: Appointment[] = [
  // 08:30 Limpieza (30 min) → top (30 × 2.4) + 2 = 74px, height 72 − 4 = 68px.
  makeAppointment({
    id: 'a1',
    dentistId: 'd1',
    procedureId: 'p1',
    procedureName: 'Limpieza',
    durationMinutes: 30,
    time: '08:30',
    patientName: 'Gloria Mantilla',
  }),
  // 14:00 Exodoncia (60 min): the two hours the clinic closes only keep the 40px divider,
  // so top (360 × 2.4) − 248 + 2 = 618px, height 144 − 4 = 140px.
  makeAppointment({
    id: 'a2',
    dentistId: 'd1',
    procedureId: 'p4',
    procedureName: 'Exodoncia',
    durationMinutes: 60,
    time: '14:00',
    patientName: 'Rosa Jaimes',
    patientPhone: '3135556677',
  }),
  makeAppointment({
    id: 'a3',
    dentistId: 'd3',
    procedureId: 'p3',
    procedureName: 'Endodoncia',
    durationMinutes: 30,
    time: '10:00',
    patientName: 'Luz Pérez',
    status: 'Cancelada',
  }),
];

describe('DayAgenda', () => {
  let fixture: ComponentFixture<DayAgenda>;
  let el: HTMLElement;
  let selected: Appointment[];

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideFakeClinicConfig()] });
  });

  /** Reloads the module double with another clinic: its schedule owns the closed days. */
  function withClinic(config: ClinicConfig): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideFakeClinicConfig(config)] });
  }

  function render(
    input: {
      dentists?: readonly Dentist[];
      appointments?: readonly Appointment[];
      dateKey?: string;
      /** The traditional timeline is what the geometry tests pin, so they opt out. */
      compact?: boolean;
    } = {},
  ): void {
    fixture = TestBed.createComponent(DayAgenda);
    fixture.componentRef.setInput('dentists', input.dentists ?? DENTISTS);
    fixture.componentRef.setInput('appointments', input.appointments ?? APPOINTMENTS);
    fixture.componentRef.setInput('dateKey', input.dateKey ?? DAY);
    fixture.componentRef.setInput('compact', input.compact ?? false);
    selected = [];
    fixture.componentInstance.selected.subscribe((a) => selected.push(a));
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  }

  function block(name: string): HTMLButtonElement {
    return el.querySelector(`button[aria-label^="${name},"]`) as HTMLButtonElement;
  }

  function columns(): NodeListOf<HTMLElement> {
    return el.querySelectorAll('[aria-label^="Agenda de "]');
  }

  /** Hour labels of the time axis, in order. */
  function axisLabels(): string[] {
    return Array.from(el.querySelectorAll('span.right-2')).map((label) => text(label));
  }

  function frame(): HTMLElement {
    return el.lastElementChild as HTMLElement;
  }

  const originalMatchMedia = window.matchMedia;

  function stubNarrow(matches: boolean): void {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: () => ({ matches, addEventListener(): void {}, removeEventListener(): void {} }),
    });
  }

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  });

  it('renders one column per dentist with the hour axis', () => {
    render();
    const cols = columns();
    expect(Array.from(cols).map((c) => c.getAttribute('aria-label'))).toEqual([
      'Agenda de Dra. Laura Villamizar',
      'Agenda de Dr. Andrés Peña',
      'Agenda de Dra. Camila Ortiz',
    ]);
    expect((el.querySelector('.grid') as HTMLElement).style.gridTemplateColumns).toBe(
      '5rem repeat(3, minmax(0, 1fr))',
    );
    // 08:00-18:00 with the closed hours reduced to the 40px divider and no outer margin:
    // 600 min × 2.4 − 248 = 1192px.
    expect((cols[0] as HTMLElement).style.height).toBe('1192px');
    expect(text(el)).toContain('8:00 AM');
    expect(text(el)).toContain('6:00 PM');
    expect(el.querySelector('[data-testid="descanso"]')).toBeNull();
    expect(frame().style.maxWidth).toBe('');
  });

  it('starts and ends the timeline on the first and last hour, with no outer bands', () => {
    render();
    const rules = Array.from(columns()[0].querySelectorAll<HTMLElement>('.border-border'));
    // The opening hour sits on the header's edge and the closing one on the bottom edge.
    expect(rules[0].style.top).toBe('0px');
    expect(rules[rules.length - 1].style.top).toBe('1192px');

    const labels = Array.from(el.querySelectorAll<HTMLElement>('span.right-2'));
    // The first and last labels hang from their own line instead of being centred on it,
    // which is what the margin used to buy.
    expect(labels[0].style.top).toBe('0px');
    expect(labels[0].className).not.toContain('-translate-y-1/2');
    expect(labels[labels.length - 1].className).toContain('-translate-y-full');
    expect(labels.find((label) => text(label) === '2:00 PM')).not.toBeUndefined();
  });

  it('positions and sizes each block by start time and duration', () => {
    render();
    const morning = block('Gloria Mantilla');
    expect(morning.style.top).toBe('74px');
    expect(morning.style.height).toBe('68px');
    const afternoon = block('Rosa Jaimes');
    expect(afternoon.style.top).toBe('618px');
    expect(afternoon.style.height).toBe('140px');
    expect(text(afternoon)).toContain('Exodoncia · 2:00 PM-3:00 PM');
    // Blocks of 100px or more also show the phone.
    expect(text(afternoon)).toContain('313 555 6677');
    expect(text(morning)).not.toContain('300 000 0000');
    expect(afternoon.getAttribute('aria-label')).toBe('Rosa Jaimes, Exodoncia, 2:00 PM, Pendiente');
  });

  it('separates the time range with a hyphen, never an en or em dash', () => {
    render();
    expect(text(block('Rosa Jaimes'))).toContain('Exodoncia · 2:00 PM-3:00 PM');
    expect(text(el)).not.toContain('–');
    expect(text(el)).not.toContain('—');
  });

  it('prints the status through the shared canon label, not the raw enum', () => {
    render();
    // Labels match the enum values today; this pins the canon as the single source.
    expect(text(block('Luz Pérez'))).toContain(STATUS_STYLES['Cancelada'].label);
    expect(block('Rosa Jaimes').getAttribute('aria-label')).toBe(
      `Rosa Jaimes, Exodoncia, 2:00 PM, ${STATUS_STYLES['Pendiente'].label}`,
    );
  });

  it('shows an empty state when the day has no appointments', () => {
    render({ dentists: [DENTISTS[0]], appointments: [] });
    expect(columns()).toHaveLength(0);
    expect(Array.from(frame().querySelectorAll('p'), text)).toEqual([
      'No hay citas para este día',
      'Cambia de fecha o registra una cita nueva.',
    ]);
    expect(frame().style.maxWidth).toBe('');
  });

  it('places each appointment in its dentist column', () => {
    render();
    const cols = columns();
    expect(cols[0].querySelectorAll('button')).toHaveLength(2);
    expect(cols[1].querySelectorAll('button')).toHaveLength(0);
    expect(cols[2].querySelectorAll('button')).toHaveLength(1);
  });

  it('keeps cancelled appointments visible, struck through', () => {
    render();
    const cancelled = block('Luz Pérez');
    expect(cancelled).not.toBeNull();
    expect(cancelled.className).toContain('line-through');
    expect(cancelled.className).toContain('border-l-agenda-cancelada');
    expect(text(cancelled)).toContain('Cancelada');
  });

  it('emits the selected appointment', () => {
    render();
    block('Rosa Jaimes').click();
    expect(selected.map((a) => a.id)).toEqual(['a2']);
  });

  it('keeps appointment blocks as plain buttons without listitem roles', () => {
    render();
    expect(el.querySelector('[role="listitem"]')).toBeNull();
    expect(el.querySelector('button[role]')).toBeNull();
    expect(block('Rosa Jaimes').tagName).toBe('BUTTON');
  });

  it('exposes each dentist column as a labelled group', () => {
    render();
    for (const column of Array.from(columns())) {
      expect(column.getAttribute('role')).toBe('group');
      expect(column.getAttribute('aria-label')).toBeTruthy();
    }
  });

  it('caps the populated singleton frame at the time axis plus the existing lane cap, borders included', () => {
    render({ dentists: [DENTISTS[0]] });
    expect((el.querySelector('.grid') as HTMLElement).style.gridTemplateColumns).toBe('5rem minmax(0, 30rem)');
    expect(text(frame())).toContain('8:00 AM');
    expect(text(frame())).toContain('6:00 PM');
    // The cap is the border-box width, so the frame never grows past its column.
    expect(frame().style.maxWidth).toBe('calc(2px + 35rem)');
    expect(frame().classList.contains('box-content')).toBe(false);
  });

  it('keeps a 15-minute block proportional while its touch area reaches 44px', () => {
    withShortProcedure(() => {
      const short = makeAppointment({
        id: 's1',
        dentistId: 'd1',
        procedureId: SHORT_PROCEDURE.id,
        procedureName: SHORT_PROCEDURE.name,
        durationMinutes: SHORT_PROCEDURE.durationMinutes,
        time: '09:00',
        patientName: 'Nicolás Ríos',
      });
      render({ appointments: [short] });
      const compact = block('Nicolás Ríos');
      // The visual block keeps its proportional height: 15 min × 2.4 − 4 = 32px.
      expect(compact.style.height).toBe('32px');
      // The interactive area grows 6px per side (after:-top-1.5/-bottom-1.5): 32 + 12 = 44px.
      expect(compact.className).toContain('after:-top-1.5');
      expect(compact.className).toContain('after:-bottom-1.5');
      // The button must not clip its own hit area: clipping lives on the inner wrapper.
      expect(compact.className).not.toContain('overflow-hidden');
      expect(6 + 6 + 32).toBeGreaterThanOrEqual(44);
    });
  });

  it('switches the visible dentist with toggle buttons reachable by keyboard', () => {
    stubNarrow(true);
    render();
    const group = el.querySelector('[aria-label="Odontólogo a mostrar"]') as HTMLElement;
    expect(group.getAttribute('role')).toBe('group');
    expect(group.querySelector('[role="tab"]')).toBeNull();
    const buttons = Array.from(group.querySelectorAll('button'));
    expect(buttons).toHaveLength(3);
    // Every option stays in the natural tab order (no roving tabindex).
    for (const button of buttons) {
      expect(button.getAttribute('tabindex')).toBeNull();
    }
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
    // Keyboard activation on a native button fires click: the pressed state follows.
    buttons[1].click();
    fixture.detectChanges();
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
    const cols = columns();
    expect(cols).toHaveLength(1);
    expect(cols[0].getAttribute('aria-label')).toBe('Agenda de Dr. Andrés Peña');
  });

  it('also caps the frame when dentist toggles leave one visible lane', () => {
    stubNarrow(true);
    render();
    expect(columns()).toHaveLength(1);
    // The cap is the border-box width, so the frame never grows past its column.
    expect(frame().style.maxWidth).toBe('calc(2px + 35rem)');
    expect(frame().classList.contains('box-content')).toBe(false);
  });

  it('falls back to the first dentist when the visible one leaves the list', () => {
    stubNarrow(true);
    render();
    const buttons = Array.from(
      el.querySelectorAll<HTMLButtonElement>('[aria-label="Odontólogo a mostrar"] button'),
    );
    buttons[2].click();
    fixture.detectChanges();
    expect(columns()).toHaveLength(1);
    fixture.componentRef.setInput('dentists', [DENTISTS[0], DENTISTS[1]]);
    fixture.detectChanges();
    const cols = columns();
    expect(cols).toHaveLength(1);
    expect(cols[0].getAttribute('aria-label')).toBe('Agenda de Dra. Laura Villamizar');
  });

  it('draws no current-time line on the timeline', () => {
    render();
    expect(el.querySelector('.bg-destructive.h-0\\.5')).toBeNull();
  });

  it('draws a divider where the clinic closes, with 12:00 above it and 2:00 below', () => {
    render();
    const divider = el.querySelector('[data-testid="divisor"]') as HTMLElement;
    // 12:00 is 240 min after the axis start: 240 × 2.4 = 576px, one row of 40px.
    expect(divider.style.top).toBe('576px');
    expect(divider.style.height).toBe('40px');
    // No word on the band: the axis states the hours it covers.
    expect(text(divider)).toBe('');

    const labels = Array.from(el.querySelectorAll<HTMLElement>('span.right-2'));
    const noon = labels.find((label) => text(label) === '12:00 PM') as HTMLElement;
    const afternoon = labels.find((label) => text(label) === '2:00 PM') as HTMLElement;
    // 12:00 hangs above the band and 2:00 PM below it, so neither is painted over.
    expect(noon.style.top).toBe('576px');
    expect(noon.className).toContain('-translate-y-full');
    expect(afternoon.style.top).toBe('616px');
    expect(afternoon.className).not.toContain('-translate-y');
  });

  it('leaves no half-hour rule inside the divider', () => {
    render();
    const rules = Array.from(columns()[0].querySelectorAll<HTMLElement>('.border-border\\/60'));
    const tops = rules.map((rule) => Number.parseInt(rule.style.top, 10));
    // 12:30 and 13:30 do not exist: those minutes are the band itself.
    expect(tops).not.toContain(648);
    expect(tops).not.toContain(792);
    expect(tops).toContain(504);
  });

  describe('compact view', () => {
    /** Hour labels and the break row, in the order they render. */
    function rows(): string[] {
      const table = el.querySelector('[data-testid="agenda-compacta"]') as HTMLElement;
      return Array.from(
        table.querySelectorAll('[data-testid="hora"], [data-testid="descanso"]'),
      ).map((node) => (node.hasAttribute('data-testid') && node.getAttribute('data-testid') === 'descanso'
        ? 'Descanso'
        : text(node)));
    }

    it('renders only the hours with an appointment, in order', () => {
      render({ compact: true });
      // 08:30 and 14:00 in d1, 10:00 in d3: three active hours, and no break row.
      expect(rows()).toEqual([
        '8:30 AM - 9:00 AM',
        '10:00 AM - 10:30 AM',
        '2:00 PM - 3:00 PM',
      ]);
    });

    it('keeps one cell per dentist in every row, empty when that dentist has nothing', () => {
      render({ compact: true });
      const cells = Array.from(
        el.querySelectorAll('[role="group"][aria-label^="Citas de "]'),
      ) as HTMLElement[];
      // Three dentists × three active hours, empty cells included.
      expect(cells).toHaveLength(9);
      const empty = el.querySelector(
        '[aria-label="Citas de Dra. Laura Villamizar a las 10:00 AM"]',
      ) as HTMLElement;
      expect(empty.querySelectorAll('button')).toHaveLength(0);
      const busy = el.querySelector(
        '[aria-label="Citas de Dra. Camila Ortiz a las 10:00 AM"]',
      ) as HTMLElement;
      expect(busy.querySelectorAll('button')).toHaveLength(1);
    });

    it('draws each appointment as a card in its hour, without timeline geometry', () => {
      render({ compact: true });
      const cards = Array.from(
        el.querySelectorAll('[data-testid="agenda-compacta"] button[aria-label^="Rosa Jaimes,"]'),
      ) as HTMLButtonElement[];
      expect(cards).toHaveLength(1);
      expect(cards[0].className).not.toContain('absolute');
      expect(cards[0].style.top).toBe('');
      expect(text(cards[0])).toContain('Exodoncia');
      expect(text(cards[0])).not.toContain('2:00 PM');
    });

    it('opens compact by default, with only the hours somebody works', () => {
      // No `compact` input: this is the component's own default.
      fixture = TestBed.createComponent(DayAgenda);
      fixture.componentRef.setInput('dentists', DENTISTS);
      fixture.componentRef.setInput('appointments', APPOINTMENTS);
      fixture.componentRef.setInput('dateKey', DAY);
      fixture.detectChanges();
      el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="agenda-compacta"]')).not.toBeNull();
      expect(columns()).toHaveLength(0);
    });

    it('renders the traditional timeline when the page turns the compact view off', () => {
      render({ compact: false });
      expect(el.querySelector('[data-testid="agenda-compacta"]')).toBeNull();
      expect(columns()).toHaveLength(3);
    });

    it('draws no divider in the compact table', () => {
      render({ compact: true });
      expect(el.querySelector('[data-testid="divisor"]')).toBeNull();
      expect(rows()).toEqual([
        '8:30 AM - 9:00 AM',
        '10:00 AM - 10:30 AM',
        '2:00 PM - 3:00 PM',
      ]);
    });

    it('keeps the empty and closed states untouched', () => {
      render({ compact: true, appointments: [] });
      expect(el.querySelector('[data-testid="agenda-compacta"]')).toBeNull();
      expect(text(frame())).toContain('No hay citas para este día');
    });
  });

  it('uses the Sunday window for the axis and draws no lunch band', () => {    const sunday = makeAppointment({ id: 'su1', dentistId: 'd1', time: '12:30', patientName: 'Ana Beltrán' });
    render({ dateKey: SUNDAY, appointments: [sunday] });
    // 08:00-13:00: the afternoon is not part of the day.
    expect(axisLabels()).toEqual(['8:00 AM', '9:00 AM', '10:00 AM', '11:00 AM', '12:00 PM', '1:00 PM']);
    expect(text(el)).not.toContain('Descanso');
    // 300 min × 2.4 = 720px, no outer margin.
    expect((columns()[0] as HTMLElement).style.height).toBe('720px');
    // 12:30 → (270 × 2.4) + 2 = 650px; height 30 × 2.4 − 4 = 68px.
    expect(block('Ana Beltrán').style.top).toBe('650px');
    expect(block('Ana Beltrán').style.height).toBe('68px');
  });

  it('shows a closed state on Saturday instead of an empty grid', () => {
    render({ dateKey: SATURDAY, appointments: [], dentists: [DENTISTS[0]] });
    expect(columns()).toHaveLength(0);
    expect(text(frame())).toContain('La clínica no abre los sábados');
    expect(text(frame())).not.toContain('No hay citas para este día');
  });

  it('keeps already booked Saturday appointments visible on a closed day', () => {
    const legacy = makeAppointment({ id: 'sat1', dentistId: 'd1', time: '10:00', patientName: 'Rosa Jaimes' });
    render({ dateKey: SATURDAY, appointments: [legacy] });
    expect(block('Rosa Jaimes')).not.toBeNull();
    expect(block('Rosa Jaimes').style.top).toBe('290px');
    expect(text(el)).toContain('La clínica no abre los sábados');
  });

  // The banner named Saturday whatever day the clinic closes.
  it('names the weekday the clinic is actually closed on', () => {
    withClinic(clinicClosedOn(1)); // Monday closed.
    render({ dateKey: MONDAY, appointments: [], dentists: [DENTISTS[0]] });
    expect(text(frame())).toContain('La clínica no abre los lunes');
    expect(text(frame())).not.toContain('sábados');
    expect(text(frame())).not.toContain('No hay citas para este día');
  });

  it('names Sunday on a clinic that closes on Sunday', () => {
    withClinic(clinicClosedOn(7));
    const legacy = makeAppointment({ id: 'su1', dentistId: 'd1', time: '12:30', patientName: 'Ana Beltrán' });
    render({ dateKey: SUNDAY, appointments: [legacy] });
    expect(text(el)).toContain(
      'La clínica no abre los domingos: solo se muestran las citas ya agendadas.',
    );
    expect(block('Ana Beltrán')).not.toBeNull();
  });
});
