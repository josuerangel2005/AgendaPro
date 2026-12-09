package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

/** Opens the confirmation link of a public clinic signup and activates the clinic. */
public interface ConfirmClinicSignupUseCase {

    /** @return the slug of the clinic that is now active and public. */
    String confirm(String token);
}
