package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The order asked for does not describe exactly the photos the clinic has active. */
public class InvalidClinicGalleryOrderException extends DomainException {

    public InvalidClinicGalleryOrderException() {
        super(
                "INVALID_CLINIC_GALLERY_ORDER",
                "El orden de las fotos no coincide con la galería.",
                400);
    }
}
