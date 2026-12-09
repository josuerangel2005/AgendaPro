package co.edu.unipamplona.villadent.modules.appointments.infrastructure.web;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.LocalTime;

public record PublicBookAppointmentRequest(
        @NotBlank(message = "El nombre completo es obligatorio.")
        String patientName,
        @NotBlank(message = "El número de celular es obligatorio.")
        String patientPhone,
        @NotNull(message = "El odontólogo es obligatorio.")
        Long dentistId,
        @NotNull(message = "El procedimiento es obligatorio.")
        Long procedureId,
        @NotNull(message = "La fecha es obligatoria.")
        LocalDate date,
        @NotNull(message = "La hora es obligatoria.")
        LocalTime time,
        // Not validated here on purpose: the service reports a missing, unknown,
        // expired or reused token as PHONE_NOT_VERIFIED.
        String verificationToken,
        // Boxed on purpose: a missing field reaches Jackson as null, which a primitive
        // cannot hold. The mapper turns null into false and the service rejects the booking.
        Boolean dataConsent) {
}
