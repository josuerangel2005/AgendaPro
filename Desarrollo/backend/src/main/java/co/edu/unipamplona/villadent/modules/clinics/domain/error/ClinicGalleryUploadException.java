package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

public class ClinicGalleryUploadException extends DomainException {

    public ClinicGalleryUploadException(Throwable cause) {
        super("CLINIC_GALLERY_UPLOAD_FAILED", "No pudimos subir la imagen. Intenta de nuevo.", 502, cause);
    }
}
