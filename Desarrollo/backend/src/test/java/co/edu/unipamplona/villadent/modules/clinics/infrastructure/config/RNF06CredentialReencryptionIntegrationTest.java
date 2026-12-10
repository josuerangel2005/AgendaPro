package co.edu.unipamplona.villadent.modules.clinics.infrastructure.config;

import static org.assertj.core.api.Assertions.assertThat;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * CP-RNF06-02: the re-encryption command rewrites every legacy (pre-binding) row into
 * the current format with the current key and clinic binding, and a second run changes
 * nothing. Rows are written through the owner connection and rewritten through the
 * platform pool, exactly like production.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
class RNF06CredentialReencryptionIntegrationTest {

    private static final String WHATSAPP_TOKEN = "token-legado-de-whatsapp";
    private static final String MAILBOX_PASSWORD = "clave-legada-del-buzon";

    @Autowired
    private CredentialReencryptionCommand command;

    @Autowired
    private CredentialCipher cipher;

    @Autowired
    @Qualifier("fixtureJdbcTemplate")
    private JdbcTemplate ownerJdbc;

    @Value("${app.credentials-key:}")
    private String credentialsKey;

    @Test
    @DisplayName("CP-RNF06-02: the re-encryption converts legacy rows and is idempotent")
    void reencryptsLegacyRowsAndIsIdempotent() throws Exception {
        long clinicId = TenantTestSupport.createClinic(
                ownerJdbc, "reencrypt-" + UUID.randomUUID(), "Clinica re-cifrado", true);
        insertLegacyCredentials(clinicId);

        CredentialReencryptionCommand.ReencryptionSummary first = command.reencryptAll();

        assertThat(first.failed()).isZero();
        assertThat(first.reencrypted()).isGreaterThanOrEqualTo(2);
        assertWhatsAppIsCurrentAndReadable(clinicId);
        assertMailboxIsCurrentAndReadable(clinicId);

        CredentialReencryptionCommand.ReencryptionSummary second = command.reencryptAll();

        assertThat(second.failed()).isZero();
        assertThat(second.reencrypted())
                .as("every row is already in the current format and key")
                .isZero();
    }

    private void insertLegacyCredentials(long clinicId) throws Exception {
        ownerJdbc.update("""
                INSERT INTO credenciales_whatsapp
                    (id_clinica, phone_number_id, numero_negocio, token_cifrado,
                     plantilla_recordatorio, idioma_plantilla, activo)
                VALUES (?, ?, '573000000000', ?, 'recordatorio_cita', 'es', TRUE)
                """, clinicId, "pnid-" + UUID.randomUUID().toString().substring(0, 20),
                legacyEncrypt(WHATSAPP_TOKEN));
        ownerJdbc.update("""
                INSERT INTO credenciales_correo
                    (id_clinica, host, puerto, usuario, secreto_cifrado, remitente, activo)
                VALUES (?, 'smtp.villadent.test', 587, 'clinica@villadent.test', ?,
                        'citas@villadent.test', TRUE)
                """, clinicId, legacyEncrypt(MAILBOX_PASSWORD));
    }

    private void assertWhatsAppIsCurrentAndReadable(long clinicId) {
        byte[] stored = ownerJdbc.queryForObject(
                "SELECT token_cifrado FROM credenciales_whatsapp WHERE id_clinica = ?",
                byte[].class, clinicId);
        assertThat(cipher.isCurrent(clinicId, stored)).isTrue();
        assertThat(cipher.decrypt(clinicId, stored)).isEqualTo(WHATSAPP_TOKEN);
    }

    private void assertMailboxIsCurrentAndReadable(long clinicId) {
        byte[] stored = ownerJdbc.queryForObject(
                "SELECT secreto_cifrado FROM credenciales_correo WHERE id_clinica = ?",
                byte[].class, clinicId);
        assertThat(cipher.isCurrent(clinicId, stored)).isTrue();
        assertThat(cipher.decrypt(clinicId, stored)).isEqualTo(MAILBOX_PASSWORD);
    }

    /**
     * The format written before CP-RNF06: iv(12) + ciphertext+tag, no magic prefix and
     * no associated data.
     */
    private byte[] legacyEncrypt(String plaintext) throws Exception {
        byte[] iv = new byte[12];
        new SecureRandom().nextBytes(iv);
        SecretKeySpec key = new SecretKeySpec(
                MessageDigest.getInstance("SHA-256")
                        .digest(credentialsKey.getBytes(StandardCharsets.UTF_8)),
                "AES");
        Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
        aes.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
        byte[] blocked = aes.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
        return ByteBuffer.allocate(iv.length + blocked.length).put(iv).put(blocked).array();
    }
}
