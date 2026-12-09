package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

/**
 * Registration of a clinic from the public site: it creates the clinic and its first
 * administrator, inactive and pending until the confirmation link is opened.
 */
public interface SignupClinicUseCase {

    SignupResult signup(SignupCommand command);

    /** The public form: the hidden honeypot arrives empty from a real person. */
    record SignupCommand(
            String clinicName,
            String slug,
            String adminName,
            String email,
            String password,
            String website) {
    }

    /** The address that received the confirmation link. */
    record SignupResult(String email) {
    }
}
