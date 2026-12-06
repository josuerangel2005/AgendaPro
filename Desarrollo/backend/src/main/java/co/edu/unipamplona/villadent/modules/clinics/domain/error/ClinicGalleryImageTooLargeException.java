package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

public class ClinicGalleryImageTooLargeException extends DomainException {

    public ClinicGalleryImageTooLargeException() {
        super("CLINIC_GALLERY_IMAGE_TOO_LARGE", "La imagen no puede superar 5 MB.", 400);
    }
}
