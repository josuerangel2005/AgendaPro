package co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public interface PatientAppointmentsUseCase {

    List<PatientAppointmentSummary> listByPatientId(Long patientId);

    record PatientAppointmentSummary(
            Long id,
            String code,
            LocalDate date,
            LocalTime time,
            String status,
            Long dentistId,
            Long procedureId) {
    }
}
