package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The confirmation link of a signup expired or was already used. */
public class SignupTokenInvalidException extends DomainException {

    public static final String MESSAGE = "El enlace de confirmación venció o ya fue usado.";

    public SignupTokenInvalidException() {
        super("SIGNUP_TOKEN_INVALID", MESSAGE, 410);
    }
}
