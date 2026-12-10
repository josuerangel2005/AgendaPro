import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  LucideArrowRight,
  LucideCalendarCheck,
  LucideClock,
  LucideMessageCircle,
  LucideShieldCheck,
} from '@lucide/angular';
import {
  HeroData,
  SiteBlock,
  SiteContent,
  fillClinic,
  resolveImageUrl,
  targetHref,
} from '../../../core/clinic/site-content';

/**
 * Hero block (S3): the promise, the live open state, the two calls to action and the
 * photo with today's hours. Every text is plain text, so nothing here needs HTML.
 */
@Component({
  selector: 'app-hero-block',
  imports: [
    LucideArrowRight,
    LucideCalendarCheck,
    LucideClock,
    LucideMessageCircle,
    LucideShieldCheck,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      [id]="block().anchor"
      class="public-container grid items-center gap-10 py-12 lg:grid-cols-2 lg:py-24"
      [attr.aria-labelledby]="block().anchor + '-title'"
    >
      <div class="flex flex-col gap-6">
        @if (data().eyebrow) {
          <p class="text-xs font-semibold uppercase tracking-widest text-primary">
            {{ text(data().eyebrow ?? '') }}
          </p>
        }
        @if (data().showOpenBadge) {
          <p
            class="flex w-fit items-center gap-2 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-medium text-brand-deep"
          >
            <span
              class="size-2 rounded-full"
              [class]="open() ? 'bg-success' : 'bg-muted-foreground'"
              aria-hidden="true"
            ></span>
            {{ openLabel() }}
          </p>
        }
        <h1
          [id]="block().anchor + '-title'"
          class="max-w-[18ch] text-4xl font-semibold leading-[1.05] tracking-tight text-balance text-foreground sm:text-5xl"
        >
          {{ titleLead() }}
          @if (titleTail()) {
            <span class="text-primary">{{ titleTail() }}</span>
          }
        </h1>
        <p class="max-w-md text-lg leading-relaxed text-pretty text-muted-foreground">
          {{ text(data().subtitle) }}
        </p>
        <div class="flex flex-wrap gap-3">
          <a
            [href]="primaryHref()"
            (click)="jump($event, primaryHref())"
            class="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground outline-none transition-colors hover:bg-brand-deep focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {{ text(data().primaryButton.label) }}
            <svg lucideArrowRight class="size-4" aria-hidden="true"></svg>
          </a>
          @if (data().secondaryButton) {
            <a
              [href]="secondaryHref()"
              (click)="jump($event, secondaryHref())"
              class="inline-flex items-center gap-2 rounded-full border border-input px-6 py-3 font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {{ text(data().secondaryButton?.label ?? '') }}
            </a>
          }
        </div>
        <ul class="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm text-muted-foreground">
          <li class="flex items-center gap-2">
            <svg lucideClock class="size-4 shrink-0 text-primary" aria-hidden="true"></svg>
            Agenda en 4 pasos
          </li>
          <li class="flex items-center gap-2">
            <svg lucideMessageCircle class="size-4 shrink-0 text-primary" aria-hidden="true"></svg>
            Confirmación por WhatsApp
          </li>
          <li class="flex items-center gap-2">
            <svg lucideShieldCheck class="size-4 shrink-0 text-primary" aria-hidden="true"></svg>
            Atención de calidad
          </li>
        </ul>
      </div>

      <div class="relative">
        <img
          [src]="imageUrl()"
          [alt]="data().image.alt"
          class="aspect-[4/5] w-full rounded-xl object-cover md:aspect-[5/6]"
        />
        <div
          class="absolute inset-x-4 bottom-4 flex items-center gap-3 rounded-xl bg-background/95 p-4 shadow-lg sm:inset-x-auto sm:w-72"
        >
          <span
            class="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-deep"
          >
            <svg lucideCalendarCheck class="size-5" aria-hidden="true"></svg>
          </span>
          <div class="min-w-0">
            <p class="text-xs text-muted-foreground">Horario de hoy</p>
            <p class="truncate font-semibold text-foreground">{{ todayHours() }}</p>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class HeroBlock {
  readonly block = input.required<SiteBlock>();
  readonly site = input.required<SiteContent>();
  readonly clinicName = input.required<string>();
  readonly todayHours = input.required<string>();
  readonly open = input.required<boolean>();
  readonly openLabel = input.required<string>();

  readonly data = computed(() => this.block().data as HeroData);
  readonly imageUrl = computed(() => resolveImageUrl(this.data().image.url));
  readonly primaryHref = computed(() => targetHref(this.data().primaryButton.target, this.site()));
  readonly secondaryHref = computed(() => {
    const button = this.data().secondaryButton;
    return button ? targetHref(button.target, this.site()) : '';
  });
  readonly titleLead = computed(() => {
    const title = this.text(this.data().title);
    const comma = title.indexOf(',');
    return comma < 0 ? title : title.slice(0, comma + 1);
  });
  readonly titleTail = computed(() => {
    const title = this.text(this.data().title);
    const comma = title.indexOf(',');
    return comma < 0 ? '' : title.slice(comma + 1).trim();
  });

  protected text(value: string): string {
    return fillClinic(value, this.clinicName());
  }

  protected jump(event: Event, href: string): void {
    if (!href.startsWith('#')) return;
    const target = document.getElementById(href.slice(1));
    if (!target) return;
    event.preventDefault();
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}
