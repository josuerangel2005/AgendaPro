package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The address of the first administrator already belongs to an account. */
public class SignupEmailTakenException extends DomainException {

    public static final String MESSAGE = "Ese correo ya tiene una cuenta.";

    public SignupEmailTakenException() {
        super("SIGNUP_EMAIL_TAKEN", MESSAGE, 409);
    }
}
