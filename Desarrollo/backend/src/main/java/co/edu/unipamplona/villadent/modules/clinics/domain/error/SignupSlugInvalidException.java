package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The slug of a signup does not satisfy the public address rule. */
public class SignupSlugInvalidException extends DomainException {

    public static final String MESSAGE =
            "El enlace solo puede tener letras minúsculas, números y guiones (3 a 40 caracteres).";

    public SignupSlugInvalidException() {
        super("SIGNUP_SLUG_INVALID", MESSAGE, 400);
    }
}
