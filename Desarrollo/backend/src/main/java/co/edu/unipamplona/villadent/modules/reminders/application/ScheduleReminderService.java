package co.edu.unipamplona.villadent.modules.reminders.application;

import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.GetReminderAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.ReminderAppointment;
import co.edu.unipamplona.villadent.modules.reminders.domain.model.Reminder;
import co.edu.unipamplona.villadent.modules.reminders.domain.model.ReminderKind;
import co.edu.unipamplona.villadent.modules.reminders.domain.model.ReminderSchedule;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.CancelReminderUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.ScheduleReminderUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.AfterCommitExecutor;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ClinicReminderPolicyPort;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ReminderRepository;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.transaction.annotation.Transactional;

public class ScheduleReminderService implements ScheduleReminderUseCase {

    private final GetReminderAppointmentUseCase appointments;
    private final ReminderRepository reminders;
    private final ReminderDispatcher dispatcher;
    private final AfterCommitExecutor afterCommit;
    private final CancelReminderUseCase cancelReminder;
    private final Clock clock;
    private final ClinicReminderPolicyPort policy;

    public ScheduleReminderService(
            GetReminderAppointmentUseCase appointments,
            ReminderRepository reminders,
            ReminderDispatcher dispatcher,
            AfterCommitExecutor afterCommit,
            CancelReminderUseCase cancelReminder,
            Clock clock,
            ClinicReminderPolicyPort policy) {
        this.appointments = appointments;
        this.reminders = reminders;
        this.dispatcher = dispatcher;
        this.afterCommit = afterCommit;
        this.cancelReminder = cancelReminder;
        this.clock = clock;
        this.policy = policy;
    }

    @Override
    @Transactional
    public void schedule(Long appointmentId) {
        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), policy.zone());
        Optional<ReminderAppointment> appointment = appointments.find(appointmentId);
        if (appointment.isEmpty()
                || !appointment.get().active()
                || !appointment.get().future()) {
            cancelReminder.cancel(appointmentId);
            return;
        }
        ReminderAppointment view = appointment.get();
        cancelPending(appointmentId);
        // The confirmation goes out as soon as the appointment is booked or
        // rescheduled, but only for clinics that configured its template. Each
        // kind stores its own manage token, so issuing the confirmation link
        // here does not invalidate the link the day-before reminder sends later.
        if (policy.isActive() && policy.hasConfirmationTemplate()) {
            Reminder confirmation = reminders.save(
                    Reminder.scheduled(appointmentId, ReminderKind.CONFIRMACION, now));
            Long confirmationId = confirmation.id();
            afterCommit.execute(() -> dispatcher.dispatch(confirmationId));
        }
        LocalDateTime scheduledFor = ReminderSchedule.dueAtOrNow(
                view.date(), view.time(), now, policy.dayBefore(), policy.sameDay());
        // When the reminder time already passed, the confirmation is the only
        // message: no second send is scheduled for this appointment.
        if (scheduledFor.isAfter(now) || !policy.isActive()) {
            reminders.save(Reminder.scheduled(appointmentId, ReminderKind.RECORDATORIO, scheduledFor));
        }
    }

    private void cancelPending(Long appointmentId) {
        List<Reminder> pending = reminders.findProgrammedByAppointmentId(appointmentId);
        if (pending.isEmpty()) {
            return;
        }
        pending.forEach(existing -> reminders.save(existing.cancelled()));
        // The partial unique index must see the cancelled rows before the new
        // ones are inserted for the same kind.
        reminders.flush();
    }
}
