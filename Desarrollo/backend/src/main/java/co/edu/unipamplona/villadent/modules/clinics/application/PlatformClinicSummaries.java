package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PlatformClinicSummary;

final class PlatformClinicSummaries {

    private PlatformClinicSummaries() {
    }

    static PlatformClinicSummary of(Clinic clinic, String customDomain) {
        return new PlatformClinicSummary(
                clinic.id(),
                clinic.slug().value(),
                clinic.name(),
                clinic.shortName(),
                clinic.timeZone(),
                clinic.countryCode(),
                clinic.active(),
                customDomain,
                clinic.deletedAt() == null ? null : clinic.deletedAt().toString(),
                clinic.plan().name(),
                clinic.planExpiresOn() == null ? null : clinic.planExpiresOn().toString());
    }
}
