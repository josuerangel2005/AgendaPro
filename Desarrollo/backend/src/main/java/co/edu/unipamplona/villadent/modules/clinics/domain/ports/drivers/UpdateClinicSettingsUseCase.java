package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import java.time.LocalTime;
import java.util.List;

public interface UpdateClinicSettingsUseCase {

    GetClinicSettingsUseCase.ClinicSettingsView update(long clinicId, UpdateClinicSettingsCommand command);

    record UpdateClinicSettingsCommand(
            String name,
            String shortName,
            String address,
            String phone,
            String whatsapp,
            String timeZone,
            String countryCode,
            List<DayCommand> schedule,
            BrandingCommand branding,
            String privacyPolicy,
            TimeCommand reminderTimes) {
    }

    record DayCommand(int dayOfWeek, List<ShiftCommand> shifts) {
    }

    record ShiftCommand(String name, LocalTime start, LocalTime end) {
    }

    record BrandingCommand(
            String logoUrl,
            String primaryColor,
            String accentColor,
            String siteDescription) {
    }

    record TimeCommand(LocalTime dayBefore, LocalTime sameDay) {
    }
}
