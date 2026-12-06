import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LucideArrowRight } from '@lucide/angular';
import { Dentist, Procedure } from '../../../core/models';
import { AlertMessage } from '../../../shared/ui/alert-message';
import { BigButton } from '../../../shared/ui/big-button';
import { SlotPicker, SlotSelection } from '../../../shared/booking/slot-picker';

/** Exact sentence the flow and the home page print when the visitor leaves step 1 short. */
export const BOOKING_INCOMPLETE_MESSAGE =
  'Selecciona el procedimiento, el odontólogo, el día y la hora para continuar.';

/**
 * S3: first step of the appointment booking, shared by the home page and `/agendar`. It
 * keeps the markup, the ids and the copy of the flow, so the two entries behave and test
 * the same; the parent owns the selection, the notice and the navigation.
 */
@Component({
  selector: 'app-booking-step-one',
  imports: [SlotPicker, BigButton, AlertMessage, LucideArrowRight],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <app-slot-picker
      [value]="value()"
      [dentists]="dentists()"
      [procedures]="procedures()"
      [now]="now()"
      (valueChange)="valueChange.emit($event)"
    />
    @if (!complete()) {
      @if (message() === incompleteMessage()) {
        <p id="booking-continue-hint" appAlertMessage>{{ message() }}</p>
      } @else {
        <p id="booking-continue-hint" class="text-sm text-muted-foreground">
          Para continuar, elige procedimiento, odontólogo, día y hora.
        </p>
      }
    }
    <button
      type="button"
      appBigButton
      size="xl"
      [full]="true"
      class="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      [attr.aria-disabled]="!complete() || null"
      [attr.aria-describedby]="complete() ? null : 'booking-continue-hint'"
      (click)="continueStep.emit()"
    >
      Continuar <svg lucideArrowRight aria-hidden="true"></svg>
    </button>
  `,
})
export class BookingStepOne {
  readonly value = input.required<SlotSelection>();
  readonly dentists = input.required<Dentist[]>();
  readonly procedures = input.required<Procedure[]>();
  readonly now = input.required<Date>();
  /** Message of a rejected attempt; only the incomplete one belongs to this hint. */
  readonly message = input<string | null>(null);
  readonly incompleteMessage = input(BOOKING_INCOMPLETE_MESSAGE);

  readonly valueChange = output<SlotSelection>();
  /** Emitted on every click: the parent decides whether the selection is complete. */
  readonly continueStep = output<void>();

  protected readonly complete = computed(() => {
    const selection = this.value();
    return Boolean(
      selection.dentistId && selection.procedureId && selection.date && selection.time,
    );
  });
}
