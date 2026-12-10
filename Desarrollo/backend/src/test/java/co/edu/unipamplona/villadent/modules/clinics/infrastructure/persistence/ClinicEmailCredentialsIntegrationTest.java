package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicEmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.EmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicEmailCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * S4: round trip of the SMTP credentials under row level security. The application
 * password is stored encrypted and only the port hands it back decrypted, so no
 * reader of the table ever sees the application password in clear text.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.reminders.scheduler.enabled=false"
})
class ClinicEmailCredentialsIntegrationTest {

    private static final long CLINIC_ID = 1L;
    private static final String SECRET = "clave-de-aplicacion-de-la-clinica";

    @Autowired
    private ClinicRepository clinics;

    @Autowired
    private GetClinicEmailCredentialsUseCase credentials;

    @Autowired
    private CredentialCipher cipher;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void selectClinic() {
        TenantContext.set(CLINIC_ID);
        jdbcTemplate.update("DELETE FROM credenciales_correo WHERE id_clinica = ?", CLINIC_ID);
        credentials.invalidate(CLINIC_ID);
    }

    @AfterEach
    void clear() {
        jdbcTemplate.update("DELETE FROM credenciales_correo WHERE id_clinica = ?", CLINIC_ID);
        credentials.invalidate(CLINIC_ID);
        TenantContext.clear();
    }

    @Test
    @DisplayName("The email credentials row is encrypted at rest and decrypted by the port")
    void storesEncryptedAndReadsDecrypted() {
        clinics.saveEmailCredentials(CLINIC_ID, stored(SECRET, true));

        byte[] row = jdbcTemplate.queryForObject(
                "SELECT secreto_cifrado FROM credenciales_correo WHERE id_clinica = ?",
                byte[].class, CLINIC_ID);
        assertThat(row).as("the column holds the ciphertext").isNotEqualTo(SECRET.getBytes(UTF_8));
        assertThat(new String(row, UTF_8)).doesNotContain(SECRET);

        ClinicEmailCredentials read = credentials.forClinic(CLINIC_ID).orElseThrow();
        assertThat(read.host()).isEqualTo("smtp.villadent.test");
        assertThat(read.port()).isEqualTo(587);
        assertThat(read.user()).isEqualTo("clinica@villadent.test");
        assertThat(read.secret()).isEqualTo(SECRET);
        assertThat(read.sender()).isEqualTo("citas@villadent.test");
        assertThat(read.senderName()).isEqualTo("Villadent");
        assertThat(read.active()).isTrue();
    }

    @Test
    @DisplayName("A row the platform turned off is never delivered, not even decrypted")
    void inactiveCredentialsAreNotDelivered() {
        clinics.saveEmailCredentials(CLINIC_ID, stored(SECRET, false));

        assertThat(credentials.forClinic(CLINIC_ID)).isEmpty();
    }

    private EmailCredentials stored(String secret, boolean active) {
        return new EmailCredentials(
                "smtp.villadent.test", 587, "clinica@villadent.test",
                cipher.encrypt(CLINIC_ID, secret), "citas@villadent.test", "Villadent", active);
    }
}
