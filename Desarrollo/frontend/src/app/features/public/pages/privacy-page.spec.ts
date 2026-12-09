/** @vitest-environment-options {"url": "http://villadent.localhost/"} */
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';
import { ClinicConfig } from '../../../core/clinic/clinic-config.service';
import { provideFakeClinicConfig, VILLADENT } from '../../../shared/testing/clinic-config.fixture';
import { settle, text } from '../../../shared/testing/dom';

// Eager import so the lazy route resolves quickly.
import './privacy-page';

const EMPTY_MESSAGE = 'Esta clínica aún no ha publicado su política de privacidad.';

describe('PrivacyPage', () => {
  function configure(privacyPolicy: string): void {
    TestBed.resetTestingModule();
    const config: ClinicConfig = { ...VILLADENT, privacyPolicy };
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideFakeClinicConfig(config),
      ],
    });
  }

  async function open(): Promise<HTMLElement> {
    const harness = await RouterTestingHarness.create('/privacidad');
    await settle();
    harness.detectChanges();
    return harness.routeNativeElement as HTMLElement;
  }

  it('CP-RF16-03: renders the clinic privacy policy without signing in', async () => {
    configure('Primer párrafo de la política.\n\nSegundo párrafo con <strong>texto</strong>.');

    const el = await open();

    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Política de privacidad');
    const paragraphs = Array.from(el.querySelectorAll('article p')).map((p) => p.textContent?.trim());
    expect(paragraphs).toEqual([
      'Primer párrafo de la política.',
      'Segundo párrafo con <strong>texto</strong>.',
    ]);
    expect(text(el)).toContain('Primer párrafo de la política.');
    expect(el.querySelector('article strong')).toBeNull();
  });

  it('CP-RF16-03: explains when the clinic has not published a policy', async () => {
    configure('');

    const el = await open();

    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Política de privacidad');
    expect(text(el)).toContain(EMPTY_MESSAGE);
    expect(el.querySelectorAll('article p')).toHaveLength(1);
  });
});
