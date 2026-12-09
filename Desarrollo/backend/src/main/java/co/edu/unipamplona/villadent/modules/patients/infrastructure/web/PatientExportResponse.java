package co.edu.unipamplona.villadent.modules.patients.infrastructure.web;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public record PatientExportResponse(
        PatientResponse patient,
        List<Appointment> appointments,
        List<Authorization> authorizations) {

    public record Appointment(
            Long id,
            String code,
            LocalDate date,
            @JsonFormat(pattern = "HH:mm") LocalTime time,
            String status,
            Long dentistId,
            Long procedureId) {
    }

    public record Authorization(Instant grantedAt, String policyVersion, boolean whatsapp) {
    }
}
