package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** A text, list or count exceeds the limits of the site document. */
public class SiteLimitExceededException extends DomainException {

    public SiteLimitExceededException() {
        super(
                "SITE_LIMIT_EXCEEDED",
                "Revisa los campos marcados: hay textos demasiado largos o listas con demasiados elementos.",
                400);
    }
}
