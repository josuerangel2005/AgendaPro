package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/**
 * The slug belongs to another clinic, including a clinic that was deleted: its tombstone
 * keeps the address reserved.
 */
public class SignupSlugTakenException extends DomainException {

    public static final String MESSAGE = "Ese enlace ya está en uso.";

    public SignupSlugTakenException() {
        super("SIGNUP_SLUG_TAKEN", MESSAGE, 409);
    }
}
