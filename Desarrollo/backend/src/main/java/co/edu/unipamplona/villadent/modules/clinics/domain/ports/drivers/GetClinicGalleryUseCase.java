package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import java.util.List;

public interface GetClinicGalleryUseCase {

    List<ClinicGalleryImage> list(Long clinicId);
}
