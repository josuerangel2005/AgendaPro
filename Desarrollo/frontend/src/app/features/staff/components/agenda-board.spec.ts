import { ComponentFixture, TestBed } from '@angular/core/testing';
import { makeAppointment } from '../../../core/testing/appointment.fixture';
import { provideFakeClinicConfig, VILLADENT } from '../../../shared/testing/clinic-config.fixture';
import { DENTISTS } from '../../../shared/testing/fake-store';
import { text } from '../../../shared/testing/dom';
import { AgendaBoard } from './agenda-board';

const DAY = '2026-10-14';
const SATURDAY = '2026-10-17';
const NOW = new Date(2026, 9, 14, 9, 10);

function appointment(overrides: Parameters<typeof makeAppointment>[0] = {}) {
  return makeAppointment({ date: DAY, ...overrides });
}

const APPOINTMENTS = [
  appointment({ id: 'a1', patientName: 'Gloria Mantilla', dentistId: 'd1', procedureId: 'p1', time: '08:30', durationMinutes: 30 }),
  appointment({
    id: 'a2',
    patientName: 'Rosa Elvira Jaimes',
    dentistId: 'd1',
    procedureId: 'p4',
    procedureName: 'Exodoncia',
    time: '14:00',
    durationMinutes: 60,
    patientPhone: '3135556677',
  }),
  appointment({
    id: 'a3',
    patientName: 'Luz Pérez',
    dentistId: 'd3',
    procedureId: 'p3',
    procedureName: 'Endodoncia',
    time: '10:00',
    durationMinutes: 30,
    status: 'Cancelada',
  }),
  appointment({
    id: 'a4',
    patientName: 'Ana Ruiz',
    dentistId: 'd2',
    procedureId: 'p5',
    procedureName: 'Brackets',
    time: '09:00',
    durationMinutes: 90,
    status: 'Confirmada',
  }),
  appointment({
    id: 'a5',
    patientName: 'Mario Gil',
    dentistId: 'd2',
    procedureId: 'p5',
    procedureName: 'Brackets',
    time: '11:00',
    durationMinutes: 90,
    reminder: 'Enviado',
  }),
];

async function render(appointments = APPOINTMENTS, dateKey = DAY, now = NOW): Promise<ComponentFixture<AgendaBoard>> {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [AgendaBoard],
    providers: [provideFakeClinicConfig(VILLADENT)],
  }).compileComponents();
  const fixture = TestBed.createComponent(AgendaBoard);
  fixture.componentRef.setInput('dentists', DENTISTS);
  fixture.componentRef.setInput('appointments', appointments);
  fixture.componentRef.setInput('dateKey', dateKey);
  fixture.componentRef.setInput('today', DAY);
  fixture.componentRef.setInput('now', now);
  fixture.detectChanges();
  return fixture;
}

describe('AgendaBoard', () => {
  it('renders one column per dentist with the occupancy of the day', async () => {
    const fixture = await render();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-testid="odontologo"]').length).toBe(3);
    expect(text(el)).toContain('Dra. Laura Villamizar');
    expect(text(el)).toContain('19% ocupado');
    expect(text(el)).toContain('0% ocupado');
    expect(text(el)).toContain('Almuerzo');
  });

  it('draws an appointment block with the prototype status colour and reminder hint', async () => {
    const fixture = await render();
    const el = fixture.nativeElement as HTMLElement;
    const rosa = el.querySelector('button[aria-label="Rosa Elvira Jaimes, Exodoncia, 2:00 PM, Pendiente"]') as HTMLElement;
    expect(rosa).not.toBeNull();
    expect(rosa.className).toContain('bg-agenda-pendiente-bg');
    expect(text(el)).toContain('Confirmó por WhatsApp');
    expect(text(el)).toContain('Recordatorio enviado');
  });

  it('dims the cancelled appointment', async () => {
    const fixture = await render();
    const el = fixture.nativeElement as HTMLElement;
    const luz = el.querySelector('button[aria-label="Luz Pérez, Endodoncia, 10:00 AM, Cancelada"]') as HTMLElement;
    expect(luz).not.toBeNull();
    expect(luz.className).toContain('bg-agenda-cancelada-bg');
    expect(luz.className).toContain('opacity-60');
  });

  it('shows the red now line only on today', async () => {
    const today = await render();
    expect(text(today.nativeElement)).toContain('9:10 AM');

    const other = await render(APPOINTMENTS, '2026-10-15');
    expect(text(other.nativeElement)).not.toContain('9:10 AM');
  });

  it('shows the closed-day empty state on a day without opening hours', async () => {
    const fixture = await render([], SATURDAY);
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('La clínica no atiende este sábado');
    expect(el.querySelectorAll('[data-testid="odontologo"]').length).toBe(0);
  });

  it('emits the appointment that was clicked', async () => {
    const fixture = await render();
    const el = fixture.nativeElement as HTMLElement;
    const emitted: string[] = [];
    fixture.componentInstance.selected.subscribe((appointment) => emitted.push(appointment.id));
    (el.querySelector('button[aria-label^="Rosa Elvira Jaimes,"]') as HTMLButtonElement).click();
    expect(emitted).toEqual(['a2']);
  });
});
