import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AssistantProfileDto, DentistProfileDto } from '../../../core/api/api.types';
import { Session } from '../../../core/models';
import { AppStore } from '../../../core/services/app-store.service';
import { CLOCK, SESSION_STORAGE } from '../../../core/services/tokens';
import { settle, getByText, text } from '../../../shared/testing/dom';
import {
  ASSISTANT_SESSION,
  AUDIT_ADMIN_SESSION,
  DENTIST_SESSION,
  memoryStorage,
} from '../../../shared/testing/session';
import { StaffUserMenu } from './staff-user-menu';

/** Any route matches, so a menu link or the logout may navigate without a page behind it. */
@Component({ selector: 'app-test-empty', template: '' })
class Empty {}

const NOW = new Date(2026, 9, 14, 9, 10);

function assistantProfile(photoUrl: string | null): AssistantProfileDto {
  return {
    id: 2,
    firstName: 'Ana',
    secondName: 'María',
    firstSurname: 'Rueda',
    secondSurname: null,
    fullName: 'Ana María Rueda',
    photoUrl,
    description: null,
  };
}

function dentistProfile(photoUrl: string | null): DentistProfileDto {
  return {
    id: 3,
    firstName: 'Laura',
    secondName: null,
    firstSurname: 'Villamizar',
    secondSurname: null,
    fullName: 'Laura Villamizar',
    specialty: 'Odontología general',
    photoUrl,
    academicTitles: null,
    description: null,
  };
}

describe('StaffUserMenu', () => {
  let http: HttpTestingController;
  let router: Router;

  function mount(session: Session): { fixture: ReturnType<typeof TestBed.createComponent<StaffUserMenu>>; el: HTMLElement } {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: Empty }]),
        { provide: CLOCK, useValue: () => new Date(NOW) },
        { provide: SESSION_STORAGE, useValue: memoryStorage(session) },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(StaffUserMenu);
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function trigger(el: HTMLElement): HTMLButtonElement {
    return el.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]') as HTMLButtonElement;
  }

  function openMenu(el: HTMLElement, fixture: { detectChanges: () => void }): void {
    trigger(el).click();
    fixture.detectChanges();
  }

  function items(el: HTMLElement): string[] {
    return Array.from(el.querySelectorAll('[role="menuitem"]')).map((item) => text(item as HTMLElement));
  }

  it('paints the profile photo inside the circle', async () => {
    const { fixture, el } = mount(ASSISTANT_SESSION);
    http.expectOne('/api/v1/assistants/me/profile').flush(assistantProfile('https://cdn.test/ana.jpg'));
    await settle();
    fixture.detectChanges();
    expect((el.querySelector('img') as HTMLImageElement).src).toBe('https://cdn.test/ana.jpg');
    expect(text(trigger(el).querySelector('[data-avatar]') as HTMLElement)).toBe('');
  });

  it('falls back to the initials when the profile has no photo', async () => {
    const { fixture, el } = mount(ASSISTANT_SESSION);
    http.expectOne('/api/v1/assistants/me/profile').flush(assistantProfile(null));
    await settle();
    fixture.detectChanges();

    expect(el.querySelector('img')).toBeNull();
    expect(text(trigger(el).querySelector('[data-avatar]') as HTMLElement)).toBe('AM');
  });

  it('reads the dentist photo from her own profile', async () => {
    const { fixture, el } = mount(DENTIST_SESSION);
    http.expectOne('/api/v1/dentists/me/profile').flush(dentistProfile('https://cdn.test/laura.jpg'));
    await settle();
    fixture.detectChanges();

    expect((el.querySelector('img') as HTMLImageElement).src).toBe('https://cdn.test/laura.jpg');
  });

  it('shows the name and the role of the signed-in person on the avatar tooltip', () => {
    const { el } = mount(ASSISTANT_SESSION);
    const tooltip = el.querySelector('[role="tooltip"]') as HTMLElement;

    expect(tooltip).not.toBeNull();
    expect(text(tooltip)).toContain('Ana María Rueda');
    expect(text(tooltip)).toContain('Auxiliar administrativa');
    // WCAG 2.5.3: the initials painted in the circle travel inside the accessible name.
    const label = trigger(el).getAttribute('aria-label') ?? '';
    expect(label).toContain('AM');
    expect(label).toContain('Ana María Rueda');
    expect(label).toContain('Auxiliar administrativa');
  });

  it('opens the account actions of the auxiliary from the avatar and moves the focus inside', async () => {
    const { fixture, el } = mount(ASSISTANT_SESSION);
    openMenu(el, fixture);
    await settle();

    // On a desktop «Configuración de la clínica» lives in the sidebar, not here.
    expect(items(el)).toEqual(['Mi perfil', 'Cerrar sesión']);
    expect(trigger(el).getAttribute('aria-expanded')).toBe('true');
    // The menu button pattern: opening moves the focus to the first action.
    expect(document.activeElement).toBe(el.querySelector('[role="menuitem"]'));
  });

  it('offers the dentist her profile and the logout, never the clinic settings', () => {
    const { fixture, el } = mount(DENTIST_SESSION);
    openMenu(el, fixture);

    expect(items(el)).toEqual(['Mi perfil', 'Cerrar sesión']);
  });

  it('closes the menu with Escape and returns the focus to the avatar', () => {
    const { fixture, el } = mount(ASSISTANT_SESSION);
    openMenu(el, fixture);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(items(el)).toEqual([]);
    expect(document.activeElement).toBe(trigger(el));
    expect(trigger(el).getAttribute('aria-expanded')).toBe('false');
  });

  it('closes the menu on a click outside it', () => {
    const { fixture, el } = mount(ASSISTANT_SESSION);
    openMenu(el, fixture);

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    fixture.detectChanges();

    expect(items(el)).toEqual([]);
  });

  it('moves the focus between the items with the arrow keys', () => {
    const { fixture, el } = mount(ASSISTANT_SESSION);
    openMenu(el, fixture);
    const menu = el.querySelector('[role="menu"]') as HTMLElement;
    const [first, second] = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'));

    first.focus();
    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(second);

    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement).toBe(first);
  });

  it('opens «Mi perfil» and closes the menu', async () => {
    const { fixture, el } = mount(ASSISTANT_SESSION);
    openMenu(el, fixture);

    (Array.from(el.querySelectorAll<HTMLElement>('[role="menuitem"]'))[0] as HTMLElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe('/panel/mi-perfil');
    expect(items(el)).toEqual([]);
  });

  it('paints the logout row, label and mark, in the destructive red', () => {
    const { fixture, el } = mount(ASSISTANT_SESSION);
    openMenu(el, fixture);
    const logout = Array.from(el.querySelectorAll('[role="menuitem"]')).at(-1) as HTMLElement;

    expect(text(logout)).toBe('Cerrar sesión');
    expect(logout.className).toContain('text-destructive');
    expect(logout.className).not.toContain('text-foreground');
    // The mark takes the row colour: an own `text-*` would break the pair.
    expect(logout.querySelector('svg')?.getAttribute('class') ?? '').not.toMatch(/\btext-/);
    // Every other row keeps the ink of the panel.
    const others = Array.from(el.querySelectorAll('[role="menuitem"]')).slice(0, -1);
    expect(others.every((item) => item.className.includes('text-foreground'))).toBe(true);
  });

  it('closes the session and goes back to the login screen', async () => {
    const { fixture, el } = mount(ASSISTANT_SESSION);
    openMenu(el, fixture);

    (Array.from(el.querySelectorAll<HTMLElement>('[role="menuitem"]')).at(-1) as HTMLElement).click();
    await fixture.whenStable();

    expect(TestBed.inject(AppStore).session()).toBeNull();
    expect(router.url).toBe('/ingreso');
  });

  it('keeps the working sections out of the account menu of a desktop, where the sidebar owns them', () => {
    const { fixture, el } = mount(AUDIT_ADMIN_SESSION);
    openMenu(el, fixture);

    expect(items(el)).toEqual(['Mi perfil', 'Cerrar sesión']);
  });

  /**
   * Below `lg` the bar of sections tucks away while the page scrolls, so the audit log
   * keeps a second door in the account menu, between «Mi perfil» and the clinic settings.
   */
  describe('on a phone', () => {
    function setViewport(width: number): void {
      Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
    }

    afterEach(() => setViewport(1024));

    it('lists «Auditoría» between «Mi perfil» and «Configuración de la clínica»', () => {
      setViewport(390);
      const { fixture, el } = mount(AUDIT_ADMIN_SESSION);
      openMenu(el, fixture);

      expect(items(el)).toEqual([
        'Mi perfil',
        'Auditoría',
        'Configuración de la clínica',
        'Cerrar sesión',
      ]);
      const audit = getByText(el, '[role="menuitem"]', 'Auditoría');
      expect(audit.getAttribute('href')).toBe('/panel/auditoria');
      // One decorative mark per row, the same history mark the bar paints (CP-RF17-04).
      expect(audit.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
    });

    it('hides «Auditoría» from a phone session without the permission', () => {
      setViewport(390);
      const { fixture, el } = mount(ASSISTANT_SESSION);
      openMenu(el, fixture);

      expect(items(el)).toEqual(['Mi perfil', 'Configuración de la clínica', 'Cerrar sesión']);
    });

    it('opens the audit screen from the phone menu and closes it', async () => {
      setViewport(390);
      const { fixture, el } = mount(AUDIT_ADMIN_SESSION);
      openMenu(el, fixture);

      getByText<HTMLElement>(el, '[role="menuitem"]', 'Auditoría').click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(router.url).toBe('/panel/auditoria');
      expect(items(el)).toEqual([]);
    });
  });
});
