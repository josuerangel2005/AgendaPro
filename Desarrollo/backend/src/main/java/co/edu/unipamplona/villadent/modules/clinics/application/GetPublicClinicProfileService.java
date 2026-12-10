package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetPublicClinicProfileUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteRepository;

public class GetPublicClinicProfileService implements GetPublicClinicProfileUseCase {

    private final ClinicRepository clinics;
    private final ClinicGalleryRepository gallery;
    private final SiteRepository sites;

    public GetPublicClinicProfileService(
            ClinicRepository clinics, ClinicGalleryRepository gallery, SiteRepository sites) {
        this.clinics = clinics;
        this.gallery = gallery;
        this.sites = sites;
    }

    @Override
    public PublicClinicProfile getBySlug(String slug) {
        ClinicSlug requiredSlug = new ClinicSlug(slug);
        Clinic clinic = clinics.findBySlug(requiredSlug.value())
                .filter(Clinic::active)
                .orElseThrow(ClinicNotFoundException::new);
        return profileOf(clinic);
    }

    @Override
    public PublicClinicProfile getById(long clinicId) {
        Clinic clinic = clinics.findById(clinicId)
                .filter(Clinic::active)
                .orElseThrow(ClinicNotFoundException::new);
        return profileOf(clinic);
    }

    private PublicClinicProfile profileOf(Clinic clinic) {
        Long clinicId = clinic.id();
        return new PublicClinicProfile(
                clinic,
                clinics.findSchedule(clinicId),
                clinics.findBranding(clinicId),
                gallery.findActive(clinicId),
                clinics.findPrivacyPolicy(clinicId),
                sites.findPublishedOrDefault(clinicId));
    }
}
