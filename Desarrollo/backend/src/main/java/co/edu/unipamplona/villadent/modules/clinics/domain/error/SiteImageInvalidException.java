package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** An image does not come from the editor upload flow. */
public class SiteImageInvalidException extends DomainException {

    public SiteImageInvalidException() {
        super("SITE_IMAGE_INVALID", "La imagen debe subirse desde el editor.", 400);
    }
}
