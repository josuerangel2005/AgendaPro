package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

/**
 * Sends a fresh confirmation link. It answers the same whether the address has a pending
 * signup or not, so the call never reveals which clinics are waiting.
 */
public interface ResendClinicSignupUseCase {

    void resend(String email);
}
