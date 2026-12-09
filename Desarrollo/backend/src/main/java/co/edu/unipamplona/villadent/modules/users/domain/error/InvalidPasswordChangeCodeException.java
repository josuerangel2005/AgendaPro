package co.edu.unipamplona.villadent.modules.users.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The email code is missing, already used, expired or simply wrong. */
public class InvalidPasswordChangeCodeException extends DomainException {

    public static final String CODE = "INVALID_PASSWORD_CHANGE_CODE";
    public static final String MESSAGE = "El código no es correcto o venció. Solicita uno nuevo.";

    public InvalidPasswordChangeCodeException() {
        super(CODE, MESSAGE, 400);
    }
}
