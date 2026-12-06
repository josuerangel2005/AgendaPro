package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

public class ClinicGalleryImageNotFoundException extends DomainException {

    public ClinicGalleryImageNotFoundException() {
        super("CLINIC_GALLERY_IMAGE_NOT_FOUND", "No encontramos esa foto de la galería.", 404);
    }
}
