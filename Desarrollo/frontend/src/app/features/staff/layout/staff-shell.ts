import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideChartColumn, LucideCalendarDays, LucideClipboardList, LucideStethoscope, LucideUsers } from '@lucide/angular';
import { AppStore } from '../../../core/services/app-store.service';
import { cn } from '../../../shared/ui/class-names';
import { Logo } from '../../../shared/ui/logo';
import { sectionsFor } from '../staff-sections';
import { StaffUserMenu } from './staff-user-menu';

/**
 * The section switcher is taste's software tab: the current section is the ink pill
 * with the ground as its label (the accent is the ink), and a quiet item answers the
 * pointer with a fill step and the press with taste's 1px step down.
 */
const DESKTOP_LINK =
  'flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium outline-none transition-colors select-none active:translate-y-px focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card';
const DESKTOP_ACTIVE = 'bg-primary text-primary-foreground';
const DESKTOP_INACTIVE = 'text-muted-foreground hover:bg-secondary hover:text-foreground';
const MOBILE_ACTIVE = 'bg-primary text-primary-foreground';
/**
 * A mobile item fills its grid cell: two equal columns below `md` (a lone odd item
 * spans both), and one equal-width row from `md` up to the desktop bar.
 */
const MOBILE_LINK =
  'flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-md px-2 text-center text-sm font-medium leading-tight outline-none transition-colors select-none active:translate-y-px focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card';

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
    StaffUserMenu,
    LucideCalendarDays,
    LucideClipboardList,
    LucideChartColumn,
    LucideStethoscope,
    LucideUsers,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-dvh flex-col' },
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
        <div class="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-3 py-2 sm:gap-4 sm:px-6">
          <div class="flex min-w-0 items-center gap-6">
            <app-logo [href]="sections()[0]?.href ?? '/'" />
            <nav aria-label="Secciones del panel" class="hidden items-center gap-1 lg:flex">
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
          </div>
          <div class="flex shrink-0 items-center gap-2 sm:gap-3">
            <app-staff-user-menu />
          </div>
        </div>
        <nav
          aria-label="Secciones del panel (móvil)"
          class="grid grid-cols-2 gap-1 border-t border-border p-1 max-md:[&>a:last-child:nth-child(odd)]:col-span-2 md:grid-flow-col md:auto-cols-fr lg:hidden"
        >
          @for (s of sections(); track s.href) {
            <a
              [routerLink]="s.href"
              routerLinkActive=""
              ariaCurrentWhenActive="page"
              #mobile="routerLinkActive"
              [class]="cn(mobileLink, mobile.isActive ? mobileActive : 'text-muted-foreground hover:bg-secondary hover:text-foreground')"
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
      </header>
      <main id="contenido" class="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
        <router-outlet />
      </main>
    }
  `,
})
export class StaffShell {
  private readonly store = inject(AppStore);

  protected readonly cn = cn;
  protected readonly desktopLink = DESKTOP_LINK;
  protected readonly desktopActive = DESKTOP_ACTIVE;
  protected readonly desktopInactive = DESKTOP_INACTIVE;
  protected readonly mobileLink = MOBILE_LINK;
  protected readonly mobileActive = MOBILE_ACTIVE;
  protected readonly session = this.store.session;

  /** Working sections the current role may open; account actions live in the avatar menu. */
  protected readonly sections = computed(() => sectionsFor(this.session()?.permissions ?? [], 'nav'));
}
