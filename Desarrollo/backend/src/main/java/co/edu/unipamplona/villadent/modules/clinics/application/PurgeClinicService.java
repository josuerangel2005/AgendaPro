package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicSlugMismatchException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PurgeClinicUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicImagePurger;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import co.edu.unipamplona.villadent.shared.error.ConflictException;
import java.time.Clock;

/**
 * Deletes every row of a suspended clinic, leaving only the tombstone that keeps its slug
 * reserved, and then asks the image provider to delete the clinic's photos.
 *
 * <p>The database purge is atomic: it runs in one transaction on the platform pool. The
 * provider deletion runs afterwards and is best effort; a provider failure is logged
 * without personal data and never rolls the purge back, so a clinic is never left half
 * deleted in the database because Cloudinary was unavailable.
 */
public class PurgeClinicService implements PurgeClinicUseCase {

    private final PlatformClinicRepository clinics;
    private final ClinicImagePurger imagePurger;
    private final Clock clock;

    public PurgeClinicService(
            PlatformClinicRepository clinics,
            ClinicImagePurger imagePurger,
            Clock clock) {
        this.clinics = clinics;
        this.imagePurger = imagePurger;
        this.clock = clock;
    }

    @Override
    public void purge(long clinicId, String confirmSlug) {
        Clinic clinic = clinics.findById(clinicId).orElseThrow(ClinicNotFoundException::new);
        if (clinic.deletedAt() != null) {
            throw new ClinicNotFoundException();
        }
        if (clinic.active()) {
            throw new ConflictException("CLINIC_ACTIVE", "Suspende la clínica antes de eliminarla.");
        }
        if (confirmSlug == null || !confirmSlug.equals(clinic.slug().value())) {
            throw new ClinicSlugMismatchException();
        }
        PlatformClinicRepository.ClinicImageAssets assets = clinics.findImageAssets(clinicId);
        clinics.purgeClinic(clinicId, clock.instant());
        imagePurger.purge(
                assets.galleryPublicIds(),
                assets.assistantPublicIds(),
                assets.dentistPublicIds());
    }
}
