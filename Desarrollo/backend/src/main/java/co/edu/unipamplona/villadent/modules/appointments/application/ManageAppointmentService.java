package co.edu.unipamplona.villadent.modules.appointments.application;

import co.edu.unipamplona.villadent.modules.appointments.domain.error.SlotTakenException;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.Appointment;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AvailabilityCalculator;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.ManageAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.ManagedAppointmentResult;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.ClinicZonePort;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.DentistResult;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.FindDentistUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.FindPatientUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.PatientResult;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.FindProcedureUseCase;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.ProcedureResult;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.CancelReminderUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.ScheduleReminderUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ManageTokenGenerator;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;

public class ManageAppointmentService implements ManageAppointmentUseCase {

    private final AppointmentRepository appointments;
    private final FindPatientUseCase patients;
    private final FindDentistUseCase dentists;
    private final FindProcedureUseCase procedures;
    private final ScheduleReminderUseCase scheduleReminder;
    private final CancelReminderUseCase cancelReminder;
    private final ManageTokenGenerator tokenGenerator;
    private final Clock clock;
    private final ClinicZonePort zones;
    private final EffectiveAvailability availability;
    private final RecordAuditEntryUseCase audit;

    public ManageAppointmentService(
            AppointmentRepository appointments,
            FindPatientUseCase patients,
            FindDentistUseCase dentists,
            FindProcedureUseCase procedures,
            ScheduleReminderUseCase scheduleReminder,
            CancelReminderUseCase cancelReminder,
            ManageTokenGenerator tokenGenerator,
            Clock clock,
            ClinicZonePort zones,
            EffectiveAvailability availability,
            RecordAuditEntryUseCase audit) {
        this.appointments = appointments;
        this.patients = patients;
        this.dentists = dentists;
        this.procedures = procedures;
        this.scheduleReminder = scheduleReminder;
        this.cancelReminder = cancelReminder;
        this.tokenGenerator = tokenGenerator;
        this.clock = clock;
        this.zones = zones;
        this.availability = availability;
        this.audit = audit;
    }

    @Override
    @Transactional(readOnly = true)
    public ManagedAppointmentResult view(String token) {
        return toResult(load(token));
    }

    @Override
    @Transactional
    public ManagedAppointmentResult confirm(String token) {
        Appointment saved = appointments.save(load(token).confirm());
        audit.record(RecordAuditEntryCommand.patient(
                AuditAction.CONFIRMAR_CITA, AuditTargetType.CITA, String.valueOf(saved.id())));
        return toResult(saved);
    }

    @Override
    @Transactional
    public ManagedAppointmentResult cancel(String token) {
        Appointment appointment = load(token).cancel();
        Appointment saved = appointments.save(appointment);
        audit.record(RecordAuditEntryCommand.patient(
                AuditAction.CANCELAR_CITA, AuditTargetType.CITA, String.valueOf(saved.id())));
        cancelReminder.cancel(saved.id());
        return toResult(saved);
    }

    @Override
    @Transactional
    public ManagedAppointmentResult reschedule(String token, LocalDate date, LocalTime time) {
        Appointment appointment = load(token);
        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), zones.zone());
        List<Appointment> booked = appointments
                .findByDentistIdAndDate(appointment.dentistId(), date)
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
            throw day.rejection(time, Appointment.PUBLIC_CONFLICT);
        }
        Appointment saved;
        try {
            saved = appointments.save(appointment.reschedule(date, time));
        } catch (SlotTakenException exception) {
            // The manage link always speaks the patient's message, whatever the origin.
            throw new SlotTakenException(Appointment.PUBLIC_CONFLICT);
        }
        audit.record(RecordAuditEntryCommand.patient(
                AuditAction.REPROGRAMAR_CITA, AuditTargetType.CITA, String.valueOf(saved.id())));
        scheduleReminder.schedule(saved.id());
        return toResult(saved);
    }

    private Appointment load(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new NotFoundException("No se encontró la cita.");
        }
        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), zones.zone());
        return appointments.findByTokenHash(tokenGenerator.hash(rawToken))
                .filter(appointment -> appointment.canBeManaged(now))
                .orElseThrow(() -> new NotFoundException("No se encontró la cita."));
    }

    private ManagedAppointmentResult toResult(Appointment appointment) {
        PatientResult patient = patients.findById(appointment.patientId()).orElse(null);
        DentistResult dentist = dentists.findById(appointment.dentistId()).orElse(null);
        ProcedureResult procedure = procedures.findById(appointment.procedureId()).orElse(null);
        return new ManagedAppointmentResult(
                appointment.id(),
                appointment.code(),
                appointment.dentistId(),
                appointment.procedureId(),
                patient == null ? "" : patient.fullName(),
                patient == null ? "" : patient.phone(),
                dentist == null ? "" : dentist.name(),
                procedure == null ? "" : procedure.name(),
                appointment.date(),
                appointment.time(),
                appointment.durationMinutes(),
                appointment.status().name());
    }
}
