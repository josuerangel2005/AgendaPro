package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

public record PlatformClinicSummary(
        Long id,
        String slug,
        String name,
        String shortName,
        String timeZone,
        String countryCode,
        boolean active,
        String customDomain,
        String deletedAt,
        String plan,
        String planExpiresOn) {
}
