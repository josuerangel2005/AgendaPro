package co.edu.unipamplona.villadent.modules.users.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/**
 * The password is right, but the account belongs to a clinic registered from the public
 * site whose email was never confirmed. It differs from {@link EmailNotVerifiedException}
 * because the way out is the confirmation link of the signup, not the staff verification.
 */
public class ClinicSignupPendingException extends DomainException {

    public static final String MESSAGE = "Confirma tu correo para activar la cuenta.";

    public ClinicSignupPendingException() {
        super("CLINIC_SIGNUP_PENDING", MESSAGE, 403);
    }
}
