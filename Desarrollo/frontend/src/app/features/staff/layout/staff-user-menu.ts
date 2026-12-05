import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  LucideLogOut,
  LucideMoon,
  LucideSettings,
  LucideSun,
  LucideUserRound,
} from '@lucide/angular';
import { AppStore } from '../../../core/services/app-store.service';
import { Theme, currentTheme, toggleTheme } from '../../../shared/browser/theme';
import { sectionsFor } from '../staff-sections';

/**
 * One row of the account menu. A menu row is a quiet fill on the pointer, the panel's
 * own fill on the focus, and a ring drawn inside the row so the floating panel never
 * needs the offset the page controls use.
 */
const MENU_ITEM_BASE =
  'flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm font-medium outline-none transition-colors select-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';
const MENU_ITEM = `${MENU_ITEM_BASE} text-foreground hover:bg-secondary focus-visible:bg-secondary`;
/**
 * Logout is the one account action that ends the session, so it wears the destructive
 * token in its label and its mark (the icon inherits the row colour). Its hover and
 * focus fill is the measured `destructive/10` tint, never a second red.
 */
const MENU_ITEM_DANGER = `${MENU_ITEM_BASE} text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10`;

/**
 * Account menu of the staff header: the avatar opens the actions that belong to the
 * person instead of to a section (profile, clinic settings for the auxiliary, theme and
 * logout). Name and role are announced through the tooltip and reachable on hover, so
 * the header keeps one control where it used to stack four.
 */
@Component({
  selector: 'app-staff-user-menu',
  imports: [RouterLink, LucideLogOut, LucideMoon, LucideSettings, LucideSun, LucideUserRound],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'group relative flex items-center',
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (session(); as user) {
      <button
        type="button"
        aria-haspopup="menu"
        [attr.aria-expanded]="open()"
        [attr.aria-label]="triggerLabel()"
        (click)="toggle()"
        (keydown.arrowdown)="openWithFocus($event)"
        class="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-sm font-semibold text-secondary-foreground outline-none transition-colors hover:bg-secondary/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
      >
        @if (photo(); as photoUrl) {
          <img [src]="photoUrl" alt="" class="size-full object-cover" />
        } @else {
          <span aria-hidden="true">{{ initials() }}</span>
        }
      </button>

      <!-- The tooltip repeats what the button already names, so it is a visual hint only. -->
      @if (!open()) {
        <span
          role="tooltip"
          class="pointer-events-none absolute right-0 top-full z-30 hidden w-max max-w-60 flex-col rounded-md border border-border bg-popover px-3 py-2 text-left group-hover:flex group-focus-within:flex"
        >
          <span class="text-sm font-semibold text-foreground">{{ user.name }}</span>
          <span class="mt-0.5 text-xs text-muted-foreground">{{ user.role }}</span>
        </span>
      }

      @if (open()) {
        <div
          role="menu"
          [attr.aria-label]="'Cuenta de ' + user.name"
          (keydown)="onMenuKeydown($event)"
          class="absolute right-0 top-full z-30 mt-2 w-64 rounded-xl border border-border bg-popover p-1"
        >
          <div class="border-b border-border px-3 pb-2 pt-1.5">
            <p class="truncate text-sm font-semibold text-foreground">{{ user.name }}</p>
            <p class="truncate text-xs text-muted-foreground">{{ user.role }}</p>
          </div>
          <div class="pt-1">
            @for (section of menuSections(); track section.id) {
              <a [routerLink]="section.href" role="menuitem" [class]="menuItem" (click)="close()">
                @switch (section.id) {
                  @case ('mi-perfil') {
                    <svg lucideUserRound class="size-4 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('configuracion') {
                    <svg lucideSettings class="size-4 shrink-0" aria-hidden="true"></svg>
                  }
                }
                {{ section.label }}
              </a>
            }
            <button type="button" role="menuitem" [class]="menuItem" (click)="changeTheme()">
              @if (isDark()) {
                <svg lucideSun class="size-4 shrink-0" aria-hidden="true"></svg>
              } @else {
                <svg lucideMoon class="size-4 shrink-0" aria-hidden="true"></svg>
              }
              {{ themeLabel() }}
            </button>
            <div role="separator" class="my-1 border-t border-border"></div>
            <button type="button" role="menuitem" [class]="dangerItem" (click)="logout()">
              <svg lucideLogOut class="size-4 shrink-0" aria-hidden="true"></svg>
              Cerrar sesión
            </button>
          </div>
        </div>
      }
    }
  `,
})
export class StaffUserMenu {
  private readonly store = inject(AppStore);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly menuItem = MENU_ITEM;
  protected readonly dangerItem = MENU_ITEM_DANGER;
  protected readonly session = this.store.session;
  protected readonly photo = this.store.staffPhoto;
  protected readonly open = signal(false);
  private readonly theme = signal<Theme>(currentTheme());

  protected readonly menuSections = computed(() => sectionsFor(this.session()?.permissions ?? [], 'menu'));
  /**
   * The initials are painted inside the button, so WCAG 2.5.3 wants them inside its
   * accessible name as well (`label-content-name-mismatch`); the role keeps the
   * information the old static block carried.
   */
  protected readonly triggerLabel = computed(() => {
    const session = this.session();
    if (!session) return 'Cuenta';
    const initials = this.initials();
    return `${initials ? `${initials}, ` : ''}cuenta de ${session.name}, ${session.role}`;
  });
  protected readonly isDark = computed(() => this.theme() === 'dark');
  /** The action, not the state: the menu row names what the click does. */
  protected readonly themeLabel = computed(() =>
    this.isDark() ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro',
  );

  /** Initials of the first two names, without the `Dr./Dra.` title, while no photo answers. */
  protected readonly initials = computed(() =>
    (this.session()?.name ?? '')
      .replace(/^Dra?\.\s*/, '')
      .split(' ')
      .slice(0, 2)
      .map((part) => part[0])
      .join(''),
  );

  constructor() {
    // The avatar is chrome: it asks for the photo once and keeps the initials meanwhile.
    void this.store.loadStaffPhoto();
  }

  protected toggle(): void {
    const opening = !this.open();
    this.open.set(opening);
    this.theme.set(currentTheme());
    // The menu button pattern: opening moves the focus into the panel.
    if (opening) this.focusFirst();
  }

  protected openWithFocus(event: Event): void {
    event.preventDefault();
    this.open.set(true);
    this.theme.set(currentTheme());
    this.focusFirst();
  }

  protected close(): void {
    this.open.set(false);
  }

  protected changeTheme(): void {
    this.theme.set(toggleTheme());
    this.open.set(false);
  }

  protected logout(): void {
    this.open.set(false);
    this.store.logout();
    void this.router.navigateByUrl('/ingreso');
  }

  /** Roving focus inside the panel: Down/Up move, Home/End jump to the ends. */
  protected onMenuKeydown(event: KeyboardEvent): void {
    const items = this.items();
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    let next: number;
    switch (event.key) {
      case 'ArrowDown':
        next = current === -1 ? 0 : (current + 1) % items.length;
        break;
      case 'ArrowUp':
        next = current === -1 ? items.length - 1 : (current - 1 + items.length) % items.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = items.length - 1;
        break;
      case 'Tab':
        // Tabbing out of the panel closes it, the way a click outside it does.
        this.open.set(false);
        return;
      default:
        return;
    }
    event.preventDefault();
    items[next].focus();
  }

  protected onDocumentPointerDown(event: Event): void {
    if (!this.open()) return;
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  protected onEscape(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.trigger()?.focus();
  }

  private items(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  }

  /** The panel only exists after the change detection this turn schedules. */
  private focusFirst(): void {
    setTimeout(() => this.items()[0]?.focus());
  }

  private trigger(): HTMLButtonElement | null {
    return this.host.nativeElement.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
  }
}
