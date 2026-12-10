import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Dentist, Procedure } from '../../../core/models';
import { SlotSelection } from '../../../shared/booking/slot-picker';
import { BookingData, SiteBlock, fillClinic } from '../../../core/clinic/site-content';
import { BookingTicket } from '../components/booking-ticket';
import { BookingStepOne } from '../components/booking-step-one';
import { HighlightedText } from './highlighted-text';

/**
 * Booking block (S3): the first step of the existing booking plus its live summary.
 * The selection lives in the renderer, so this block only draws and reports changes.
 */
@Component({
  selector: 'app-booking-block',
  imports: [BookingStepOne, BookingTicket, HighlightedText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      [id]="block().anchor"
      class="scroll-mt-24 bg-brand-soft/40 py-20 @min-[64rem]:py-24"
      [attr.aria-labelledby]="block().anchor + '-title'"
    >
      <div class="public-container flex flex-col gap-10">
        <div class="flex flex-col gap-2">
          <p class="text-xs font-semibold uppercase tracking-widest text-primary">Agendar</p>
          <h2
            [id]="block().anchor + '-title'"
            class="text-3xl font-semibold tracking-tight text-balance text-foreground @min-[40rem]:text-4xl"
          >
            <app-highlighted-text [text]="text(data().title)" />
          </h2>
          <p class="max-w-xl leading-relaxed text-muted-foreground">{{ text(data().subtitle) }}</p>
        </div>

        <div class="grid gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_340px] @min-[64rem]:items-start">
          <div class="rounded-xl bg-background p-5 @min-[40rem]:p-8">
            <app-booking-step-one
              [value]="selection()"
              [dentists]="dentists()"
              [procedures]="procedures()"
              [now]="now()"
              [message]="notice()"
              [showcase]="true"
              (valueChange)="valueChange.emit($event)"
              (continueStep)="continueStep.emit()"
            />
          </div>

          <aside
            appBookingTicket
            class="@min-[64rem]:sticky @min-[64rem]:top-24"
            [procedureName]="selectedProcedure()?.name ?? ''"
            [priceCop]="selectedProcedure()?.priceCop ?? null"
            [durationMinutes]="selectedProcedure()?.durationMinutes ?? null"
            [dentistName]="selectedDentistName()"
            [date]="selection().date"
            [time]="selection().time"
          ></aside>
        </div>
      </div>
    </section>
  `,
})
export class BookingBlock {
  readonly block = input.required<SiteBlock>();
  readonly clinicName = input.required<string>();
  readonly selection = input.required<SlotSelection>();
  readonly dentists = input.required<Dentist[]>();
  readonly procedures = input.required<Procedure[]>();
  readonly now = input.required<Date>();
  readonly notice = input<string | null>(null);

  readonly valueChange = output<SlotSelection>();
  readonly continueStep = output<void>();

  readonly data = computed(() => this.block().data as BookingData);
  readonly selectedProcedure = computed(
    () => this.procedures().find((item) => item.id === this.selection().procedureId) ?? null,
  );
  readonly selectedDentistName = computed(
    () => this.dentists().find((item) => item.id === this.selection().dentistId)?.name ?? '',
  );

  protected text(value: string): string {
    return fillClinic(value, this.clinicName());
  }
}
