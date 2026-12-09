package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.FindClinicBySlugUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import java.util.Optional;

public class FindClinicBySlugService implements FindClinicBySlugUseCase {

    private final ClinicRepository clinics;
    private final PlatformClinicRepository platformClinics;

    public FindClinicBySlugService(
            ClinicRepository clinics, PlatformClinicRepository platformClinics) {
        this.clinics = clinics;
        this.platformClinics = platformClinics;
    }

    @Override
    public Optional<Clinic> findBySlug(String slug) {
        return clinics.findBySlug(new ClinicSlug(slug).value());
    }

    @Override
    public Optional<Clinic> findByDomain(String domain) {
        return clinics.findByDomain(domain);
    }

    @Override
    public Optional<Clinic> findById(Long id) {
        return clinics.findById(id);
    }

    @Override
    public boolean isRegisteredDomain(String domain) {
        return domain != null && !domain.isBlank() && clinics.isRegisteredDomain(domain);
    }

    @Override
    public boolean isPendingSignup(Long clinicId) {
        return clinicId != null && platformClinics.isPendingSignup(clinicId);
    }
}
