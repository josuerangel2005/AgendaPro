import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { LucideLogOut } from '@lucide/angular';
import { AppStore } from '../../../core/services/app-store.service';
import { Logo } from '../../../shared/ui/logo';

/**
 * Platform panel layout: the product mark and scope, the signed-in administrator and
 * logout. The screens themselves only provide the working canvas, so every platform
 * page shares one header.
 */
@Component({
  selector: 'app-platform-shell',
  imports: [RouterOutlet, Logo, LucideLogOut],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-dvh flex-col' },
  template: `
    @if (session(); as user) {
      <a
        href="#contenido"
        class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-30 focus:rounded-md focus:border focus:border-border focus:bg-card focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        >Saltar al contenido</a
      >
      <header class="sticky top-0 z-20 border-b border-border bg-background">
        <div
          class="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-4 py-2 sm:gap-4 sm:px-6"
        >
          <div class="flex min-w-0 items-center gap-2 sm:gap-3">
            <app-logo href="/plataforma" [neutral]="true" />
            <span class="hidden text-sm font-medium text-foreground sm:block">Plataforma</span>
          </div>
          <div class="flex shrink-0 items-center gap-2 sm:gap-3">
            <div class="hidden flex-col items-end leading-tight sm:flex">
              <span class="text-sm font-semibold">{{ user.name }}</span>
              <span class="text-xs font-medium text-muted-foreground">{{ user.role }}</span>
            </div>
            <span
              class="flex size-11 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground sm:hidden"
              aria-hidden="true"
            >
              {{ initials() }}
            </span>
            <button type="button" (click)="logout()" class="btn-quiet min-h-11 px-3 sm:px-4">
              <svg lucideLogOut class="size-4" aria-hidden="true"></svg>
              <span class="hidden sm:inline">Cerrar sesión</span>
              <span class="sr-only sm:hidden">Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>
      <main
        id="contenido"
        class="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 px-4 py-6 sm:px-6"
      >
        <router-outlet />
      </main>
    }
  `,
})
export class PlatformShell {
  private readonly store = inject(AppStore);
  private readonly router = inject(Router);

  protected readonly session = this.store.session;

  /** Mobile avatar: first letters of the first two names. */
  protected readonly initials = computed(() =>
    (this.session()?.name ?? '')
      .replace(/^Dra?\.\s*/, '')
      .split(' ')
      .slice(0, 2)
      .map((part) => part[0])
      .join(''),
  );

  protected logout(): void {
    this.store.logout();
    void this.router.navigateByUrl('/ingreso');
  }
}
