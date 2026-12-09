import { ChangeDetectionStrategy, Component, DestroyRef, Injectable, inject, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly current = signal('');
  readonly message = this.current.asReadonly();
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  show(message: string): void {
    clearTimeout(this.timer);
    this.current.set(message);
    this.timer = setTimeout(() => this.current.set(''), 2600);
  }
}

@Component({
  selector: 'app-toast-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="status" aria-live="polite" aria-atomic="true"
      class="no-print pointer-events-none fixed bottom-6 left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-full bg-deep px-4 py-2.5 text-sm text-white motion-safe:transition-opacity"
      [class.opacity-0]="!toast.message()">{{ toast.message() }}</div>
  `,
})
export class ToastHost {
  protected readonly toast = inject(ToastService);
}
