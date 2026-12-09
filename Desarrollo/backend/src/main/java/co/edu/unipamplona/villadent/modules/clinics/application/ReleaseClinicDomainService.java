package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PlatformClinicSummary;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ReleaseClinicDomainUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import co.edu.unipamplona.villadent.shared.error.ConflictException;
import java.util.Locale;

/**
 * S3: releasing a domain is an explicit platform operation. The row is kept as
 * history, and the release only applies to the claim the clinic holds now, so a
 * stale request cannot free a domain that already belongs to another clinic.
 */
public class ReleaseClinicDomainService implements ReleaseClinicDomainUseCase {

    private final PlatformClinicRepository clinics;

    public ReleaseClinicDomainService(PlatformClinicRepository clinics) {
        this.clinics = clinics;
    }

    @Override
    public PlatformClinicSummary release(long clinicId, String domain, long releasedBy) {
        clinics.findById(clinicId)
                .orElseThrow(ClinicNotFoundException::new);
        if (!clinics.releaseDomain(clinicId, normalizeDomain(domain), releasedBy)) {
            throw new ConflictException(
                    "CLINIC_DOMAIN_NOT_HELD", "Ese dominio no está asignado a la clínica.");
        }
        Clinic updated = clinics.findById(clinicId)
                .orElseThrow(ClinicNotFoundException::new);
        return PlatformClinicSummaries.of(
                updated, clinics.findVerifiedDomain(clinicId).orElse(null));
    }

    private String normalizeDomain(String domain) {
        String normalized = domain == null ? "" : domain.trim().toLowerCase(Locale.ROOT);
        while (normalized.endsWith(".")) {
            normalized = normalized.substring(0, normalized.length() - 1);
        }
        return normalized;
    }
}
