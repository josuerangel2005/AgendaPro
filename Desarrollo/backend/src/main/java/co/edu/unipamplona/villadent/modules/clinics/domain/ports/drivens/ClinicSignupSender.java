package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

/** Delivers the confirmation link of a public clinic signup. */
public interface ClinicSignupSender {

    void sendConfirmation(
            Long clinicId,
            String recipientEmail,
            String adminName,
            String clinicName,
            String slug,
            String rawToken);
}
