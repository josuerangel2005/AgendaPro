package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

public class InvalidClinicGalleryAltException extends DomainException {

    public InvalidClinicGalleryAltException() {
        super(
                "INVALID_CLINIC_GALLERY_ALT",
                "La descripción de la foto no puede superar 160 caracteres.",
                400);
    }
}
