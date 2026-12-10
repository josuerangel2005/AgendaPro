package co.edu.unipamplona.villadent.modules.users;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.EmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicEmailCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Gives a clinic a real SMTP mailbox (or takes it away) in the integration suite, so the
 * account creation rule can be exercised on both sides of the decision. The credentials
 * are the same row the platform screen writes, encrypted with the test cipher, and the
 * cache of the clinic is invalidated so the next read sees the change.
 */
public final class ClinicMailboxFixture {

    public static final long CLINIC_ID = 1L;

    private ClinicMailboxFixture() {
    }

    public static void store(
            ClinicRepository clinics,
            CredentialCipher cipher,
            GetClinicEmailCredentialsUseCase credentials,
            boolean active) {
        clinics.saveEmailCredentials(CLINIC_ID, new EmailCredentials(
                "smtp.villadent.test",
                587,
                "clinica@villadent.test",
                cipher.encrypt(CLINIC_ID, "clave-de-aplicacion"),
                "citas@villadent.test",
                "Villadent",
                active));
        credentials.invalidate(CLINIC_ID);
    }

    public static void remove(JdbcTemplate db, GetClinicEmailCredentialsUseCase credentials) {
        db.update("DELETE FROM credenciales_correo WHERE id_clinica = ?", CLINIC_ID);
        credentials.invalidate(CLINIC_ID);
    }
}
