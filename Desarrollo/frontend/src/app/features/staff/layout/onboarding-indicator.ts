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

const STEP_ITEM =
  'flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm font-medium text-foreground outline-none transition-colors select-none hover:bg-secondary focus-visible:bg-secondary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

const STEP_ROW = 'flex min-h-11 items-center gap-3 px-3 text-sm text-muted-foreground';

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
            class="absolute right-0 top-full z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-4"
          >
            <div class="flex items-baseline justify-between gap-3">
              <p class="text-sm font-semibold">Primeros pasos</p>
              <span class="text-xs font-medium text-muted-foreground tabular-nums"
                >{{ done() }} de {{ total() }}</span
              >
            </div>

            <div
              role="progressbar"
              aria-label="Progreso de configuración"
              aria-valuemin="0"
              [attr.aria-valuemax]="total()"
              [attr.aria-valuenow]="done()"
              class="mt-3 h-1.5 overflow-hidden rounded-full bg-mist"
            >
              <div
                class="h-full rounded-full bg-brand transition-[width] motion-reduce:transition-none"
                [style.width.%]="progress()"
              ></div>
            </div>

            <ul class="mt-3 flex flex-col">
              @for (item of items(); track item.key) {
                <li [attr.data-step]="item.key">
                  @if (item.done) {
                    <span [class]="stepRow">
                      <span
                        class="flex size-5 shrink-0 items-center justify-center rounded-full bg-open/15 text-open"
                      >
                        <app-icon name="check" class="size-3.5" />
                      </span>
                      <span class="flex-1">{{ item.label }}</span>
                    </span>
                  } @else {
                    <a
                      role="menuitem"
                      [attr.href]="item.route"
                      (click)="goToStep($event, item.route)"
                      [class]="stepItem"
                    >
                      <span class="flex size-5 shrink-0 items-center justify-center" aria-hidden="true">
                        <svg
                          viewBox="0 0 20 20"
                          class="size-5 text-muted-foreground"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.5"
                          stroke-dasharray="2.5 2.5"
                        >
                          <circle cx="10" cy="10" r="8" />
                        </svg>
                      </span>
                      <span class="flex-1">{{ item.label }}</span>
                      <app-icon name="chevron-right" class="size-4 text-muted-foreground" />
                    </a>
                  }
                </li>
              }
            </ul>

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
  protected readonly items = this.checklist.items;
  protected readonly open = signal(false);
  protected readonly label = computed(() => `Primeros pasos: ${this.pending()} pendientes`);
  protected readonly total = computed(() => this.items().length);
  protected readonly done = computed(() => this.total() - this.pending());
  protected readonly progress = computed(() => {
    const total = this.total();
    return total === 0 ? 0 : Math.round((this.done() / total) * 100);
  });
  protected readonly settingsHref = '/panel/configuracion#primeros-pasos';
  protected readonly menuItem = MENU_ITEM;
  protected readonly stepItem = STEP_ITEM;
  protected readonly stepRow = STEP_ROW;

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

  protected goToStep(event: Event, route: string): void {
    event.preventDefault();
    this.close();
    void this.router.navigateByUrl(route).catch(() => undefined);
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
    const items = this.menuItems();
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

  private menuItems(): HTMLElement[] {
    return Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
  }

  private focusFirst(): void {
    setTimeout(() => this.menuItems()[0]?.focus(), 0);
  }

  private focusTrigger(): void {
    this.host.nativeElement
      .querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')
      ?.focus();
  }
}
