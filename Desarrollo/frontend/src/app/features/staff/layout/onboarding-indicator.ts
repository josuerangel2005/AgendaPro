import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { OnboardingChecklistService } from '../../../core/services/onboarding-checklist.service';
import { Icon } from '../../../shared/ui/icon';

const MENU_ITEM =
  'flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-sm font-medium text-foreground outline-none transition-colors select-none hover:bg-secondary focus-visible:bg-secondary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

/**
 * S6 / CP-RF18-05: the «Primeros pasos» notification of the header. It shows, next to
 * the account chip, how many steps are still pending and takes the administrator to the
 * section of the clinic settings where the checklist lives. Only an administrator sees
 * it, and only while at least one step is pending.
 */
@Component({
  selector: 'app-onboarding-indicator',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'contents',
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (visible()) {
      <div class="relative flex items-center">
        <button
          type="button"
          aria-haspopup="menu"
          [attr.aria-expanded]="open()"
          [attr.aria-label]="label()"
          (click)="toggle()"
          (keydown.arrowdown)="openWithFocus($event)"
          class="relative flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground outline-none transition-colors hover:bg-mist focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        >
          <app-icon name="bell" class="size-5" />
          <span
            class="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] leading-5 font-semibold text-primary-foreground tabular-nums"
            aria-hidden="true"
            >{{ pending() }}</span
          >
        </button>

        @if (open()) {
          <div
            role="menu"
            aria-label="Primeros pasos"
            (keydown)="onMenuKeydown($event)"
            class="absolute right-0 top-full z-30 mt-2 w-72 rounded-xl border border-border bg-popover p-4"
          >
            <p class="text-sm font-semibold">Primeros pasos</p>
            <p class="mt-1 text-sm text-muted-foreground text-pretty">
              {{ pending() }} pasos pendientes para terminar de configurar tu clínica
            </p>
            <a
              role="menuitem"
              [attr.href]="settingsHref"
              (click)="goToSettings($event)"
              [class]="menuItem"
              >Ir a la configuración</a
            >
          </div>
        }
      </div>
    }
  `,
})
export class OnboardingIndicator {
  private readonly checklist = inject(OnboardingChecklistService);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly pending = this.checklist.pending;
  protected readonly visible = this.checklist.visible;
  protected readonly open = signal(false);
  protected readonly label = computed(() => `Primeros pasos: ${this.pending()} pendientes`);
  protected readonly settingsHref = '/panel/configuracion#primeros-pasos';
  protected readonly menuItem = MENU_ITEM;

  constructor() {
    effect(() => {
      if (this.checklist.isAdmin()) void this.checklist.ensureLoaded();
    });
  }

  protected toggle(): void {
    if (this.open()) {
      this.close();
      this.focusTrigger();
      return;
    }
    this.open.set(true);
    this.focusFirst();
  }

  protected openWithFocus(event: Event): void {
    event.preventDefault();
    this.open.set(true);
    this.focusFirst();
  }

  protected goToSettings(event: Event): void {
    event.preventDefault();
    this.open.set(false);
    void this.router
      .navigate(['/panel/configuracion'], { fragment: 'primeros-pasos' })
      .then(() => {
        setTimeout(() => this.document.getElementById('primeros-pasos')?.focus(), 0);
      })
      .catch(() => undefined);
  }

  protected onMenuKeydown(event: KeyboardEvent): void {
    if (event.key === 'Tab') {
      this.close();
      return;
    }
    const items = this.items();
    if (items.length === 0) return;
    const current = items.indexOf(this.document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(current + 1 + items.length) % items.length].focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(current - 1 + items.length) % items.length].focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0].focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1].focus();
    }
  }

  protected onDocumentPointerDown(event: Event): void {
    if (!this.open()) return;
    if (this.host.nativeElement.contains(event.target as Node)) return;
    this.close();
  }

  protected onEscape(): void {
    if (!this.open()) return;
    this.close();
    this.focusTrigger();
  }

  private close(): void {
    this.open.set(false);
  }

  private items(): HTMLElement[] {
    return Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
  }

  private focusFirst(): void {
    setTimeout(() => this.items()[0]?.focus(), 0);
  }

  private focusTrigger(): void {
    this.host.nativeElement
      .querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')
      ?.focus();
  }
}
