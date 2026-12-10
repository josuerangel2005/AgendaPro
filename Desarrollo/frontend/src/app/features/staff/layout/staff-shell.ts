import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideChartColumn, LucideCalendarDays, LucideClipboardList, LucideHistory, LucideStethoscope, LucideUsers } from '@lucide/angular';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { shiftsForDate } from '../../../core/config/clinic';
import { formatTimeFromMinutes, toDateKey } from '../../../core/domain';
import { AppStore } from '../../../core/services/app-store.service';
import { OnboardingChecklistService } from '../../../core/services/onboarding-checklist.service';
import { cn } from '../../../shared/ui/class-names';
import { Logo } from '../../../shared/ui/logo';
import { ToastHost } from '../../../shared/ui/toast';
import { barSectionsFor } from '../staff-sections';
import { StaffUserMenu } from './staff-user-menu';
import { OnboardingIndicator } from './onboarding-indicator';
import { isPhoneViewport } from './phone-breakpoint';
import { ClinicPlanNotice } from '../components/clinic-plan-notice';

const DESKTOP_LINK =
  'flex h-full min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium outline-none transition-colors select-none active:translate-y-px focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card';
const DESKTOP_ACTIVE = 'border-primary text-primary';
const DESKTOP_INACTIVE = 'border-b-transparent text-ink/70 hover:text-ink';
const MOBILE_LINK =
  'relative flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1.5 px-0.5 pt-3 pb-3.5 leading-tight outline-none transition-colors select-none active:translate-y-px focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';
const MOBILE_ACTIVE = 'text-primary';
const MOBILE_INACTIVE = 'text-foreground hover:bg-secondary';
/**
 * Tab-bar label: the one place the 13px floor gives way, like any phone tab bar. Four
 * equal cells of a 360px screen leave 82px each, and «Procedimientos» needs 98px at
 * 13px: at 11px with the display tracking it fits without truncating.
 */
const MOBILE_LABEL = 'w-full min-w-0 truncate text-center text-[0.6875rem] font-medium tracking-tight';

/** Pixels of travel before a scroll counts as a direction, so a shaky finger is ignored. */
const SCROLL_STEP = 8;
/** Near the top the bar is always shown: there is nothing to gain by hiding it. */
const TOP_OFFSET = 16;

/**
 * Staff panel layout (container): header with the role-based working sections and the
 * account menu (profile, clinic settings, theme, logout) on the right.
 */
@Component({
  selector: 'app-staff-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    Logo,
    ToastHost,
    StaffUserMenu,
    OnboardingIndicator,
    ClinicPlanNotice,
    LucideCalendarDays,
    LucideClipboardList,
    LucideChartColumn,
    LucideHistory,
    LucideStethoscope,
    LucideUsers,
  ],
  // One checklist per signed-in session: leaving the panel drops the rows of the
  // previous clinic instead of showing them to the next account.
  providers: [OnboardingChecklistService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-dvh flex-col bg-mist text-ink font-sans' },
  template: `
    @if (session(); as user) {
      <a
        href="#contenido"
        class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-30 focus:rounded-md focus:border focus:border-border focus:bg-card focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        >Saltar al contenido</a
      >
      <!-- S3: the current header stays; it adopts the card band so the panel chrome
           sits on the canvas like the reference's top chrome. -->
      <header class="sticky top-0 z-20 border-b border-border bg-card">
        <div class="mx-auto grid h-16 max-w-7xl grid-cols-[auto_1fr_auto] items-center gap-2 px-3 sm:gap-4 sm:px-6">
          <div class="flex min-w-0 items-center gap-2">
            <app-logo [href]="sections()[0]?.href ?? '/'" />
            <small class="hidden truncate text-xs text-ink/70 2xl:block">Panel del personal</small>
          </div>
          <nav aria-label="Secciones del panel" class="hidden h-full items-stretch gap-1 lg:flex">
            @for (s of sections(); track s.href) {
              <a
                [routerLink]="s.href"
                routerLinkActive=""
                ariaCurrentWhenActive="page"
                #desktop="routerLinkActive"
                [class]="cn(desktopLink, desktop.isActive ? desktopActive : desktopInactive)"
              >
                @switch (s.id) {
                  @case ('agenda') {
                    <svg lucideCalendarDays class="size-5" aria-hidden="true"></svg>
                  }
                  @case ('mi-agenda') {
                    <svg lucideClipboardList class="size-5" aria-hidden="true"></svg>
                  }
                  @case ('reportes') {
                    <svg lucideChartColumn class="size-5" aria-hidden="true"></svg>
                  }
                  @case ('auditoria') {
                    <svg lucideHistory class="size-5" aria-hidden="true"></svg>
                  }
                  @case ('procedimientos') {
                    <svg lucideStethoscope class="size-5" aria-hidden="true"></svg>
                  }
                  @case ('personal') {
                    <svg lucideUsers class="size-5" aria-hidden="true"></svg>
                  }
                }
                {{ s.label }}
              </a>
            }
          </nav>
          <div class="flex shrink-0 items-center justify-end gap-2 sm:gap-3">
            @if (clinicStatus(); as status) {
              <span
                class="hidden items-center gap-2 rounded-full bg-mist px-3 py-1.5 text-xs font-medium xl:inline-flex"
                [class.text-success]="status.open"
                [class.text-muted-foreground]="!status.open"
                data-testid="clinic-status"
              >
                <span
                  class="size-2 rounded-full"
                  [class.bg-open]="status.open"
                  [class.motion-safe:animate-pulse]="status.open"
                  [class.bg-muted-foreground]="!status.open"
                  aria-hidden="true"
                ></span>
                {{ status.label }}
              </span>
            }
            <app-onboarding-indicator />
            <app-staff-user-menu />
          </div>
        </div>
        <!-- Phone: one equal item per section, the icon over its label and the current
             section in the brand ink over an underline. Five sections no longer fit a 360px row,
             so from five up the bar wraps in pairs instead of cutting a label. Each
             class is bound on its own: a whole-string binding rewrites the class list
             on every change detection and restarts the collapse mid-flight. -->
        <nav
          #mobileNav
          aria-label="Secciones del panel (móvil)"
          [attr.inert]="navHidden() ? '' : null"
          class="max-md:[&>a:last-child:nth-child(odd)]:col-span-2 overflow-hidden transition-[max-height] duration-300 ease-out lg:hidden motion-reduce:transition-none"
          [class.grid]="twoRows()"
          [class.grid-cols-2]="twoRows()"
          [class.gap-1]="twoRows()"
          [class.p-1]="twoRows() && !navHidden()"
          [class.flex]="!twoRows()"
          [class.items-stretch]="!twoRows()"
          [class.border-t]="!navHidden()"
          [class.border-border]="!navHidden()"
          [class.max-h-0]="navHidden()"
          [class.max-h-20]="!navHidden() && !twoRows()"
          [class.max-h-60]="!navHidden() && twoRows()"
        >
          @for (s of sections(); track s.href) {
            <a
              [routerLink]="s.href"
              routerLinkActive=""
              ariaCurrentWhenActive="page"
              #mobile="routerLinkActive"
              [class]="cn(mobileLink, mobile.isActive ? mobileActive : mobileInactive)"
            >
              @switch (s.id) {
                @case ('agenda') {
                  <svg lucideCalendarDays class="size-6" aria-hidden="true"></svg>
                }
                @case ('mi-agenda') {
                  <svg lucideClipboardList class="size-6" aria-hidden="true"></svg>
                }
                @case ('reportes') {
                  <svg lucideChartColumn class="size-6" aria-hidden="true"></svg>
                }
                @case ('auditoria') {
                  <svg lucideHistory class="size-6" aria-hidden="true"></svg>
                }
                @case ('procedimientos') {
                  <svg lucideStethoscope class="size-6" aria-hidden="true"></svg>
                }
                @case ('personal') {
                  <svg lucideUsers class="size-6" aria-hidden="true"></svg>
                }
              }
              <span [class]="mobileLabel">{{ s.label }}</span>
              @if (mobile.isActive) {
                <span
                  class="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-primary"
                  aria-hidden="true"
                ></span>
              }
            </a>
          }
        </nav>
      </header>
      <main
        id="contenido"
        class="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 [overflow-anchor:none] sm:px-6"
      >
        <app-clinic-plan-notice />
        <router-outlet />
      </main>
      <footer class="border-t border-border bg-card">
        <div
          class="mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6"
        >
          <span class="min-w-0 break-words"
            >{{ clinic()?.name || clinicName() }}@if (clinic()?.address; as address) { · {{ address }} }</span
          >
        </div>
      </footer>
      <app-toast-host />
    }
  `,
})
export class StaffShell {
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
  protected readonly clinicName = computed(() => this.clinic()?.shortName || this.clinic()?.name || 'AgendaPro');

  protected readonly clinicStatus = computed(() => {
    const clinic = this.clinicConfig?.clinic() ?? null;
    if (!clinic) return null;
    const now = this.store.now();
    const minutes = now.getHours() * 60 + now.getMinutes();
    const shifts = shiftsForDate(clinic, toDateKey(now));
    const openShift = shifts.find((shift) => minutes >= shift.start && minutes < shift.end);
    if (!openShift) return { open: false, label: 'Clínica cerrada' };
    return { open: true, label: `Clínica abierta · cierra ${formatTimeFromMinutes(openShift.end)}` };
  });

  protected readonly cn = cn;
  protected readonly desktopLink = DESKTOP_LINK;
  protected readonly desktopActive = DESKTOP_ACTIVE;
  protected readonly desktopInactive = DESKTOP_INACTIVE;
  protected readonly mobileLink = MOBILE_LINK;
  protected readonly mobileLabel = MOBILE_LABEL;
  /**
   * Phone only: the bar tucks under the header while the page scrolls down and comes
   * back as soon as the finger pulls up, so the list gets the height back without
   * taking the section switcher away for good.
   */
  protected readonly navHidden = signal(false);
  /** From five sections the bar needs two paired rows; four keep a single row. */
  protected readonly twoRows = computed(() => this.sections().length > 4);
  protected readonly mobileActive = MOBILE_ACTIVE;
  protected readonly mobileInactive = MOBILE_INACTIVE;
  protected readonly session = this.store.session;

  /** Working sections the current role may open; account actions live in the avatar menu. */
  protected readonly sections = computed(() =>
    barSectionsFor(this.session()?.permissions ?? [], this.phone()),
  );

  /**
   * Below `lg` the bar is the phone's, and it drops the sections whose home is the account
   * menu there; from `lg` up every working section is painted in the header.
   */
  private readonly phone = signal(this.isPhoneNow());

  private readonly mobileNav = viewChild<ElementRef<HTMLElement>>('mobileNav');
  private lastScrollY = 0;
  /**
   * True while the bar is changing its own height. Collapsing it shortens the document,
   * and a browser sitting near the bottom then pulls `scrollY` back: read as a scroll,
   * that delta would reopen the bar and fold it again forever. The observer settles the
   * flag right after the last size change, so the next real scroll is handled again.
   */
  private resizing = false;

  constructor() {
    effect((onCleanup) => {
      const element = this.mobileNav()?.nativeElement;
      const win = this.doc.defaultView;
      // jsdom (the specs) has no ResizeObserver: there is no layout to resize either.
      if (!element || !win || typeof win.ResizeObserver !== 'function') return;
      let timer: number | undefined;
      const observer = new win.ResizeObserver(() => {
        this.resizing = true;
        win.clearTimeout(timer);
        timer = win.setTimeout(() => {
          this.resizing = false;
          this.lastScrollY = win.scrollY;
        }, 140);
      });
      observer.observe(element);
      onCleanup(() => {
        observer.disconnect();
        win.clearTimeout(timer);
      });
    });
  }

  /**
   * Collapsing the bar is a phone gesture: the header bar of a desktop never moves, and
   * a wide window resets the state so coming back to a phone starts with the bar shown.
   */
  @HostListener('window:scroll')
  protected onWindowScroll(): void {
    const win = this.doc.defaultView;
    if (!win) return;
    const y = win.scrollY;
    if (this.resizing) {
      this.lastScrollY = y;
      return;
    }
    if (!isPhoneViewport(win)) {
      this.navHidden.set(false);
      this.lastScrollY = y;
      return;
    }
    if (y <= TOP_OFFSET) {
      this.navHidden.set(false);
    } else if (y > this.lastScrollY + SCROLL_STEP) {
      this.navHidden.set(true);
    } else if (y < this.lastScrollY - SCROLL_STEP) {
      this.navHidden.set(false);
    }
    this.lastScrollY = y;
  }

  @HostListener('window:resize')
  protected onWindowResize(): void {
    const win = this.doc.defaultView;
    if (!win) return;
    // Crossing the breakpoint changes which sections the bar paints.
    this.phone.set(isPhoneViewport(win));
    if (!isPhoneViewport(win)) this.navHidden.set(false);
  }

  private isPhoneNow(): boolean {
    const win = this.doc.defaultView;
    return win ? isPhoneViewport(win) : false;
  }
}
