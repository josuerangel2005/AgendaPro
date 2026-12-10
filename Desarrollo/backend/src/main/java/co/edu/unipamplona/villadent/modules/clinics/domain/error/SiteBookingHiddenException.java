package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The booking block cannot be hidden. */
public class SiteBookingHiddenException extends DomainException {

    public SiteBookingHiddenException() {
        super("SITE_BOOKING_HIDDEN", "El bloque de agendamiento no se puede ocultar.", 400);
    }
}
