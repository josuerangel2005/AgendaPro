package co.edu.unipamplona.villadent.modules.users.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** Too many password-change codes were requested for the same account in one hour. */
public class PasswordChangeCodeRateLimitedException extends DomainException {

    public static final String CODE = "PASSWORD_CHANGE_CODE_RATE_LIMITED";
    public static final String MESSAGE = "Espera unos minutos antes de pedir otro código.";

    public PasswordChangeCodeRateLimitedException() {
        super(CODE, MESSAGE, 429);
    }
}
