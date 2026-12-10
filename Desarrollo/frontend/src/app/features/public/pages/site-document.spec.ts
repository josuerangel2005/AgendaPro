import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ClinicConfig } from '../../../core/clinic/clinic-config.service';
import { DEFAULT_SITE, SiteContent } from '../../../core/clinic/site-content';
import { createFakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { settle, text } from '../../../shared/testing/dom';
import { provideFakeClinicConfig, VILLADENT } from '../../../shared/testing/clinic-config.fixture';
import { LandingPage } from './landing-page';

const NOW = new Date(2026, 9, 14, 9, 10);

/** The default document with one block replaced, as the editor would save it. */
function siteWith(edit: (site: SiteContent) => void): SiteContent {
  const site = structuredClone(DEFAULT_SITE);
  edit(site);
  return site;
}

describe('LandingPage site document', () => {
  let fixture: ComponentFixture<LandingPage>;
  let el: HTMLElement;

  async function render(clinic: ClinicConfig | null): Promise<void> {
    const store = createFakeStore({ now: NOW, session: null });
    store.availability.mockResolvedValue(['09:00', '10:00', '11:00']);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideFakeStore(store), provideFakeClinicConfig(clinic)],
    });
    fixture = TestBed.createComponent(LandingPage);
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();
  }

  it('CP-RF20-01: renders the blocks of the saved document, skipping the hidden ones', async () => {
    const site = siteWith((content) => {
      const hero = content.blocks.find((block) => block.type === 'hero');
      if (hero && hero.type === 'hero') hero.data.title = 'Bienvenido a {clinica} hoy';
      const services = content.blocks.find((block) => block.type === 'services');
      if (services) services.hidden = true;
    });
    await render({ ...VILLADENT, site });

    expect(text(el.querySelector('#inicio') as HTMLElement)).toContain(
      'Bienvenido a Villadent hoy',
    );
    expect(el.querySelector('#servicios')).toBeNull();
    expect(el.querySelector('#agendar')).not.toBeNull();
  });

  it('CP-RF20-01: reproduces the default document when the clinic sends no site', async () => {
    await render({ ...VILLADENT, site: undefined });

    const ids = Array.from(el.querySelectorAll<HTMLElement>('main section[id]')).map(
      (section) => section.id,
    );
    expect(ids).toEqual([
      'inicio',
      'informacion',
      'agendar',
      'servicios',
      'equipo',
      'horarios',
      'contacto',
    ]);
    expect(text(el.querySelector('#inicio') as HTMLElement)).toContain('Tu cita en Villadent');
    expect(text(el.querySelector('#contacto') as HTMLElement)).toContain(
      '¿Tienes una pregunta antes de agendar?',
    );
  });

  it('CP-RF20-10: prints markup as literal text and splits the body into paragraphs', async () => {
    const site = siteWith((content) => {
      const hero = content.blocks.find((block) => block.type === 'hero');
      if (hero && hero.type === 'hero') {
        hero.data.title = '<script>alert(1)</script>';
      }
      content.blocks.push({
        id: 'b-text',
        type: 'text',
        hidden: false,
        anchor: 'aviso',
        data: { title: 'Aviso', body: 'Línea uno\nLínea dos' },
      });
    });
    await render({ ...VILLADENT, site });

    expect(el.querySelector('main script')).toBeNull();
    expect(text(el.querySelector('#inicio') as HTMLElement)).toContain(
      '<script>alert(1)</script>',
    );
    const notice = el.querySelector('#aviso') as HTMLElement;
    expect(notice).not.toBeNull();
    expect(notice.querySelectorAll('p').length).toBeGreaterThanOrEqual(2);
    expect(text(notice)).toContain('Línea uno');
    expect(text(notice)).toContain('Línea dos');
  });

  it('CP-RF20-10: never renders site text through innerHTML', () => {
    const directory = resolve(process.cwd(), 'src/app/features/public');
    const sources: string[] = [];
    const walk = (path: string): void => {
      for (const name of readdirSync(path)) {
        const full = join(path, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (name.endsWith('.ts') && !name.endsWith('.spec.ts')) {
          sources.push(readFileSync(full, 'utf8'));
        }
      }
    };
    walk(directory);
    expect(sources.length).toBeGreaterThan(0);
    for (const source of sources) expect(source).not.toContain('innerHTML');
  });
});
