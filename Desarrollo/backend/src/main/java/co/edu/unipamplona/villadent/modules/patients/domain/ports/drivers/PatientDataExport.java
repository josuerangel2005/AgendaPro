package co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public record PatientDataExport(
        PatientResult patient,
        List<AppointmentData> appointments,
        List<AuthorizationData> authorizations) {

    public record AppointmentData(
            Long id,
            String code,
            LocalDate date,
            LocalTime time,
            String status,
            Long dentistId,
            Long procedureId) {
    }

    public record AuthorizationData(Instant grantedAt, String policyVersion, boolean whatsapp) {
    }
}
