import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { LucideCalendarCheck } from '@lucide/angular';
import {
  addDays,
  formatTimeFromMinutes,
  isWorkingDay,
  shortDayName,
  toDateKey,
} from '../../../core/domain';
import { ClinicConfig, ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { shiftsForDate, weekSchedule, whatsappLink } from '../../../core/config/clinic';
import { AppStore } from '../../../core/services/app-store.service';
import { BigButton } from '../../../shared/ui/big-button';
import { Modal } from '../../../shared/ui/modal';

/** How many working days the panel advertises. */
const PANEL_DAYS = 3;
/** Longest look-ahead when the nearest days have no free time. */
const PANEL_LOOKAHEAD_DAYS = 14;

interface AvailabilityDay {
  key: string;
  label: string;
  /** Opening windows of that day, already formatted: `8:00 AM - 12:00 PM`. */
  windows: string[];
}

/** Opening windows of a date as display text, in the same form as the footer. */
function openingWindows(clinic: ClinicConfig | null, dateKey: string): string[] {
  return shiftsForDate(clinic, dateKey).map(
    (shift) => `${formatTimeFromMinutes(shift.start)} - ${formatTimeFromMinutes(shift.end)}`,
  );
}

/** The label the panel prints for a day: `Hoy` for today, else its short name (`Mié`). */
function dayLabel(date: Date, todayKey: string): string {
  return toDateKey(date) === todayKey ? 'Hoy' : shortDayName(date);
}

/**
 * The panel the home used to carry beside the hero: the next working days with free time,
 * read from the API, and the clinic's own windows when the agenda has nothing to offer. It
 * sits beside the first booking step, so the visitor sees when the clinic has room before
 * choosing a procedure.
 */
@Component({
  selector: 'app-next-slots',
  imports: [NgTemplateOutlet, BigButton, LucideCalendarCheck, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <aside class="card flex flex-col gap-6" aria-labelledby="proximos-horarios">
      <div class="flex items-center gap-2">
        <svg lucideCalendarCheck class="size-4 shrink-0 text-primary" aria-hidden="true"></svg>
        <h2 id="proximos-horarios" class="card-title">Próximos horarios</h2>
      </div>

      <ng-template #dayList let-days>
        <ul class="flex flex-col gap-4">
          @for (day of days; track day.key) {
            <li class="flex flex-col gap-2">
              <span class="text-xs font-medium text-muted-foreground">{{ day.label }}</span>
              <div class="grid gap-2">
                @for (window of day.windows; track window) {
                  <span
                    class="rounded-md border border-border bg-muted px-3 py-1 text-center text-sm font-medium tabular-nums text-foreground"
                  >
                    {{ window }}
                  </span>
                }
              </div>
            </li>
          }
        </ul>
      </ng-template>

      @if (status() === 'loading') {
        <p role="status" class="text-sm leading-relaxed text-muted-foreground">
          Buscando los próximos horarios…
        </p>
      } @else if (panelDays().length > 0) {
        <!-- One card for both states: free slots from the API, or the clinic's own
             schedule when it has no bookable day yet. -->
        <ng-container
          [ngTemplateOutlet]="dayList"
          [ngTemplateOutletContext]="{ $implicit: panelDays() }"
        />
        <button
          type="button"
          appBigButton
          variant="secondary"
          size="md"
          [full]="true"
          (click)="scheduleOpen.set(true)"
        >
          Ver todos los horarios
        </button>
      } @else if (status() === 'error') {
        <p class="text-base leading-relaxed text-muted-foreground text-pretty">
          No pudimos cargar los horarios en este momento. Puedes agendar igual y elegir tu
          horario en el siguiente paso.
        </p>
        @if (whatsappUrl()) {
          <p class="text-base"><ng-container [ngTemplateOutlet]="whatsappLink" /></p>
        }
        <button
          type="button"
          appBigButton
          variant="secondary"
          size="md"
          [full]="true"
          (click)="scheduleOpen.set(true)"
        >
          Ver todos los horarios
        </button>
      } @else {
        <p class="text-base leading-relaxed text-muted-foreground text-pretty">
          No hay cupos en los próximos días.
          @if (whatsappUrl()) {
            <ng-container [ngTemplateOutlet]="whatsappLink" /> y te ayudamos a encontrar un
            horario.
          }
        </p>
      }

      <ng-template #whatsappLink>
        <a
          [href]="whatsappUrl()"
          target="_blank"
          rel="noopener"
          class="rounded-sm font-medium text-foreground underline decoration-1 underline-offset-4 outline-none transition-[text-decoration-thickness] hover:decoration-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >Escríbenos por WhatsApp</a
        >
      </ng-template>

      <!-- The whole weekly schedule of the clinic, not the free slots of the next days. -->
      <app-modal
        [open]="scheduleOpen()"
        title="Horarios de atención"
        description="Horario de apertura de la clínica. Los cupos libres se eligen al agendar."
        (closed)="scheduleOpen.set(false)"
      >
        <ul class="flex flex-col divide-y divide-border">
          @for (day of week(); track day.dayOfWeek) {
            <li class="grid grid-cols-[6.5rem_1fr] items-baseline gap-3 py-2.5 first:pt-0 last:pb-0">
              <span class="text-sm font-medium text-foreground">{{ day.label }}</span>
              <span
                class="text-sm text-muted-foreground"
                [class.tabular-nums]="day.windows !== 'Cerrado'"
              >
                {{ day.windows }}
              </span>
            </li>
          }
        </ul>
      </app-modal>
    </aside>
  `,
})
export class NextSlots implements OnInit {
  private readonly store = inject(AppStore);
  private readonly clinicConfig = inject(ClinicConfigService);

  protected readonly availability = signal<AvailabilityDay[]>([]);
  protected readonly status = signal<'loading' | 'loaded' | 'error'>('loading');
  /** The weekly schedule modal, opened by «Ver todos los horarios». */
  protected readonly scheduleOpen = signal(false);
  /** The clinic's whole week, Monday first, read from the loaded configuration. */
  protected readonly week = computed(() => weekSchedule(this.clinicConfig.clinic()));
  protected readonly whatsappUrl = computed(() => {
    const whatsapp = this.clinicConfig.clinic()?.whatsapp;
    return whatsapp ? whatsappLink(whatsapp) : '';
  });

  /**
   * Days of the clinic's own schedule: the next open days from today, inside the same
   * look-ahead and with the same labels the slot branch uses, read from the schedule the
   * configuration delivered (S2). Display only: which slots exist is still the API's call
   * (S3). Empty while the clinic has not loaded or opens no day in the horizon.
   */
  private readonly scheduleDays = computed<AvailabilityDay[]>(() => {
    const clinic = this.clinicConfig.clinic();
    const now = this.store.now();
    const today = toDateKey(now);
    const days: AvailabilityDay[] = [];
    for (let offset = 0; offset < PANEL_LOOKAHEAD_DAYS && days.length < PANEL_DAYS; offset++) {
      const date = addDays(now, offset);
      const key = toDateKey(date);
      if (!isWorkingDay(clinic, key)) continue;
      days.push({ key, label: dayLabel(date, today), windows: openingWindows(clinic, key) });
    }
    return days;
  });

  /**
   * What the card lists, in one shape for both states: the free slots the API found, or —
   * when it found none but the clinic does open — the windows of its next open days.
   */
  protected readonly panelDays = computed<AvailabilityDay[]>(() =>
    this.status() === 'loaded' && this.availability().length === 0
      ? this.scheduleDays()
      : this.availability(),
  );

  ngOnInit(): void {
    void this.loadAvailability();
  }

  /**
   * Next working days with free time from the API, so the panel never "invents"
   * availability; each day then advertises its real opening windows instead of
   * a handful of single slots.
   */
  private async loadAvailability(): Promise<void> {
    try {
      await this.store.ensureCatalogs();
      const dentists = this.store.dentists();
      const procedure = this.store.procedures()[0];
      if (dentists.length === 0 || !procedure) {
        this.status.set('loaded');
        return;
      }
      const start = this.store.now();
      const today = toDateKey(start);
      const days: AvailabilityDay[] = [];
      let receivedResponse = false;
      let askedTheApi = false;
      for (let offset = 0; offset < PANEL_LOOKAHEAD_DAYS && days.length < PANEL_DAYS; offset++) {
        const date = addDays(start, offset);
        const key = toDateKey(date);
        if (!isWorkingDay(this.clinicConfig.clinic(), key)) continue;
        askedTheApi = true;
        const responses = await Promise.allSettled(
          dentists.map((dentist) => this.store.availability(dentist.id, procedure.id, key)),
        );
        const successful = responses.filter((response) => response.status === 'fulfilled');
        receivedResponse ||= successful.length > 0;
        const hasFreeTime = successful.some((response) => response.value.length > 0);
        if (!hasFreeTime) continue;
        days.push({
          key,
          label: dayLabel(date, today),
          windows: openingWindows(this.clinicConfig.clinic(), key),
        });
      }
      this.availability.set(days);
      // Only a call that was made and failed is an error: a clinic that opens no day of
      // the lookahead is loaded with no free time, not broken.
      this.status.set(receivedResponse || !askedTheApi ? 'loaded' : 'error');
    } catch {
      this.status.set('error');
    }
  }
}
