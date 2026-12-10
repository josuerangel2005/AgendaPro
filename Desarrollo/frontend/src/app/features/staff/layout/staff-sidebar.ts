import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import {
  LucideCalendarDays,
  LucideChartColumn,
  LucideClipboardList,
  LucideGlobe,
  LucideHistory,
  LucideSettings,
  LucideStethoscope,
  LucideUsers,
} from '@lucide/angular';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { AppStore } from '../../../core/services/app-store.service';
import { cn } from '../../../shared/ui/class-names';
import { sidebarGroupsFor } from '../staff-sections';
import { StaffUserMenu } from './staff-user-menu';

const STORAGE_KEY = 'staff.sidebar.collapsed';

const LINK =
  'flex min-h-10 min-w-0 items-center gap-3 rounded-md px-3 text-sm font-medium outline-none transition-colors select-none active:translate-y-px focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card';
const ACTIVE = 'bg-secondary text-primary';
const INACTIVE = 'text-ink/70 hover:bg-secondary hover:text-ink';
const ICON_LINK = 'justify-center px-0';

/**
 * Desktop navigation rail (S3): the clinic brand at the top, the permitted sections
 * grouped and, at the bottom, the switch that folds the rail into icons. `lg` and up
 * only; the phone keeps its bottom bar in `StaffShell`.
 */
@Component({
  selector: 'app-staff-sidebar',
  imports: [
    RouterLink,
    RouterLinkActive,
    StaffUserMenu,
    LucideCalendarDays,
    LucideClipboardList,
    LucideChartColumn,
    LucideHistory,
    LucideStethoscope,
    LucideUsers,
    LucideSettings,
    LucideGlobe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex shrink-0' },
  template: `
    <aside
      class="sticky top-0 flex h-dvh flex-col gap-4 border-r border-border bg-card px-3 py-4 transition-[width] duration-200 ease-out motion-reduce:transition-none"
      [class.w-64]="!collapsed()"
      [class.w-20]="collapsed()"
    >
      <div class="flex min-w-0 items-center gap-2 px-2">
        @if (collapsed()) {
          <a
            data-testid="sidebar-brand-link"
            [routerLink]="home()"
            class="flex min-w-0 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            [attr.aria-label]="collapsedBrandLabel()"
          >
            <span
              data-testid="sidebar-clinic-mark"
              class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-sm font-semibold text-primary-foreground"
            >
              @if (clinicLogo(); as logoUrl) {
                <img [src]="logoUrl" alt="" class="size-full object-contain" />
              } @else {
                <span aria-hidden="true">{{ clinicInitials() }}</span>
              }
            </span>
          </a>
        } @else {
          <a
            data-testid="sidebar-brand-link"
            [routerLink]="home()"
            class="flex min-w-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            <span
              data-testid="sidebar-clinic-mark"
              class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-sm font-semibold text-primary-foreground"
            >
              @if (clinicLogo(); as logoUrl) {
                <img [src]="logoUrl" alt="" class="size-full object-contain" />
              } @else {
                <span aria-hidden="true">{{ clinicInitials() }}</span>
              }
            </span>
            <span class="flex min-w-0 flex-col">
              @if (clinicName(); as name) {
                <span class="min-w-0 truncate text-sm font-semibold text-foreground">{{ name }}</span>
              }
              <span class="text-xs text-muted-foreground">Panel del personal</span>
            </span>
            <span class="sr-only">Ir al inicio</span>
          </a>
        }
      </div>

      <nav aria-label="Panel" class="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto">
        @for (group of groups(); track group.id) {
          <div class="flex flex-col gap-1">
            @if (!collapsed()) {
              <h2 class="whitespace-nowrap px-3 text-[0.6875rem] font-semibold tracking-wide text-muted-foreground">
                {{ group.label }}
              </h2>
            }
            @for (s of group.sections; track s.href) {
              <a
                [routerLink]="s.href"
                routerLinkActive=""
                ariaCurrentWhenActive="page"
                #link="routerLinkActive"
                [class]="
                  cn(linkClass, link.isActive ? activeClass : inactiveClass, collapsed() ? iconLinkClass : '')
                "
                [attr.title]="collapsed() ? s.label : null"
              >
                @switch (s.id) {
                  @case ('agenda') {
                    <svg lucideCalendarDays class="size-5 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('mi-agenda') {
                    <svg lucideClipboardList class="size-5 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('reportes') {
                    <svg lucideChartColumn class="size-5 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('auditoria') {
                    <svg lucideHistory class="size-5 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('procedimientos') {
                    <svg lucideStethoscope class="size-5 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('personal') {
                    <svg lucideUsers class="size-5 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('configuracion') {
                    <svg lucideSettings class="size-5 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('sitio') {
                    <svg lucideGlobe class="size-5 shrink-0" aria-hidden="true"></svg>
                  }
                }
                <span class="min-w-0 truncate" [class.sr-only]="collapsed()">{{ s.label }}</span>
              </a>
            }
          </div>
        }

        <button
          type="button"
          class="mt-auto flex size-8 shrink-0 items-center justify-center self-center rounded-md text-ink/60 outline-none transition-colors select-none hover:bg-secondary hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          [attr.aria-expanded]="!collapsed()"
          [attr.aria-label]="collapsed() ? 'Expandir menú' : 'Contraer menú'"
          (click)="toggle()"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="size-4"
            aria-hidden="true"
          >
            <path [attr.d]="collapsed() ? 'm9 18 6-6-6-6' : 'm15 18-6-6 6-6'" />
          </svg>
        </button>
      </nav>

      <div class="border-t border-border pt-3">
        <app-staff-user-menu placement="sidebar" [compact]="collapsed()" />
      </div>
    </aside>
  `,
})
export class StaffSidebar {
  private readonly store = inject(AppStore);
  private readonly doc = inject(DOCUMENT);

  private readonly clinicConfig = (() => {
    try {
      return inject(ClinicConfigService);
    } catch {
      return null;
    }
  })();

  protected readonly clinic = computed(() => this.clinicConfig?.clinic() ?? null);
  protected readonly clinicName = computed(
    () => this.clinic()?.shortName || this.clinic()?.name || '',
  );
  /** The clinic logo, when the branding ships one; the rail falls back to the initials. */
  protected readonly clinicLogo = computed(() => this.clinic()?.branding.logoUrl ?? null);
  /** Two initials of the clinic (or of the product with no clinic), inside the mark's circle. */
  protected readonly clinicInitials = computed(() => {
    const name = this.clinicName();
    if (!name) return 'A';
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toUpperCase();
  });
  protected readonly clinicBrandLabel = computed(
    () => `${this.clinicName() || 'AgendaPro'}, ir al inicio`,
  );
  /**
   * Name of the collapsed brand link. The initials inside the mark are painted as text, so
   * the accessible name repeats them first: axe `label-content-name-mismatch` compares the
   * visible text against the name. With a logo the mark shows no text and the name stays.
   */
  protected readonly collapsedBrandLabel = computed(() =>
    this.clinicLogo()
      ? this.clinicBrandLabel()
      : `${this.clinicInitials()}, ${this.clinicBrandLabel()}`,
  );
  protected readonly permissions = computed(() => this.store.session()?.permissions ?? []);
  protected readonly groups = computed(() => sidebarGroupsFor(this.permissions()));
  /** The first permitted section is the brand's way home. */
  protected readonly home = computed(() => this.groups()[0]?.sections[0]?.href ?? '/');
  protected readonly collapsed = signal(this.readCollapsed());

  protected readonly cn = cn;
  protected readonly linkClass = LINK;
  protected readonly activeClass = ACTIVE;
  protected readonly inactiveClass = INACTIVE;
  protected readonly iconLinkClass = ICON_LINK;

  protected toggle(): void {
    const next = !this.collapsed();
    this.collapsed.set(next);
    try {
      this.doc.defaultView?.localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // A private-mode browser may refuse storage: the rail still folds for this visit.
    }
  }

  private readCollapsed(): boolean {
    try {
      return this.doc.defaultView?.localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }
}
