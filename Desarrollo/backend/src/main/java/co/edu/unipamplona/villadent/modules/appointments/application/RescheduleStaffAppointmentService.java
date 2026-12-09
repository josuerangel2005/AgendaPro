package co.edu.unipamplona.villadent.modules.appointments.application;

import co.edu.unipamplona.villadent.modules.appointments.domain.error.AppointmentNotManageableException;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.Appointment;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AvailabilityCalculator;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.AppointmentResult;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.RescheduleStaffAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.ClinicZonePort;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.ScheduleReminderUseCase;
import co.edu.unipamplona.villadent.shared.error.ForbiddenException;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;

public class RescheduleStaffAppointmentService implements RescheduleStaffAppointmentUseCase {

    private final AppointmentRepository appointments;
    private final ScheduleReminderUseCase scheduleReminder;
    private final AppointmentResultAssembler assembler;
    private final Clock clock;
    private final ClinicZonePort zones;
    private final EffectiveAvailability availability;
    private final RecordAuditEntryUseCase audit;

    public RescheduleStaffAppointmentService(
            AppointmentRepository appointments,
            ScheduleReminderUseCase scheduleReminder,
            AppointmentResultAssembler assembler,
            Clock clock,
            ClinicZonePort zones,
            EffectiveAvailability availability,
            RecordAuditEntryUseCase audit) {
        this.appointments = appointments;
        this.scheduleReminder = scheduleReminder;
        this.assembler = assembler;
        this.clock = clock;
        this.zones = zones;
        this.availability = availability;
        this.audit = audit;
    }

    @Override
    @Transactional
    public AppointmentResult reschedule(
            Long appointmentId, LocalDate date, LocalTime time, Long dentistScope) {
        Appointment appointment = appointments.findById(appointmentId)
                .orElseThrow(() -> new NotFoundException("No se encontró la cita."));
        if (dentistScope != null && !dentistScope.equals(appointment.dentistId())) {
            throw new ForbiddenException("No puedes cambiar la cita de otro odontólogo.");
        }
        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), zones.zone());
        if (!appointment.canBeManaged(now)) {
            throw new AppointmentNotManageableException();
        }
        List<Appointment> booked = appointments.findByDentistIdAndDate(appointment.dentistId(), date)
                .stream()
                .filter(other -> !other.id().equals(appointment.id()))
                .toList();
        EffectiveAvailability.DayAvailability day = availability.dayFor(appointment.dentistId(), date);
        boolean bookable = AvailabilityCalculator.isBookable(
                date,
                now,
                appointment.durationMinutes(),
                day.windows(),
                booked,
                time);
        if (!bookable) {
            throw day.rejection(time, appointment.conflictMessage());
        }
        Appointment saved = appointments.save(appointment.reschedule(date, time));
        audit.record(RecordAuditEntryCommand.staff(
                AuditAction.REPROGRAMAR_CITA, AuditTargetType.CITA, String.valueOf(saved.id())));
        scheduleReminder.schedule(saved.id());
        return assembler.assemble(saved);
    }
}
