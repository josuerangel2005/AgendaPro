package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The page must keep exactly one visible booking block. */
public class SiteBookingRequiredException extends DomainException {

    public SiteBookingRequiredException() {
        super("SITE_BOOKING_REQUIRED", "La página debe incluir un bloque de agendamiento.", 400);
    }
}
