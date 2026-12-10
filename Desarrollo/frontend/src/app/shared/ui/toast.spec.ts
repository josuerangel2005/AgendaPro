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

  it('CP-RF20-17: offers an undo action that runs its callback and dismisses', () => {
    vi.useFakeTimers();
    try {
      const fixture = TestBed.createComponent(ToastHost);
      fixture.detectChanges();
      const toast = TestBed.inject(ToastService);
      const undoCalls: number[] = [];
      toast.show('Elemento eliminado', { label: 'Deshacer', callback: () => undoCalls.push(1) });
      fixture.detectChanges();
      const button = fixture.nativeElement.querySelector('[role="status"] button') as HTMLButtonElement;
      expect(button.textContent?.trim()).toBe('Deshacer');
      button.click();
      fixture.detectChanges();
      expect(undoCalls).toEqual([1]);
      expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent?.trim()).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('CP-RF20-17: keeps an undo toast visible longer than a plain toast', () => {
    vi.useFakeTimers();
    try {
      TestBed.createComponent(ToastHost).detectChanges();
      const toast = TestBed.inject(ToastService);
      toast.show('Elemento eliminado', { label: 'Deshacer', callback: () => undefined });
      vi.advanceTimersByTime(3200);
      expect(toast.message()).toBe('Elemento eliminado');
      vi.advanceTimersByTime(2800);
      expect(toast.message()).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });
});
