import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { makeAppointment } from '../../../core/testing/appointment.fixture';
import { createFakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { ASSISTANT_SESSION, DENTIST_SESSION } from '../../../shared/testing/session';
import { text } from '../../../shared/testing/dom';
import { AgendaDetailPanel } from './agenda-detail-panel';

const BASE = makeAppointment({
  id: 'c9',
  code: 'VD-1049',
  patientName: 'Rosa Elvira Jaimes',
  patientPhone: '3135556677',
  procedureId: 'p4',
  procedureName: 'Exodoncia',
  dentistId: 'd1',
  dentistName: 'Dra. Laura Villamizar',
  date: '2026-10-14',
  time: '14:00',
  durationMinutes: 60,
  status: 'Pendiente',
});

async function render(
  selected: typeof BASE | null,
  upcoming: (typeof BASE)[] = [],
  session = ASSISTANT_SESSION,
): Promise<{ fixture: ComponentFixture<AgendaDetailPanel>; el: HTMLElement; store: ReturnType<typeof createFakeStore> }> {
  TestBed.resetTestingModule();
  const store = createFakeStore({ appointments: [{ ...BASE }], session });
  await TestBed.configureTestingModule({
    imports: [AgendaDetailPanel],
    providers: [provideFakeStore(store)],
  }).compileComponents();
  const fixture = TestBed.createComponent(AgendaDetailPanel);
  fixture.componentRef.setInput('selected', selected);
  fixture.componentRef.setInput('upcoming', upcoming);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, store };
}

function button(el: HTMLElement, label: string): HTMLButtonElement {
  const found = [...el.querySelectorAll('button')].find((node) => (node.textContent ?? '').trim() === label);
  if (!found) throw new Error(`button "${label}" not found`);
  return found as HTMLButtonElement;
}

describe('AgendaDetailPanel', () => {
  it('shows the empty state and the "Por atender" list', async () => {
    const { el } = await render(null, [{ ...BASE }]);
    expect(text(el)).toContain('Selecciona una cita');
    expect(text(el)).toContain('Por atender');
    expect(text(el)).toContain('Rosa Elvira Jaimes');
  });

  it('renders the selected appointment, applies a status action and announces it', async () => {
    const { fixture, el } = await render({ ...BASE });
    expect(text(el)).toContain('Rosa Elvira Jaimes');
    expect(text(el)).toContain('Exodoncia');
    expect(text(el)).toContain('2:00 PM – 3:00 PM');

    button(el, 'Confirmar').click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text(el)).toContain('Asistencia confirmada.');
  });

  it('emits reschedule instead of changing the status', async () => {
    const { fixture, el } = await render({ ...BASE });
    const emitted: string[] = [];
    fixture.componentInstance.reschedule.subscribe((appointment) => emitted.push(appointment.id));
    button(el, 'Reprogramar').click();
    expect(emitted).toEqual(['c9']);
  });

  it('offers only "Restaurar" for a cancelled appointment', async () => {
    const { el } = await render({ ...BASE, status: 'Cancelada' });
    expect(text(el)).toContain('Restaurar');
    expect(text(el)).not.toContain('Confirmar');
    expect(text(el)).not.toContain('Reprogramar');
  });

  it('links to WhatsApp with the 57 prefix', async () => {
    const { el } = await render({ ...BASE });
    const link = el.querySelector('a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('https://wa.me/573135556677');
  });

  it('exports the patient data for administrators', async () => {
    const { fixture, el, store } = await render({ ...BASE });
    expect(text(el)).toContain('Exportar datos del paciente');

    const createObjectURL = vi.fn(() => 'blob:patient');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    button(el, 'Exportar datos del paciente').click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(store.exportPatient).toHaveBeenCalledWith(1);
    expect(text(el)).toContain('Datos del paciente exportados.');

    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it('hides the export action from non-admin staff', async () => {
    const { el } = await render({ ...BASE }, [], DENTIST_SESSION);

    expect(text(el)).not.toContain('Exportar datos del paciente');
  });
});
