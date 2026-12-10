import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ClinicApi } from '../../../core/api/clinic-api';
import type { OnboardingChecklistItemDto } from '../../../core/api/api.types';
import { provideFakeStore, createFakeStore } from '../../../shared/testing/fake-store';
import { ASSISTANT_SESSION, DENTIST_SESSION } from '../../../shared/testing/session';
import { settle, text } from '../../../shared/testing/dom';
import { OnboardingChecklist } from './onboarding-checklist';

class FakeClinicApi {
  readonly onboardingChecklist = vi.fn(async (): Promise<OnboardingChecklistItemDto[]> => []);
}

const ITEMS: OnboardingChecklistItemDto[] = [
  { key: 'schedule', label: 'Configura tu horario de atención', done: true, route: '/panel/configuracion' },
  { key: 'procedures', label: 'Agrega tus procedimientos', done: false, route: '/panel/procedimientos' },
  { key: 'dentists', label: 'Registra a tus odontólogos', done: false, route: '/panel/personal' },
  { key: 'whatsapp', label: 'Conecta tu WhatsApp', done: false, route: '/panel/configuracion' },
];

describe('OnboardingChecklist', () => {
  afterEach(() => vi.restoreAllMocks());

  async function open(options: {
    items: OnboardingChecklistItemDto[];
    session?: typeof ASSISTANT_SESSION;
    api?: boolean;
  }): Promise<{ el: HTMLElement; api: FakeClinicApi }> {
    const api = new FakeClinicApi();
    api.onboardingChecklist.mockResolvedValue(options.items);
    const providers: unknown[] = [
      provideRouter([]),
      provideFakeStore(createFakeStore({ session: options.session ?? ASSISTANT_SESSION })),
    ];
    if (options.api !== false) providers.push({ provide: ClinicApi, useValue: api });
    TestBed.configureTestingModule({ providers });

    const fixture: ComponentFixture<OnboardingChecklist> =
      TestBed.createComponent(OnboardingChecklist);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, api };
  }

  it('CP-RF18-05: renders «Primeros pasos» with a link per step and marks the done ones', async () => {
    const { el } = await open({ items: ITEMS });

    expect(text(el)).toContain('Primeros pasos');
    const hrefs = Array.from(el.querySelectorAll('a[href]')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(ITEMS.map((item) => item.route));
    expect(el.querySelectorAll('.sr-only').length).toBeGreaterThanOrEqual(4);
    expect(text(el).match(/Completado/g)?.length).toBe(1);
    expect(text(el).match(/Pendiente/g)?.length).toBe(3);
  });

  // CP-RNF01-02: the step labels come from the API and can arrive after the first paint. A
  // long unbreakable token used to widen the card past the 360px viewport, so every flex and
  // grid level of the row must be able to shrink and wrap its text.
  it('CP-RNF01-02: los pasos encogen y parten etiquetas largas', async () => {
    const { el } = await open({ items: ITEMS });

    const rows = Array.from(el.querySelectorAll('ul[role="list"] > li')) as HTMLElement[];
    expect(rows).toHaveLength(ITEMS.length);
    rows.forEach((row, index) => {
      expect(row.className).toContain('min-w-0');
      const link = row.querySelector('a') as HTMLElement;
      expect(link.className).toContain('min-w-0');
      const label = link.querySelector('span.break-words') as HTMLElement;
      expect(label).not.toBeNull();
      expect(label.className).toContain('min-w-0');
      expect(text(label)).toBe(ITEMS[index].label);
    });
  });

  it('CP-RF18-05: hides itself once every step is done', async () => {
    const { el } = await open({ items: ITEMS.map((item) => ({ ...item, done: true })) });

    expect(text(el)).not.toContain('Primeros pasos');
    expect(el.querySelector('section')).toBeNull();
  });

  it('CP-RF18-05: stays hidden for a non-administrator', async () => {
    const { el, api } = await open({ items: ITEMS, session: DENTIST_SESSION });

    expect(text(el)).not.toContain('Primeros pasos');
    expect(api.onboardingChecklist).not.toHaveBeenCalled();
  });

  it('CP-RF18-05: renders nothing when the API provider is absent', async () => {
    const { el } = await open({ items: ITEMS, api: false });

    expect(text(el)).not.toContain('Primeros pasos');
  });

  // The header indicator and the settings card read the same shared checklist.
  it('CP-RF18-05: shares a single load between every reader', async () => {
    const api = new FakeClinicApi();
    api.onboardingChecklist.mockResolvedValue(ITEMS);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideFakeStore(createFakeStore({ session: ASSISTANT_SESSION })),
        { provide: ClinicApi, useValue: api },
      ],
    });

    const first: ComponentFixture<OnboardingChecklist> = TestBed.createComponent(OnboardingChecklist);
    first.detectChanges();
    await settle();
    first.detectChanges();

    const second: ComponentFixture<OnboardingChecklist> =
      TestBed.createComponent(OnboardingChecklist);
    second.detectChanges();
    await settle();
    second.detectChanges();

    expect(api.onboardingChecklist).toHaveBeenCalledTimes(1);
    expect(text(second.nativeElement)).toContain('Primeros pasos');
  });
});
