package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The document is structurally invalid and has no specific rule to blame. */
public class SiteContentInvalidException extends DomainException {

    public SiteContentInvalidException() {
        super("SITE_CONTENT_INVALID", "La página no es válida.", 400);
    }
}
