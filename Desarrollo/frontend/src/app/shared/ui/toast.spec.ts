import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastHost, ToastService } from './toast';

describe('ToastHost', () => {
  it('announces the latest message for its full duration', () => {
    vi.useFakeTimers();
    try {
      const fixture = TestBed.createComponent(ToastHost);
      fixture.detectChanges();
      const region = fixture.nativeElement.querySelector('[role="status"][aria-live="polite"]');
      const toast = TestBed.inject(ToastService);
      toast.show('Guardado');
      vi.advanceTimersByTime(1000);
      toast.show('Actualizado');
      vi.advanceTimersByTime(1600);
      fixture.detectChanges();
      expect(region.textContent.trim()).toBe('Actualizado');
      vi.advanceTimersByTime(1000);
      fixture.detectChanges();
      expect(region.textContent.trim()).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });
});
