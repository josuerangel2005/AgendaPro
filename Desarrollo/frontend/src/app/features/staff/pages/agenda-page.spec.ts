import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { formatCop } from '../../../shared/booking/slot-picker';
import { provideFakeClinicConfig } from '../../../shared/testing/clinic-config.fixture';
import { clickButton, settle, text } from '../../../shared/testing/dom';
import { createFakeStore, FakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { ASSISTANT_SESSION } from '../../../shared/testing/session';
import { makeAppointment } from '../../../core/testing/appointment.fixture';
import { AgendaPage } from './agenda-page';

// Wednesday 2026-10-14: d1 has Gloria (08:30) and Rosa (14:00); d2 and d3 have one each.
const NOW = new Date(2026, 9, 14, 9, 10);

const APPOINTMENTS = [
  makeAppointment({
    id: 'c1',
    code: 'VD-1046',
    patientName: 'Gloria Inés Mantilla',
    dentistId: 'd1',
    date: '2026-10-14',
    time: '08:30',
  }),
  makeAppointment({
    id: 'c2',
    code: 'VD-1047',
    patientName: 'Sebastián Gómez',
    dentistId: 'd2',
    date: '2026-10-14',
    time: '10:00',
  }),
  makeAppointment({
    id: 'c3',
    code: 'VD-1048',
    patientName: 'Hernando Ariza',
    dentistId: 'd3',
    date: '2026-10-14',
    time: '11:00',
  }),
  makeAppointment({
    id: 'c9',
    code: 'VD-1049',
    patientName: 'Rosa Elvira Jaimes',
    dentistId: 'd1',
    date: '2026-10-14',
    time: '14:00',
    procedureId: 'p4',
    procedureName: 'Exodoncia',
    durationMinutes: 60,
  }),
];

describe('AgendaPage', () => {
  let fixture: ComponentFixture<AgendaPage>;
  let el: HTMLElement;
  let store: FakeStore;

  beforeEach(async () => {
    store = createFakeStore({ now: NOW, session: ASSISTANT_SESSION, appointments: APPOINTMENTS.map((a) => ({ ...a })) });
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideFakeStore(store), provideFakeClinicConfig()],
    });
    fixture = TestBed.createComponent(AgendaPage);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  });

  async function refresh(): Promise<void> {
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
  }

  function boardColumns(): NodeListOf<HTMLElement> {
    return el.querySelectorAll('[data-testid="odontologo"]');
  }

  it('renders the prototype page head with the active count and long date', () => {
    expect(el.querySelector('h1')?.textContent).toContain('Agenda');
    expect(text(el)).toContain('4 citas activas');
    expect(text(el)).toContain('Miércoles 14 de octubre de 2026');
  });

  // CP-RF18-05: «Primeros pasos» lives in the clinic settings, never on the agenda.
  it('CP-RF18-05: no longer renders the «Primeros pasos» card', () => {
    expect(el.querySelector('app-onboarding-checklist')).toBeNull();
    expect(text(el)).not.toContain('Primeros pasos');
  });

  it('shows the four KPI cards with their icons and values', () => {
    const summary = el.querySelector('[aria-label="Resumen del día"]') as HTMLElement;
    expect(summary.querySelectorAll('app-icon')).toHaveLength(4);
    const summaryText = text(summary);
    expect(summaryText).toContain('Citas activas');
    expect(summaryText).toContain('Confirmadas');
    expect(summaryText).toContain('0%');
    expect(summaryText).toContain('Ingreso estimado');
    expect(summaryText).toContain(formatCop(170_000).replace(/\u00a0/g, ' '));
    expect(summaryText).toContain('Próxima cita');
    expect(summaryText).toContain('10:00 AM');
    expect(summaryText).toContain('Sebastián Gómez · Limpieza');
  });

  it('lists the status chips with counts and dims the empty ones', () => {
    const chips = Array.from(el.querySelectorAll('[aria-label="Resumen por estado"] li'));
    expect(chips).toHaveLength(6);
    const pendiente = chips.find((chip) => text(chip).includes('Pendiente')) as HTMLElement;
    expect(pendiente).toBeDefined();
    expect(pendiente.classList).not.toContain('opacity-50');
    expect(text(pendiente)).toContain('4');
    const confirmada = chips.find((chip) => text(chip).includes('Confirmada')) as HTMLElement;
    expect(confirmada).toBeDefined();
    expect(confirmada.classList).toContain('opacity-50');
    const cancelada = chips.find((chip) => text(chip).includes('Cancelada')) as HTMLElement;
    expect(cancelada.classList).toContain('opacity-50');
  });

  it('filters the board by dentist from the pill filter', async () => {
    expect(boardColumns()).toHaveLength(3);
    const filter = el.querySelector('[aria-label="Filtrar por odontólogo"]') as HTMLElement;
    clickButton(filter, 'Dr. Andrés Peña');
    await refresh();
    expect(boardColumns()).toHaveLength(1);
    expect(text(boardColumns()[0])).toContain('Dr. Andrés Peña');
    expect(text(el)).toContain('1 cita activa');
    clickButton(filter, 'Todos');
    await refresh();
    expect(boardColumns()).toHaveLength(3);
    expect(text(el)).toContain('4 citas activas');
  });

  // CP-RNF01-02: the pills carry the dentist's real name. A long unbreakable token used to
  // stretch a pill past the 360px viewport and pushed the whole document sideways (measured
  // in Chromium: scrollWidth 1283 > innerWidth 360). jsdom has no layout, so this pins the
  // contract that keeps the row inside the viewport: the group and its pills may shrink and
  // wrap long words instead of widening the page.
  it('CP-RNF01-02: el filtro por odontólogo encoge y parte nombres largos', () => {
    const filter = el.querySelector('[aria-label="Filtrar por odontólogo"]') as HTMLElement;
    expect(filter.className).toContain('flex-wrap');
    expect(filter.className).toContain('min-w-0');
    expect(filter.className).toContain('max-w-full');

    const pills = Array.from(filter.querySelectorAll('button'));
    expect(pills.length).toBeGreaterThan(1);
    for (const pill of pills) {
      expect(pill.className).toContain('max-w-full');
      expect(pill.className).toContain('min-w-0');
      expect(pill.className).toContain('break-words');
    }
  });

  it('renders the day appointments on the board', () => {
    expect(el.querySelector('button[aria-label^="Rosa Elvira Jaimes,"]')).not.toBeNull();
    expect(el.querySelector('button[aria-label^="Sebastián Gómez,"]')).not.toBeNull();
    expect(el.querySelectorAll('app-agenda-board button[aria-label]').length).toBeGreaterThanOrEqual(4);
  });

  it('opens the existing detail modal when an appointment is selected', async () => {
    const block = el.querySelector('button[aria-label^="Rosa Elvira Jaimes,"]') as HTMLElement;
    block.click();
    await refresh();
    expect(text(el)).toContain('Cita VD-1049');
    expect(text(el)).toContain('Rosa Elvira Jaimes');
  });

  it('opens the manual booking panel from the primary action', async () => {
    clickButton(el, 'Nueva cita');
    await refresh();
    expect(text(el)).toContain('Para solicitudes recibidas por llamada o WhatsApp.');
  });
});
