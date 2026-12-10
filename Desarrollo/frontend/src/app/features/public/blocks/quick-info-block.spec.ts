import { TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import { DEFAULT_SITE, SiteContent } from '../../../core/clinic/site-content';
import { QuickInfoBlock } from './quick-info-block';

function siteWith(mutate: (site: SiteContent) => void): SiteContent {
  const site = structuredClone(DEFAULT_SITE);
  mutate(site);
  return site;
}

function render(site: SiteContent): HTMLElement {
  const block = site.blocks.find((candidate) => candidate.type === 'quickInfo');
  if (!block) {
    throw new Error('The site must have a quickInfo block');
  }
  const fixture = TestBed.createComponent(QuickInfoBlock);
  fixture.componentRef.setInput('block', block);
  fixture.componentRef.setInput('site', site);
  fixture.componentRef.setInput('todayHours', '8:00 a. m. - 6:00 p. m.');
  fixture.componentRef.setInput('address', 'Cra. 10 #21-14');
  fixture.componentRef.setInput('whatsappNumber', '+57 314 4223133');
  fixture.componentRef.setInput('whatsappUrl', 'https://wa.me/573144223133');
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('QuickInfoBlock', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('CP-RF20-01: links the hours and the address to the hours-location anchor', () => {
    const root = render(DEFAULT_SITE);

    expect(root.querySelectorAll('a[href="#horarios"]')).toHaveLength(2);
    expect(root.querySelector('a[href="#ubicacion"]')).toBeNull();
    expect(root.textContent).toContain('Horario de hoy');
    expect(root.textContent).toContain('Dirección');
  });

  it('CP-RF20-05: hides the hours and address links when the hours-location block is hidden', () => {
    const site = siteWith((draft) => {
      const hours = draft.blocks.find((candidate) => candidate.type === 'hoursLocation');
      if (hours) {
        hours.hidden = true;
      }
    });

    const root = render(site);

    expect(root.querySelectorAll('a[href^="#"]')).toHaveLength(0);
    expect(root.querySelector('a[href="https://wa.me/573144223133"]')).not.toBeNull();
  });

  it('CP-RF20-05: hides the hours and address links when the hours-location block is absent', () => {
    const site = siteWith((draft) => {
      draft.blocks = draft.blocks.filter((candidate) => candidate.type !== 'hoursLocation');
    });

    const root = render(site);

    expect(root.querySelectorAll('a[href^="#"]')).toHaveLength(0);
  });
});
