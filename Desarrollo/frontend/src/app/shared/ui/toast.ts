import { ChangeDetectionStrategy, Component, DestroyRef, Injectable, inject, signal } from '@angular/core';

/** Optional action of a toast, e.g. "Deshacer" (S9). */
export interface ToastAction {
  label: string;
  callback: () => void;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly current = signal('');
  readonly message = this.current.asReadonly();
  private readonly currentAction = signal<ToastAction | null>(null);
  readonly action = this.currentAction.asReadonly();
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  show(message: string, action: ToastAction | null = null): void {
    clearTimeout(this.timer);
    this.current.set(message);
    this.currentAction.set(action);
    const duration = action ? 6000 : 2600;
    this.timer = setTimeout(() => this.clear(), duration);
  }

  /** Runs the pending action (if any) and dismisses the toast. */
  runAction(): void {
    const action = this.currentAction();
    this.clear();
    action?.callback();
  }

  clear(): void {
    clearTimeout(this.timer);
    this.current.set('');
    this.currentAction.set(null);
  }
}

@Component({
  selector: 'app-toast-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="status" aria-live="polite" aria-atomic="true"
      class="no-print pointer-events-none fixed bottom-6 left-1/2 z-50 flex max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-full bg-deep px-4 py-2.5 text-sm text-white motion-safe:transition-opacity"
      [class.opacity-0]="!toast.message()">
      <span>{{ toast.message() }}</span>
      @if (toast.action(); as undo) {
        <button type="button" class="pointer-events-auto rounded-full px-2 py-0.5 font-semibold underline underline-offset-2"
          (click)="toast.runAction()">{{ undo.label }}</button>
      }
    </div>
  `,
})
export class ToastHost {
  protected readonly toast = inject(ToastService);
}
