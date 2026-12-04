package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;

public interface AddClinicGalleryImageUseCase {

    ClinicGalleryImage add(Long clinicId, byte[] bytes, String alt);
}
