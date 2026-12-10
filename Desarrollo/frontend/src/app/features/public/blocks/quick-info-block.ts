import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideClock3, LucideMapPin, LucideMessageCircle } from '@lucide/angular';
import { QuickInfoData, SiteBlock } from '../../../core/clinic/site-content';

/** Quick info strip (S3): today's hours, the address and the clinic WhatsApp. */
@Component({
  selector: 'app-quick-info-block',
  imports: [LucideClock3, LucideMapPin, LucideMessageCircle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [id]="block().anchor" aria-label="Información rápida" class="border-y border-border bg-brand-soft">
      <div class="public-container grid gap-px sm:grid-cols-3">
        @if (data().showHours) {
          <a
            href="#horarios"
            (click)="jump($event, 'horarios')"
            class="flex items-center gap-3 py-5 text-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring sm:pr-6"
          >
            <svg lucideClock3 class="size-5 shrink-0 text-primary" aria-hidden="true"></svg>
            <span class="flex min-w-0 flex-col">
              <span class="text-xs text-muted-foreground">Horario de hoy</span>
              <span class="text-sm font-medium">{{ todayHours() }}</span>
            </span>
          </a>
        }
        @if (data().showAddress) {
          <a
            href="#ubicacion"
            (click)="jump($event, 'ubicacion')"
            class="flex items-center gap-3 py-5 text-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring sm:border-l sm:border-border sm:px-6"
          >
            <svg lucideMapPin class="size-5 shrink-0 text-primary" aria-hidden="true"></svg>
            <span class="flex min-w-0 flex-col">
              <span class="text-xs text-muted-foreground">Dirección</span>
              <span class="text-sm font-medium">{{ address() }}</span>
            </span>
          </a>
        }
        @if (data().showPhone && whatsappUrl()) {
          <a
            [href]="whatsappUrl()"
            target="_blank"
            rel="noopener"
            class="flex items-center gap-3 py-5 text-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring sm:border-l sm:border-border sm:pl-6"
          >
            <svg lucideMessageCircle class="size-5 shrink-0 text-primary" aria-hidden="true"></svg>
            <span class="flex min-w-0 flex-col">
              <span class="text-xs text-muted-foreground">WhatsApp</span>
              <span class="text-sm font-medium">{{ whatsappNumber() }}</span>
            </span>
          </a>
        }
      </div>
    </section>
  `,
})
export class QuickInfoBlock {
  readonly block = input.required<SiteBlock>();
  readonly todayHours = input.required<string>();
  readonly address = input.required<string>();
  readonly whatsappNumber = input.required<string>();
  readonly whatsappUrl = input.required<string>();

  readonly data = computed(() => this.block().data as QuickInfoData);

  protected jump(event: Event, id: string): void {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}
