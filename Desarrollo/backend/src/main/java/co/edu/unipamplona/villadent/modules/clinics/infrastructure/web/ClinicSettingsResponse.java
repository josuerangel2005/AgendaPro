package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import java.util.List;

/** The staff settings screen: the public profile plus the reminder times. */
public record ClinicSettingsResponse(
        String slug,
        String name,
        String shortName,
        String address,
        String phone,
        String whatsapp,
        String timeZone,
        String countryCode,
        List<ScheduleDayResponse> schedule,
        BrandingResponse branding,
        List<GalleryImageResponse> gallery,
        String privacyPolicy,
        ReminderTimesResponse reminderTimes) {
}
