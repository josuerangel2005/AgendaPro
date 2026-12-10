import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideClock3, LucideMapPin, LucideMessageCircle } from '@lucide/angular';
import { QuickInfoData, SiteBlock, SiteContent } from '../../../core/clinic/site-content';

/** Quick info strip (S3): today's hours, the address and the clinic WhatsApp. */
@Component({
  selector: 'app-quick-info-block',
  imports: [LucideClock3, LucideMapPin, LucideMessageCircle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [id]="block().anchor" aria-label="Información rápida" class="border-y border-border bg-brand-soft">
      <div class="public-container grid gap-px @min-[40rem]:grid-cols-3">
        @if (infoAnchor(); as anchor) {
          @if (data().showHours) {
          <a
            [href]="'#' + anchor"
            (click)="jump($event, anchor)"
            class="flex items-center gap-3 py-5 text-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring @min-[40rem]:pr-6"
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
            [href]="'#' + anchor"
            (click)="jump($event, anchor)"
            class="flex items-center gap-3 py-5 text-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring @min-[40rem]:border-l @min-[40rem]:border-border @min-[40rem]:px-6"
          >
            <svg lucideMapPin class="size-5 shrink-0 text-primary" aria-hidden="true"></svg>
            <span class="flex min-w-0 flex-col">
              <span class="text-xs text-muted-foreground">Dirección</span>
              <span class="text-sm font-medium">{{ address() }}</span>
            </span>
          </a>
          }
        }
        @if (data().showPhone && whatsappUrl()) {
          <a
            [href]="whatsappUrl()"
            target="_blank"
            rel="noopener"
            class="flex items-center gap-3 py-5 text-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring @min-[40rem]:border-l @min-[40rem]:border-border @min-[40rem]:pl-6"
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
  readonly site = input.required<SiteContent>();

  readonly data = computed(() => this.block().data as QuickInfoData);
  readonly infoAnchor = computed<string | null>(() => {
    const hours = this.site().blocks.find((block) => block.type === 'hoursLocation' && !block.hidden);
    return hours?.anchor ?? null;
  });

  protected jump(event: Event, id: string): void {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}
