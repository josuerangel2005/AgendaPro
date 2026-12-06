import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DotField } from './dot-field';

/**
 * The dot field is decoration: it must never reach a screen reader, never take a click
 * from the page above it, and never break the page where the browser cannot draw it
 * (jsdom has neither `matchMedia` nor a 2D canvas).
 */
describe('dot field', () => {
  function render(): HTMLElement {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [DotField] });
    const fixture = TestBed.createComponent(DotField);
    fixture.componentRef.setInput('sectionIds', ['inicio', 'que-es']);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('is hidden from assistive technology and lets clicks through', () => {
    const el = render();
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.classList).toContain('pointer-events-none');
    expect(el.querySelector('canvas')).not.toBeNull();
  });

  it('renders without errors where the browser cannot animate it', () => {
    expect(() => render()).not.toThrow();
  });
});
