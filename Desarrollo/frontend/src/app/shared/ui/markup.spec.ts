import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { STATUS_STYLES } from '../../core/data/status-styles';
import { makeAppointment } from '../../core/testing/appointment.fixture';
import { settle, text } from '../testing/dom';
import { createFakeStore, provideFakeStore } from '../testing/fake-store';
import { provideFakeClinicConfig } from '../testing/clinic-config.fixture';
import { AppointmentSummary } from './appointment-summary';
import { Logo } from './logo';
import { PublicFooter, PublicHeader } from './public-header';
import { ReminderBadge, StatusBadge } from './status-badge';
import { WhatsappBubble } from './whatsapp-bubble';

@Component({
  imports: [Logo, PublicHeader, PublicFooter, WhatsappBubble, AppointmentSummary, StatusBadge, ReminderBadge],
  template: `
    <header appPublicHeader></header>
    <app-logo id="compact-logo" href="/panel" [compact]="true" />
    <figure appWhatsappBubble [appointment]="appointment"></figure>
    <dl appAppointmentSummary [appointment]="appointment" class="w-full"></dl>
    <span id="badge" appStatusBadge status="Cancelada"></span>
    <app-reminder-badge status="Falló" detail="sin WhatsApp" />
    <footer appPublicFooter></footer>
  `,
})
class Host {
  readonly appointment = makeAppointment({
    code: 'VD-1049',
    patientName: 'Rosa Elvira Jaimes',
    patientPhone: '3135556677',
    procedureId: 'p4',
    procedureName: 'Exodoncia',
    durationMinutes: 60,
    date: '2026-10-14',
    time: '14:00',
  });
}

describe('shared ui markup', () => {
  it('uses self-hosted Geist text and mono families for the panel', () => {
    const styles = readFileSync(join(resolve(process.cwd()), 'src/styles.css'), 'utf8');
    expect(styles).toContain("--font-sans: 'Geist'");
    expect(styles).toContain("--font-mono: 'Geist Mono'");
    for (const family of ['geist', 'geist-mono']) {
      for (const subset of ['latin', 'latin-ext']) {
        const file = `${family}-${subset}-wght-normal.woff2`;
        expect(styles).toContain(`/fonts/${file}`);
        expect(readFileSync(join(resolve(process.cwd()), 'public/fonts', file), 'utf8').slice(0, 4)).toBe('wOF2');
      }
    }
  });

  function render(): HTMLElement {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideFakeStore(createFakeStore()), provideFakeClinicConfig()] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders the public header with the clinic logo and staff link', () => {
    const header = render().querySelector('header') as HTMLElement;
    // The link name repeats the visible name and tagline so axe's label-content-name-mismatch holds.
    expect(
      header
        .querySelector('a[aria-label="Villadent Odontología familiar en Villa del Rosario., ir al inicio"]')
        ?.getAttribute('href'),
    ).toBe('/');
    // The clinic of the host carries its own logo (S7), uploaded to Cloudinary.
    expect(
      header
        .querySelector(
          'a[aria-label="Villadent Odontología familiar en Villa del Rosario., ir al inicio"] img',
        )
        ?.getAttribute('src'),
    ).toBe('https://res.cloudinary.com/agendapro/villadent.png');
    expect(text(header)).toContain('Villadent');
    expect(text(header)).toContain('Odontología familiar en Villa del Rosario.');
    const staff = header.querySelector<HTMLAnchorElement>('a[href="/ingreso"]');
    expect(staff?.getAttribute('href')).toBe('/ingreso');
  });

  /**
   * S8: on a phone the header controls must fit. The staff link keeps its full label
   * for screen readers but paints the lock alone, and the logo is capped.
   */
  it('keeps the header inside a phone: capped logo and a compact staff pill', () => {
    const header = render().querySelector('header') as HTMLElement;

    const logos = Array.from(header.querySelectorAll('a[aria-label$="ir al inicio"] img'));
    expect(logos).toHaveLength(1);
    for (const image of logos) {
      expect(image.className).toContain('max-w-[9rem]');
      expect(image.className).toContain('object-contain');
    }

    expect(header.querySelector('app-theme-toggle')).toBeNull();

    const staff = header.querySelector('a[href="/ingreso"]') as HTMLAnchorElement;
    expect(staff.className).toContain('min-h-11');
    expect(staff.className).toContain('rounded-full');
    const label = staff.querySelector('span') as HTMLElement;
    expect(label.className).not.toContain('sr-only');
    expect(text(label)).toBe('Personal');
  });

  it('hides the staff link once the visitor is already on /ingreso', async () => {
    // The login page states "Ingreso del personal" in its h1; the header must not repeat it there.
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'ingreso', component: Host }]), provideFakeClinicConfig()] });
    const fixture = TestBed.createComponent(Host);
    await TestBed.inject(Router).navigateByUrl('/ingreso');
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();

    const header = (fixture.nativeElement as HTMLElement).querySelector('header') as HTMLElement;
    const staff = header.querySelector<HTMLAnchorElement>('a[href="/ingreso"]');
    expect(staff, 'staff link still rendered on /ingreso').toBeDefined();
    expect(staff?.classList.contains('hidden')).toBe(true);
  });

  it('renders the compact logo without the brand text', () => {
    const logo = render().querySelector('#compact-logo') as HTMLElement;
    expect(logo.querySelector('a')?.getAttribute('href')).toBe('/panel');
    expect(text(logo)).toBe('');
  });

  it('renders the WhatsApp reminder preview', () => {
    const bubble = render().querySelector('figure') as HTMLElement;
    expect(bubble.getAttribute('aria-label')).toBe('Vista previa del mensaje de WhatsApp');
    const content = text(bubble);
    expect(content).toContain('Hola Rosa, te recordamos tu cita en Centro Odontológico Villadent:');
    expect(content).toContain('14/10/2026 a las 2:00 PM');
    expect(content).toContain('Exodoncia con Dra. Laura Villamizar');
    expect(content).toContain('villadent.co/cita/enlace-personal');
    expect(content).toContain('WhatsApp · 14/10/2026 8:00 AM');
  });

  it('renders the appointment summary rows', () => {
    const dl = render().querySelector('dl') as HTMLElement;
    expect(dl.className).toContain('w-full');
    expect(dl.className).toContain('rounded-xl');
    const content = text(dl);
    expect(content).toContain('VD-1049');
    expect(content).toContain('miércoles 14 de octubre de 2026');
    expect(content).toContain('2:00 PM a 3:00 PM');
    expect(content).toContain('Exodoncia · 60 min');
    expect(content).toContain('Odontología general');
    expect(content).toContain('313 555 6677');
  });

  it('renders status and reminder badges', () => {
    const el = render();
    const badge = el.querySelector('#badge') as HTMLElement;
    expect(text(badge)).toBe('Cancelada');
    expect(badge.className).toContain('text-destructive');
    expect(text(el.querySelector('app-reminder-badge') as HTMLElement)).toBe('Recordatorio falló · sin WhatsApp');
  });

  it('renders the public footer contact data', () => {
    const footer = render().querySelector('footer') as HTMLElement;
    expect(text(footer)).toContain('Cra. 10 #21-14, Villa Del Rosario, Norte de Santander, Colombia');
    // One contact number only: the landline is gone, WhatsApp carries it.
    expect(text(footer)).not.toContain('645 12 34');
    // Weekdays plus Sunday, as the clinic opens now.
    expect(text(footer)).toContain('Lunes a viernes: 8:00 AM - 12:00 PM y 2:00 PM - 6:00 PM');
    expect(text(footer)).toContain('Domingo: 8:00 AM - 1:00 PM');
    expect(text(footer)).not.toContain('Lunes a sábado');
  });

  it('groups the footer as brand plus tagline on one side and contact on the other', () => {
    const footer = render().querySelector('footer') as HTMLElement;
    const [brand, contact] = [...footer.querySelectorAll('.public-container > div')] as HTMLElement[];

    // Left: who we are, then the invitation.
    expect(text(brand)).toContain('Centro Odontológico Villadent');
    expect(text(brand)).toContain('¡No dejes pasar la oportunidad de cuidar tu sonrisa!');

    // Right: phone, address and opening hours, each under its own label.
    expect(text(contact)).toContain('Contacto');
    expect(text(contact)).toContain('WhatsApp +57 314 4223133');
    expect(text(contact)).toContain('Horarios de atención');
    expect(text(contact)).toContain('Lunes a viernes: 8:00 AM - 12:00 PM y 2:00 PM - 6:00 PM');
    expect(text(contact)).toContain('Domingo: 8:00 AM - 1:00 PM');
  });

  it('shows the staff link as a compact button on phones and as text from sm up', () => {
    const header = render().querySelector('header') as HTMLElement;
    const staff = header.querySelector('a[href="/ingreso"]') as HTMLElement;
    // A real button on phones: border, 44px touch target, lock icon and a short label.
    expect(staff.className).toContain('border');
    expect(staff.className).toContain('min-h-11');
    expect(staff.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    // One label at every width: the full copy, not a mobile shorthand.
    const labels = Array.from(staff.querySelectorAll('span')).map((span) => text(span));
    expect(labels).toEqual(['Personal']);
  });

  it('gives the staff link a full-opacity 2px focus ring', () => {
    const header = render().querySelector('header') as HTMLElement;
    const staff = header.querySelector<HTMLAnchorElement>('a[href="/ingreso"]') as HTMLElement;
    expect(staff.className).toContain('focus-visible:ring-2');
    expect(staff.className).toContain('focus-visible:ring-ring');
    expect(staff.className).not.toContain('ring-4');
  });

  it('keeps the footer copy to one middle dot per line and hyphens as separators', () => {
    const footer = render().querySelector('footer') as HTMLElement;
    const lines = Array.from(footer.querySelectorAll('p')).map((p) => text(p));
    for (const line of lines) {
      expect((line.match(/·/g) ?? []).length).toBeLessThanOrEqual(1);
      expect(line).not.toMatch(/[–—]/);
    }
    expect(text(footer)).toContain('Cra. 10 #21-14, Villa Del Rosario, Norte de Santander, Colombia');
    expect(text(footer)).toContain('WhatsApp +57 314 4223133');
  });

  it('gives the summary status badge a definition term', () => {
    const dl = render().querySelector('dl') as HTMLElement;
    const badge = dl.querySelector('span[appStatusBadge]') as HTMLElement;
    expect(badge).not.toBeNull();
    const definition = badge.closest('dd');
    expect(definition).not.toBeNull();
    const term = definition?.parentElement?.querySelector('dt');
    expect(term).not.toBeNull();
    expect(text(term as HTMLElement)).toBe('Estado');
    expect((term as HTMLElement).className).toContain('sr-only');
  });

  it('renders status copy from the shared status map, never the raw enum value', () => {
    const el = render();
    const badge = el.querySelector('#badge') as HTMLElement;
    expect(text(badge)).toBe(STATUS_STYLES['Cancelada'].label);
    const source = readFileSync(join(resolve(process.cwd()), 'src/app/shared/ui/status-badge.ts'), 'utf8');
    expect(source).toMatch(/STATUS_STYLES\[this\.status\(\)\]\.label/);
    expect(source).not.toMatch(/\{\{\s*status\(\)\s*\}\}/);
  });
});
