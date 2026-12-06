package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalTime;
import java.util.List;

public record UpdateClinicSettingsRequest(
        @NotBlank(message = "El nombre de la clínica es obligatorio.")
        @Size(max = 150, message = "El nombre de la clínica no puede superar 150 caracteres.")
        String name,
        @NotBlank(message = "El nombre corto de la clínica es obligatorio.")
        @Size(max = 60, message = "El nombre corto no puede superar 60 caracteres.")
        String shortName,
        @Size(max = 255, message = "La dirección no puede superar 255 caracteres.")
        String address,
        @Size(max = 20, message = "El teléfono no puede superar 20 caracteres.")
        String phone,
        @Size(max = 40, message = "El WhatsApp no puede superar 40 caracteres.")
        String whatsapp,
        @NotBlank(message = "La zona horaria de la clínica es obligatoria.")
        String timeZone,
        @NotBlank(message = "El código de país de la clínica es obligatorio.")
        @Size(max = 4, message = "El código de país no es válido.")
        String countryCode,
        @NotNull(message = "El horario de la clínica es obligatorio.")
        @Valid
        List<ScheduleDayRequest> schedule,
        @Valid
        BrandingRequest branding,
        String privacyPolicy,
        @NotNull(message = "Las horas de los recordatorios son obligatorias.")
        @Valid
        ReminderTimesRequest reminderTimes) {

    public record ScheduleDayRequest(
            @NotNull(message = "El día de la semana es obligatorio.")
            @Min(value = 1, message = "El día de la semana debe estar entre 1 y 7.")
            @Max(value = 7, message = "El día de la semana debe estar entre 1 y 7.")
            Integer dayOfWeek,
            @Valid
            List<ShiftRequest> shifts) {
    }

    public record ShiftRequest(
            @NotBlank(message = "El nombre del turno es obligatorio.")
            @Size(max = 30, message = "El nombre del turno no puede superar 30 caracteres.")
            String name,
            @NotNull(message = "La hora de inicio es obligatoria.")
            LocalTime start,
            @NotNull(message = "La hora de fin es obligatoria.")
            LocalTime end) {
    }

    public record BrandingRequest(
            @Size(max = 500, message = "El logo no puede superar 500 caracteres.")
            String logoUrl,
            @Size(max = 7, message = "El color primario debe tener el formato #RRGGBB.")
            String primaryColor,
            @Size(max = 7, message = "El color de acento debe tener el formato #RRGGBB.")
            String accentColor,
            @Size(max = 300, message = "La descripción del sitio no puede superar 300 caracteres.")
            String siteDescription) {
    }

    public record ReminderTimesRequest(
            @NotNull(message = "La hora del recordatorio del día anterior es obligatoria.")
            LocalTime dayBefore,
            @NotNull(message = "La hora del recordatorio del mismo día es obligatoria.")
            LocalTime sameDay) {
    }
}
