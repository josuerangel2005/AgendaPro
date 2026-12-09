package co.edu.unipamplona.villadent.modules.appointments.application;

import co.edu.unipamplona.villadent.modules.appointments.domain.model.Appointment;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.PatientAppointmentsUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;

public class PatientAppointmentsService implements PatientAppointmentsUseCase {

    private final AppointmentRepository appointments;

    public PatientAppointmentsService(AppointmentRepository appointments) {
        this.appointments = appointments;
    }

    @Override
    @Transactional(readOnly = true)
    public List<PatientAppointmentSummary> listByPatientId(Long patientId) {
        return appointments.findByPatientId(patientId).stream()
                .map(PatientAppointmentsService::toSummary)
                .toList();
    }

    private static PatientAppointmentSummary toSummary(Appointment appointment) {
        return new PatientAppointmentSummary(
                appointment.id(),
                appointment.code(),
                appointment.date(),
                appointment.time(),
                appointment.status().name(),
                appointment.dentistId(),
                appointment.procedureId());
    }
}
