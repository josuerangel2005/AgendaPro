import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LucideArrowRight } from '@lucide/angular';
import { Dentist, Procedure } from '../../../core/models';
import { AlertMessage } from '../../../shared/ui/alert-message';
import { BigButton } from '../../../shared/ui/big-button';
import { Stepper } from '../../../shared/ui/stepper';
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
  imports: [SlotPicker, BigButton, AlertMessage, Stepper, LucideArrowRight],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    @if (showStepper()) {
      <ol appStepper [steps]="steps" [current]="stepIndex()"></ol>
    }
    <app-slot-picker
      [value]="value()"
      [dentists]="dentists()"
      [procedures]="procedures()"
      [now]="now()"
      [showcase]="showcase()"
      (valueChange)="valueChange.emit($event)"
    />
    <div class="flex flex-col gap-6">
      @if (!complete()) {
        @if (message() === incompleteMessage()) {
          <p id="booking-continue-hint" appAlertMessage>{{ message() }}</p>
        } @else {
          <p id="booking-continue-hint" class="text-xs text-muted-foreground">
            Para continuar, elige procedimiento, odontólogo, día y hora.
          </p>
        }
      }
      <button
        type="button"
        appBigButton
        size="xl"
        [full]="true"
        [attr.aria-describedby]="complete() ? null : 'booking-continue-hint'"
        (click)="continueStep.emit()"
      >
        Continuar <svg lucideArrowRight aria-hidden="true"></svg>
      </button>
    </div>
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
  /** Landing page: shows the progress stepper and the illustrated procedure cards. */
  readonly showcase = input(false);
  /**
   * The flow draws its own three-step bar above the shared first step; the landing page
   * relies on the internal four-step stepper, so it keeps the default.
   */
  readonly showStepper = input(true);

  readonly valueChange = output<SlotSelection>();
  /** Emitted on every click: the parent decides whether the selection is complete and,
   *  when it is not, prints the requirement next to the control (CP-RNF02-02). */
  readonly continueStep = output<void>();

  protected readonly steps = ['Procedimiento', 'Profesional', 'Fecha', 'Hora'];

  /** Step in progress: the first one of the sequence the visitor has not answered yet. */
  protected readonly stepIndex = computed(() => {
    const selection = this.value();
    if (!selection.procedureId) return 1;
    if (!selection.dentistId) return 2;
    if (!selection.date) return 3;
    return 4;
  });

  protected readonly complete = computed(() => {
    const selection = this.value();
    return Boolean(
      selection.dentistId && selection.procedureId && selection.date && selection.time,
    );
  });
}
