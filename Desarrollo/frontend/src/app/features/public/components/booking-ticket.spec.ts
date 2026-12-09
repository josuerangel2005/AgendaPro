import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { formatCop } from '../../../shared/booking/slot-picker';
import { text } from '../../../shared/testing/dom';
import { BookingTicket } from './booking-ticket';

@Component({
  imports: [BookingTicket],
  template: `
    <aside
      appBookingTicket
      [procedureName]="procedureName"
      [priceCop]="priceCop"
      [durationMinutes]="durationMinutes"
      [dentistName]="dentistName"
      [date]="date"
      [time]="time"
    ></aside>
  `,
})
class Host {
  procedureName = '';
  priceCop: number | null = null;
  durationMinutes: number | null = null;
  dentistName = '';
  date = '';
  time = '';
}

describe('BookingTicket', () => {
  function render(values: Partial<Host> = {}): HTMLElement {
    const fixture = TestBed.createComponent(Host);
    Object.assign(fixture.componentInstance, values);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('labels the ticket as the appointment summary', () => {
    const el = render();
    expect(el.querySelector('aside')?.getAttribute('aria-label')).toBe('Resumen de tu cita');
    expect(text(el)).toContain('Resumen de tu cita');
  });

  it('shows «Por definir» placeholders until the visitor chooses', () => {
    const el = render();
    expect(text(el)).toContain('Elige un procedimiento');
    const values = Array.from(el.querySelectorAll('dd')).map((dd) => text(dd));
    expect(values).toEqual(['Por definir', 'Por definir', 'Por definir', 'Por definir']);
  });

  it('shows the chosen procedure, price, professional, date, time and duration', () => {
    const el = render({
      procedureName: 'Limpieza',
      priceCop: 30000,
      durationMinutes: 30,
      dentistName: 'Dra. Laura Villamizar',
      date: '2026-10-15',
      time: '10:00',
    });
    expect(text(el)).toContain('Limpieza');
    expect(text(el)).toContain(formatCop(30000).replace(/\s+/g, ' '));
    expect(text(el)).toContain('Dra. Laura Villamizar');
    expect(text(el)).toContain('15/10/2026');
    expect(text(el)).toContain('10:00 AM');
    expect(text(el)).toContain('30 min');
  });

  it('prints «Consultar» instead of a zero price', () => {
    const el = render({ procedureName: 'Valoración', priceCop: 0, durationMinutes: 30 });
    expect(text(el)).toContain('Consultar');
    expect(text(el)).not.toContain(formatCop(0).replace(/\s+/g, ' '));
  });
});
