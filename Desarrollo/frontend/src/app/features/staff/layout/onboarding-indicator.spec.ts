import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { ClinicApi } from '../../../core/api/clinic-api';
import { type OnboardingChecklistItemDto } from '../../../core/api/api.types';
import { type Session } from '../../../core/models';
import { createFakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { settle, text } from '../../../shared/testing/dom';
import { ASSISTANT_SESSION, DENTIST_SESSION } from '../../../shared/testing/session';
import { OnboardingIndicator } from './onboarding-indicator';

@Component({ selector: 'app-blank-page', template: '' })
class BlankPage {}

const ITEMS: OnboardingChecklistItemDto[] = [
  { key: 'schedule', label: 'Configura tu horario de atención', done: true, route: '/panel/configuracion' },
  { key: 'procedures', label: 'Agrega tus procedimientos', done: false, route: '/panel/procedimientos' },
  { key: 'dentists', label: 'Registra a tus odontólogos', done: false, route: '/panel/personal' },
  { key: 'whatsapp', label: 'Conecta tu WhatsApp', done: false, route: '/panel/configuracion' },
];

class FakeClinicApi {
  readonly onboardingChecklist = vi.fn(async (): Promise<OnboardingChecklistItemDto[]> => ITEMS);
}

describe('OnboardingIndicator', () => {
  afterEach(() => vi.restoreAllMocks());

  async function open(options: { items?: OnboardingChecklistItemDto[]; session?: Session | null; api?: FakeClinicApi } = {}) {
    const api = options.api ?? new FakeClinicApi();
    api.onboardingChecklist.mockResolvedValue(options.items ?? ITEMS);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'panel/configuracion', component: BlankPage },
          { path: 'panel/procedimientos', component: BlankPage },
          { path: 'panel/personal', component: BlankPage },
        ]),
        provideFakeStore(createFakeStore({ session: options.session ?? ASSISTANT_SESSION })),
        { provide: ClinicApi, useValue: api },
      ],
    });
    const fixture = TestBed.createComponent(OnboardingIndicator);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, api, fixture };
  }

  function trigger(el: HTMLElement): HTMLButtonElement {
    return el.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement;
  }

  it('CP-RF18-05: tells the administrator how many steps are still pending', async () => {
    const { el } = await open();

    expect(trigger(el).getAttribute('aria-label')).toBe('Primeros pasos: 3 pendientes');
    expect(text(trigger(el))).toContain('3');
  });

  it('CP-RF18-05: stays hidden for a non-administrator and asks nothing', async () => {
    const api = new FakeClinicApi();
    const { el } = await open({ session: DENTIST_SESSION, api });

    expect(el.querySelector('button[aria-haspopup="menu"]')).toBeNull();
    expect(api.onboardingChecklist).not.toHaveBeenCalled();
  });

  it('CP-RF18-05: hides itself once every step is done', async () => {
    const { el } = await open({ items: ITEMS.map((item) => ({ ...item, done: true })) });

    expect(el.querySelector('button[aria-haspopup="menu"]')).toBeNull();
  });

  it('CP-RF18-05: opens a menu with the progress counter and the link to the settings', async () => {
    const { el, fixture } = await open();
    trigger(el).click();
    fixture.detectChanges();

    const menu = el.querySelector('[role="menu"]') as HTMLElement;
    expect(text(menu)).toContain('1 de 4');
    const link = menu.querySelector(
      '[role="menuitem"][href="/panel/configuracion#primeros-pasos"]',
    ) as HTMLAnchorElement;
    expect(text(link)).toBe('Ir a la configuración');
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('lists every step with its done or pending state', async () => {
    const { el, fixture } = await open();
    trigger(el).click();
    fixture.detectChanges();

    const menu = el.querySelector('[role="menu"]') as HTMLElement;
    for (const item of ITEMS) {
      const row = menu.querySelector(`[data-step="${item.key}"]`) as HTMLElement;
      expect(row).not.toBeNull();
      expect(text(row)).toContain(item.label);
    }
    const done = menu.querySelector('[data-step="schedule"]') as HTMLElement;
    expect(done.querySelector('[role="menuitem"]')).toBeNull();
    expect(done.querySelector('a')).toBeNull();
    expect(menu.querySelector('[data-step="procedures"] [role="menuitem"]')).not.toBeNull();
  });

  it('reports progress in the progress bar and the counter', async () => {
    const { el, fixture } = await open();
    trigger(el).click();
    fixture.detectChanges();

    const menu = el.querySelector('[role="menu"]') as HTMLElement;
    const bar = menu.querySelector('[role="progressbar"]') as HTMLElement;
    expect(bar).not.toBeNull();
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe(String(ITEMS.length));
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
    expect(bar.getAttribute('aria-label')).toBe('Progreso de configuración');
    expect(text(menu)).toContain('1 de 4');
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('25%');
  });

  it('navigates to the route of a pending step and closes the menu', async () => {
    const { el, fixture } = await open();
    trigger(el).click();
    fixture.detectChanges();

    const link = el.querySelector(
      '[data-step="procedures"] [role="menuitem"]',
    ) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/panel/procedimientos');

    link.click();
    await settle();
    fixture.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/panel/procedimientos');
    expect(el.querySelector('[role="menu"]')).toBeNull();
  });

  it('leaves done steps out of the menu items', async () => {
    const { el, fixture } = await open();
    trigger(el).click();
    fixture.detectChanges();

    const menu = el.querySelector('[role="menu"]') as HTMLElement;
    const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
    const doneLabels = ITEMS.filter((item) => item.done).map((item) => item.label);
    for (const label of doneLabels) {
      expect(items.some((item) => text(item).includes(label))).toBe(false);
    }
    expect(items).toHaveLength(ITEMS.filter((item) => !item.done).length + 1);
  });

  it('CP-RF18-05: closes on Escape and returns the focus to the trigger', async () => {
    const { el, fixture } = await open();
    const button = trigger(el);
    button.focus();
    button.click();
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(el.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('CP-RF18-05: closes when the pointer goes somewhere else', async () => {
    const { el, fixture } = await open();
    trigger(el).click();
    fixture.detectChanges();

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    fixture.detectChanges();

    expect(el.querySelector('[role="menu"]')).toBeNull();
  });
});
