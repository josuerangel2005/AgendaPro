package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicGalleryUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryRepository;
import java.util.List;

public class GetClinicGalleryService implements GetClinicGalleryUseCase {

    private final ClinicGalleryRepository gallery;

    public GetClinicGalleryService(ClinicGalleryRepository gallery) {
        this.gallery = gallery;
    }

    @Override
    public List<ClinicGalleryImage> list(Long clinicId) {
        return gallery.findActive(clinicId);
    }
}
