package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicWhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicWhatsAppCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Round trip of the encrypted row under row level security: the token is stored
 * encrypted and only the port hands it back decrypted.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.reminders.scheduler.enabled=false"
})
class ClinicWhatsAppCredentialsIntegrationTest {

    private static final long CLINIC_ID = 1L;

    @Autowired
    private ClinicRepository clinics;

    @Autowired
    private GetClinicWhatsAppCredentialsUseCase credentials;

    @Autowired
    private CredentialCipher cipher;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void selectClinic() {
        TenantContext.set(CLINIC_ID);
        jdbcTemplate.update("DELETE FROM credenciales_whatsapp WHERE id_clinica = ?", CLINIC_ID);
        credentials.invalidate(CLINIC_ID);
    }

    @AfterEach
    void clear() {
        jdbcTemplate.update("DELETE FROM credenciales_whatsapp WHERE id_clinica = ?", CLINIC_ID);
        credentials.invalidate(CLINIC_ID);
        TenantContext.clear();
    }

    @Test
    @DisplayName("The credentials row is encrypted at rest and decrypted by the port")
    void storesEncryptedAndReadsDecrypted() {
        byte[] encrypted = cipher.encrypt(CLINIC_ID, "token-real");
        clinics.saveWhatsAppCredentials(CLINIC_ID, new WhatsAppCredentials(
                "1099" + UUID.randomUUID().toString().substring(0, 8),
                "573001234567", encrypted, "recordatorio", "verificacion", null, "es", true));

        assertThat(encrypted).isNotEqualTo("token-real".getBytes());
        ClinicWhatsAppCredentials stored = credentials.forClinic(CLINIC_ID).orElseThrow();
        assertThat(stored.token()).isEqualTo("token-real");
        assertThat(stored.reminderTemplate()).isEqualTo("recordatorio");
        assertThat(stored.verificationTemplate()).isEqualTo("verificacion");
        assertThat(stored.language()).isEqualTo("es");
        assertThat(stored.active()).isTrue();
    }
}
