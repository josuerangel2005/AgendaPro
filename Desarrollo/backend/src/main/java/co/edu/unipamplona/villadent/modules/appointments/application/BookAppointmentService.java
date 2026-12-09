package co.edu.unipamplona.villadent.modules.appointments.application;

import co.edu.unipamplona.villadent.modules.appointments.domain.error.ActiveAppointmentExistsException;
import co.edu.unipamplona.villadent.modules.appointments.domain.error.DataConsentRequiredException;
import co.edu.unipamplona.villadent.modules.appointments.domain.error.DentistDoesNotPerformProcedureException;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.Appointment;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AppointmentOrigin;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AvailabilityCalculator;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.AppointmentResult;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.BookAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.ClinicZonePort;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.DentistResult;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.FindDentistUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.PatientResult;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.RecordPatientDataConsentUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.ResolvePatientUseCase;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.FindProcedureUseCase;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.ProcedureResult;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.ScheduleReminderUseCase;
import co.edu.unipamplona.villadent.modules.verification.domain.ports.drivers.ConsumeVerificationTokenUseCase;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;

public class BookAppointmentService implements BookAppointmentUseCase {

    private final FindDentistUseCase dentists;
    private final FindProcedureUseCase procedures;
    private final ResolvePatientUseCase patients;
    private final AppointmentRepository appointments;
    private final ScheduleReminderUseCase scheduleReminder;
    private final ConsumeVerificationTokenUseCase verificationTokens;
    private final RecordPatientDataConsentUseCase consentRecorder;
    private final Clock clock;
    private final ClinicZonePort zones;
    private final EffectiveAvailability availability;
    private final RecordAuditEntryUseCase audit;

    public BookAppointmentService(
            FindDentistUseCase dentists,
            FindProcedureUseCase procedures,
            ResolvePatientUseCase patients,
            AppointmentRepository appointments,
            ScheduleReminderUseCase scheduleReminder,
            ConsumeVerificationTokenUseCase verificationTokens,
            RecordPatientDataConsentUseCase consentRecorder,
            Clock clock,
            ClinicZonePort zones,
            EffectiveAvailability availability,
            RecordAuditEntryUseCase audit) {
        this.dentists = dentists;
        this.procedures = procedures;
        this.patients = patients;
        this.appointments = appointments;
        this.scheduleReminder = scheduleReminder;
        this.verificationTokens = verificationTokens;
        this.consentRecorder = consentRecorder;
        this.clock = clock;
        this.zones = zones;
        this.availability = availability;
        this.audit = audit;
    }

    @Override
    @Transactional
    public AppointmentResult book(BookAppointmentCommand command) {
        if (command.origin() == AppointmentOrigin.WEB && !command.dataConsent()) {
            throw new DataConsentRequiredException();
        }
        DentistResult dentist = dentists.findById(command.dentistId())
                .filter(DentistResult::active)
                .orElseThrow(() -> new NotFoundException("No se encontró el odontólogo."));
        ProcedureResult procedure = procedures.findById(command.procedureId())
                .filter(ProcedureResult::active)
                .orElseThrow(() -> new NotFoundException("No se encontró el procedimiento."));

        if (!procedure.isPerformedBy(dentist.id())) {
            throw new DentistDoesNotPerformProcedureException();
        }

        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), zones.zone());
        List<Appointment> booked = appointments.findByDentistIdAndDate(dentist.id(), command.date());
        EffectiveAvailability.DayAvailability day = availability.dayFor(dentist.id(), command.date());
        boolean bookable = AvailabilityCalculator.isBookable(
                command.date(), now, procedure.durationMinutes(), day.windows(), booked,
                command.time());
        if (!bookable) {
            throw day.rejection(command.time(), conflictMessage(command.origin()));
        }

        PatientResult patient = patients.resolve(
                new ResolvePatientUseCase.ResolvePatientCommand(command.patientName(), command.patientPhone()));
        if (appointments.countActiveByPatientFrom(patient.id(), now.toLocalDate()) > 0) {
            throw new ActiveAppointmentExistsException();
        }

        Appointment appointment = Appointment.book(
                appointments.nextCode(),
                patient.id(),
                dentist.id(),
                procedure.id(),
                command.date(),
                command.time(),
                procedure.durationMinutes(),
                command.origin());
        appointment.ensureNoOverlap(booked);
        if (command.origin() == AppointmentOrigin.WEB) {
            verificationTokens.consume(command.verificationToken(), command.patientPhone());
        }
        Appointment saved = appointments.save(appointment);
        RecordAuditEntryCommand createAudit = command.origin() == AppointmentOrigin.MANUAL
                ? RecordAuditEntryCommand.staff(
                        AuditAction.CREAR_CITA, AuditTargetType.CITA, String.valueOf(saved.id()))
                : RecordAuditEntryCommand.patient(
                        AuditAction.CREAR_CITA, AuditTargetType.CITA, String.valueOf(saved.id()));
        audit.record(createAudit);
        scheduleReminder.schedule(saved.id());
        if (command.origin() == AppointmentOrigin.WEB) {
            consentRecorder.record(new RecordPatientDataConsentUseCase.RecordPatientDataConsentCommand(
                    saved.patientId(), saved.id(), true));
        }
        return toResult(saved, patient, dentist, procedure);
    }

    /**
     * The manual flow keeps its own conflict message; the clinic-hours wording is the same
     * for every origin.
     */
    private static String conflictMessage(AppointmentOrigin origin) {
        return origin == AppointmentOrigin.MANUAL
                ? Appointment.STAFF_CONFLICT
                : Appointment.PUBLIC_CONFLICT;
    }

    static AppointmentResult toResult(
            Appointment appointment,
            PatientResult patient,
            DentistResult dentist,
            ProcedureResult procedure) {
        return new AppointmentResult(
                appointment.id(),
                appointment.code(),
                patient.id(),
                patient.fullName(),
                patient.phone(),
                dentist.id(),
                dentist.name(),
                procedure.id(),
                procedure.name(),
                appointment.date(),
                appointment.time(),
                appointment.durationMinutes(),
                appointment.status(),
                appointment.origin(),
                null,
                0);
    }
}
