package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicGalleryImageNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.RemoveClinicGalleryImageUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryRepository;
import org.springframework.transaction.annotation.Transactional;

public class RemoveClinicGalleryImageService implements RemoveClinicGalleryImageUseCase {

    private final ClinicGalleryRepository gallery;

    public RemoveClinicGalleryImageService(ClinicGalleryRepository gallery) {
        this.gallery = gallery;
    }

    @Override
    @Transactional
    public void remove(Long clinicId, long imageId) {
        gallery.findActiveById(clinicId, imageId)
                .orElseThrow(ClinicGalleryImageNotFoundException::new);
        gallery.deactivate(clinicId, imageId);
    }
}
