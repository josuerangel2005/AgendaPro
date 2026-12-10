import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ClinicApi } from '../../../core/api/clinic-api';
import { OnboardingChecklistItemDto } from '../../../core/api/api.types';
import { AppStore } from '../../../core/services/app-store.service';
import { Icon } from '../../../shared/ui/icon';

/**
 * S6 / CP-RF18-05: «Primeros pasos» card for the clinic administrator. It lists what is
 * still missing to finish configuring the clinic and disappears once everything is done.
 * The server owns the labels, the completion state and the destination of each step.
 */
@Component({
  selector: 'app-onboarding-checklist',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <section class="card flex flex-col gap-4" aria-labelledby="onboarding-title">
        <div class="flex flex-col gap-1">
          <h2 id="onboarding-title" class="text-lg font-semibold">Primeros pasos</h2>
          <p class="text-sm text-muted-foreground text-pretty">
            Completa la configuración de tu clínica para empezar a agendar.
          </p>
        </div>
        <ul role="list" class="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
          @for (item of items(); track item.key) {
            <li class="m-0 min-w-0">
              <a
                [routerLink]="item.route"
                class="flex min-h-11 min-w-0 items-center gap-3 rounded-md border border-border px-4 py-3 text-sm"
                [class.text-muted-foreground]="item.done"
              >
                <span
                  class="flex size-6 shrink-0 items-center justify-center rounded-full"
                  [class.bg-accent]="item.done"
                  [class.text-accent-foreground]="item.done"
                  [class.border]="!item.done"
                  [class.border-border]="!item.done"
                  aria-hidden="true"
                >
                  @if (item.done) {
                    <app-icon name="check" class="size-4" />
                  } @else {
                    <span class="size-1.5 rounded-full bg-muted-foreground"></span>
                  }
                </span>
                <span class="min-w-0 break-words" [class.line-through]="item.done">{{ item.label }}</span>
                <span class="sr-only">{{ item.done ? 'Completado' : 'Pendiente' }}</span>
                <app-icon name="chevron-right" class="ml-auto size-4 shrink-0" />
              </a>
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class OnboardingChecklist {
  private readonly api = inject(ClinicApi, { optional: true });
  private readonly store = inject(AppStore);

  private readonly isAdmin = computed(
    () => this.store.session()?.roles.includes('Administrador') ?? false,
  );
  protected readonly items = signal<OnboardingChecklistItemDto[]>([]);
  protected readonly visible = computed(
    () => this.isAdmin() && this.items().some((item) => !item.done),
  );

  private loaded = false;

  constructor() {
    effect(() => {
      if (this.isAdmin()) void this.load();
    });
  }

  private async load(): Promise<void> {
    if (this.loaded || !this.api) return;
    this.loaded = true;
    try {
      this.items.set(await this.api.onboardingChecklist());
    } catch {
      // The checklist is a convenience: a failure never blocks the agenda.
      this.loaded = false;
    }
  }
}
