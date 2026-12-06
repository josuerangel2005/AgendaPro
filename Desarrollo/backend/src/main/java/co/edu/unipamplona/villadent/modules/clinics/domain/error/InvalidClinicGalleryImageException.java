package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The uploaded file is not a JPEG, a PNG or a WebP, whatever its name says. */
public class InvalidClinicGalleryImageException extends DomainException {

    public InvalidClinicGalleryImageException() {
        super("INVALID_CLINIC_GALLERY_IMAGE", "La imagen debe ser JPG, PNG o WebP.", 400);
    }
}
