package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicSettingsException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicBranding;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicDaySchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSettings;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicShift;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ReminderTimes;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicSettingsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicSettingsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import java.time.DateTimeException;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;

/**
 * Validates and stores the public profile of one clinic. The slug and the
 * appointment prefix are not editable here, and replacing the schedule never
 * touches the appointments already booked.
 */
public class UpdateClinicSettingsService implements UpdateClinicSettingsUseCase {

    private static final String COLOR = "^#[0-9a-fA-F]{6}$";
    private static final String LOGO_MESSAGE = "El logo debe ser una URL https o una ruta del sitio.";

    private final ClinicRepository clinics;
    private final GetClinicSettingsUseCase settings;

    public UpdateClinicSettingsService(ClinicRepository clinics, GetClinicSettingsUseCase settings) {
        this.clinics = clinics;
        this.settings = settings;
    }

    @Override
    @Transactional
    public GetClinicSettingsUseCase.ClinicSettingsView update(
            long clinicId, UpdateClinicSettingsCommand command) {
        clinics.saveSettings(clinicId, validate(clinicId, command));
        return settings.get(clinicId);
    }

    private ClinicSettings validate(long clinicId, UpdateClinicSettingsCommand command) {
        if (command == null) {
            throw invalid("La solicitud no es válida.");
        }
        String name = requireText(command.name(), "El nombre de la clínica es obligatorio.", 150);
        String shortName = requireText(command.shortName(), "El nombre corto de la clínica es obligatorio.", 60);
        String address = optionalText(command.address(), "La dirección no puede superar 255 caracteres.", 255);
        String phone = optionalText(command.phone(), "El teléfono no puede superar 20 caracteres.", 20);
        String whatsapp = optionalText(
                command.whatsapp(), "El WhatsApp no puede superar 20 caracteres.", 20);
        String timeZone = requireZone(command.timeZone());
        String countryCode = requireCountry(command.countryCode());
        ClinicSchedule schedule = buildSchedule(command.schedule());
        ClinicBranding branding = buildBranding(clinicId, command.branding());
        String privacyPolicy = optionalText(
                command.privacyPolicy(),
                "La política de privacidad no puede superar 20000 caracteres.",
                20000);
        ReminderTimes reminderTimes = buildReminderTimes(command.reminderTimes());
        return new ClinicSettings(name, shortName, address, phone, whatsapp, timeZone, countryCode,
                schedule, branding, privacyPolicy, reminderTimes);
    }

    private ClinicSchedule buildSchedule(List<DayCommand> days) {
        if (days == null) {
            throw invalid("El horario de la clínica es obligatorio.");
        }
        List<ClinicDaySchedule> schedule = new ArrayList<>();
        for (DayCommand day : days) {
            if (day == null) {
                throw invalid("El día del horario no es válido.");
            }
            List<ClinicShift> shifts = new ArrayList<>();
            if (day.shifts() != null) {
                for (ShiftCommand shift : day.shifts()) {
                    shifts.add(newShift(shift));
                }
            }
            try {
                schedule.add(new ClinicDaySchedule(day.dayOfWeek(), shifts));
            } catch (IllegalArgumentException exception) {
                throw invalid(exception.getMessage());
            }
            ensureNoOverlap(day.dayOfWeek(), shifts);
        }
        try {
            return new ClinicSchedule(schedule);
        } catch (IllegalArgumentException exception) {
            throw invalid(exception.getMessage());
        }
    }

    private ClinicShift newShift(ShiftCommand shift) {
        if (shift == null) {
            throw invalid("El turno no es válido.");
        }
        try {
            return new ClinicShift(shift.name(), shift.start(), shift.end());
        } catch (IllegalArgumentException exception) {
            throw invalid(exception.getMessage());
        }
    }

    private void ensureNoOverlap(int dayOfWeek, List<ClinicShift> shifts) {
        List<ClinicShift> ordered = shifts.stream()
                .sorted(Comparator.comparing(ClinicShift::start))
                .toList();
        for (int index = 1; index < ordered.size(); index++) {
            if (ordered.get(index).start().isBefore(ordered.get(index - 1).end())) {
                throw invalid("Los turnos de un mismo día no pueden superponerse.");
            }
        }
    }

    private ClinicBranding buildBranding(long clinicId, BrandingCommand branding) {
        String favicon = storedFavicon(clinicId);
        if (branding == null) {
            return new ClinicBranding(null, null, null, null, favicon);
        }
        String color = optionalText(
                branding.primaryColor(), "El color primario no puede superar 7 caracteres.", 7);
        if (color != null && !color.matches(COLOR)) {
            throw invalid("El color primario debe tener el formato #RRGGBB.");
        }
        String accent = optionalText(
                branding.accentColor(), "El color de acento no puede superar 7 caracteres.", 7);
        if (accent != null && !accent.matches(COLOR)) {
            throw invalid("El color de acento debe tener el formato #RRGGBB.");
        }
        return new ClinicBranding(
                logoUrl(branding.logoUrl(), "El logo no puede superar 500 caracteres."),
                color,
                accent,
                optionalText(branding.siteDescription(),
                        "La descripción del sitio no puede superar 300 caracteres.", 300),
                favicon);
    }

    /**
     * The settings payload replaces the whole brand and the favicon is not part of it:
     * it is only set through its own upload endpoint. Reading the stored one back is
     * what keeps saving the settings from erasing the tab icon.
     */
    private String storedFavicon(long clinicId) {
        return clinics.findBranding(clinicId).faviconUrl();
    }

    private String logoUrl(String value, String maxMessage) {
        // Control characters are rejected on the raw input: trimming would drop the
        // leading or trailing ones and a browser could still resolve the rest as external.
        if (containsControlCharacter(value)) {
            throw invalid(LOGO_MESSAGE);
        }
        String logo = optionalText(value, maxMessage, 500);
        boolean siteRelative = logo != null
                && logo.startsWith("/")
                && !logo.startsWith("//")
                && !logo.startsWith("/\\");
        if (logo != null && !logo.startsWith("https://") && !siteRelative) {
            throw invalid(LOGO_MESSAGE);
        }
        return logo;
    }

    private static boolean containsControlCharacter(String value) {
        return value != null && value.chars().anyMatch(Character::isISOControl);
    }

    private ReminderTimes buildReminderTimes(TimeCommand times) {
        if (times == null || times.dayBefore() == null || times.sameDay() == null) {
            throw invalid("Las horas de los recordatorios son obligatorias.");
        }
        return new ReminderTimes(times.dayBefore(), times.sameDay());
    }

    private String requireZone(String timeZone) {
        String value = requireText(timeZone, "La zona horaria de la clínica es obligatoria.", 64);
        try {
            ZoneId.of(value);
        } catch (DateTimeException exception) {
            throw invalid("La zona horaria no es válida.");
        }
        return value;
    }

    private String requireCountry(String countryCode) {
        String value = requireText(countryCode, "El código de país de la clínica es obligatorio.", 4);
        if (!value.matches("^\\+?\\d{1,4}$")) {
            throw invalid("El código de país no es válido.");
        }
        return value;
    }

    private String requireText(String value, String message, int maxLength) {
        if (value == null || value.isBlank()) {
            throw invalid(message);
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw invalid(message);
        }
        return trimmed;
    }

    private String optionalText(String value, String message, int maxLength) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw invalid(message);
        }
        return trimmed;
    }

    private static InvalidClinicSettingsException invalid(String detail) {
        return new InvalidClinicSettingsException(detail);
    }
}
