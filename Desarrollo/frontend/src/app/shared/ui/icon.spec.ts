import { TestBed } from '@angular/core/testing';
import { Icon } from './icon';

describe('Icon', () => {
  it('renders a decorative inline Lucide icon', () => {
    const fixture = TestBed.createComponent(Icon);
    fixture.componentRef.setInput('name', 'calendar-days');
    fixture.detectChanges();
    const svg = fixture.nativeElement.querySelector('svg');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelector('path')).not.toBeNull();
  });

  it('renders nothing for unknown names', () => {
    const fixture = TestBed.createComponent(Icon);
    fixture.componentRef.setInput('name', 'constructor');
    fixture.detectChanges();
    expect(fixture.nativeElement.children).toHaveLength(0);
  });
});
