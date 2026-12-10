package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** A link points to a block that does not exist or to an unsupported URL. */
public class SiteTargetInvalidException extends DomainException {

    public SiteTargetInvalidException() {
        super(
                "SITE_TARGET_INVALID",
                "Un enlace apunta a una sección que no existe o a una dirección no válida.",
                400);
    }
}
