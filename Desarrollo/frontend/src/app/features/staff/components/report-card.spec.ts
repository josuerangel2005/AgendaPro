import { TestBed } from '@angular/core/testing';
import { ReportCard } from './report-card';

describe('ReportCard variation', () => {
  it('shows a downward improvement in points for the no-show rate', () => {
    const fixture = TestBed.createComponent(ReportCard);
    for (const [key, value] of Object.entries({
      heading: 'Índice de inasistencia', value: '10%', tone: 'text-ink',
      delta: -5, deltaPositiveIsGood: false, deltaUnit: 'pts', sparkline: [15, 10],
    })) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    const chip = fixture.nativeElement.querySelector('[data-testid="report-delta"]');
    expect(chip.textContent.trim()).toBe('5 pts');
    expect(chip.classList).toContain('text-success');
    expect(chip.querySelector('app-icon[name="arrow-down-right"], app-icon svg')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('polyline')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="report-value"]').classList).toContain('text-4xl');
  });
});
