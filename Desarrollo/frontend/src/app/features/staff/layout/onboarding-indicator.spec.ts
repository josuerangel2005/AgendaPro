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
        provideRouter([{ path: 'panel/configuracion', component: BlankPage }]),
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

  it('CP-RF18-05: opens a menu with the pending summary and the link to the settings', async () => {
    const { el, fixture } = await open();
    trigger(el).click();
    fixture.detectChanges();

    const menu = el.querySelector('[role="menu"]') as HTMLElement;
    expect(text(menu)).toContain('3 pasos pendientes para terminar de configurar tu clínica');
    const link = menu.querySelector('[role="menuitem"]') as HTMLAnchorElement;
    expect(text(link)).toBe('Ir a la configuración');
    expect(link.getAttribute('href')).toBe('/panel/configuracion#primeros-pasos');
    expect(TestBed.inject(Router).url).toBe('/');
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
