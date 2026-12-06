package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The carousel already holds the eight photos a clinic may publish. */
public class ClinicGalleryLimitReachedException extends DomainException {

    public ClinicGalleryLimitReachedException() {
        super("CLINIC_GALLERY_LIMIT_REACHED", "La galería admite hasta 8 fotos.", 409);
    }
}
