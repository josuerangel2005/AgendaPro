package co.edu.unipamplona.villadent.modules.appointments.application;

import co.edu.unipamplona.villadent.modules.appointments.domain.model.Appointment;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.DeletePatientDataUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.ClinicZonePort;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.AnonymizePatientUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.CancelReminderUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ManageTokenGenerator;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;

/**
 * CP-RF16-04. A patient that opens the manage link where they cancelled an appointment
 * may ask to forget them: every future active appointment is cancelled, the patient is
 * anonymized and every manage token of that patient stops working. Past appointments
 * stay, anonymized, so the reports do not change.
 */
public class DeletePatientDataService implements DeletePatientDataUseCase {

    private static final String APPOINTMENT_NOT_FOUND = "No se encontró la cita.";

    private final AppointmentRepository appointments;
    private final ManageTokenGenerator tokenGenerator;
    private final AnonymizePatientUseCase anonymizePatient;
    private final CancelReminderUseCase cancelReminder;
    private final Clock clock;
    private final ClinicZonePort zones;
    private final RecordAuditEntryUseCase audit;

    public DeletePatientDataService(
            AppointmentRepository appointments,
            ManageTokenGenerator tokenGenerator,
            AnonymizePatientUseCase anonymizePatient,
            CancelReminderUseCase cancelReminder,
            Clock clock,
            ClinicZonePort zones,
            RecordAuditEntryUseCase audit) {
        this.appointments = appointments;
        this.tokenGenerator = tokenGenerator;
        this.anonymizePatient = anonymizePatient;
        this.cancelReminder = cancelReminder;
        this.clock = clock;
        this.zones = zones;
        this.audit = audit;
    }

    @Override
    @Transactional
    public DeletePatientDataResult delete(String token) {
        Appointment anchor = load(token);
        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), zones.zone());
        List<Appointment> patientAppointments = appointments.findByPatientId(anchor.patientId());
        for (Appointment appointment : patientAppointments) {
            Appointment withoutTokens = appointment
                    .withTokenHash(null)
                    .withConfirmationTokenHash(null);
            if (isFutureActive(appointment, now)) {
                appointments.save(withoutTokens.cancel());
                cancelReminder.cancel(appointment.id());
            } else {
                appointments.save(withoutTokens);
            }
        }
        anonymizePatient.anonymize(anchor.patientId());
        audit.record(RecordAuditEntryCommand.patient(
                AuditAction.ELIMINAR_DATOS_PACIENTE,
                AuditTargetType.PACIENTE,
                String.valueOf(anchor.patientId())));
        return new DeletePatientDataResult(true);
    }

    private boolean isFutureActive(Appointment appointment, LocalDateTime now) {
        return appointment.occupiesSlot()
                && appointment.date().atTime(appointment.time()).isAfter(now);
    }

    private Appointment load(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new NotFoundException(APPOINTMENT_NOT_FOUND);
        }
        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), zones.zone());
        return appointments.findByTokenHash(tokenGenerator.hash(rawToken))
                .filter(appointment -> appointment.canBeManaged(now))
                .orElseThrow(() -> new NotFoundException(APPOINTMENT_NOT_FOUND));
    }
}
