package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The address of the first administrator is not a valid email. */
public class SignupEmailInvalidException extends DomainException {

    public static final String MESSAGE = "El correo no es válido.";

    public SignupEmailInvalidException() {
        super("SIGNUP_EMAIL_INVALID", MESSAGE, 400);
    }
}
