package co.edu.unipamplona.villadent.modules.clinics.infrastructure.config;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.security.UnconfiguredCredentialCipher;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Rewrites every stored secret into the current ciphertext format, bound to the
 * clinic that owns it and encrypted with the current {@code APP_CREDENTIALS_KEY}.
 *
 * <p>It exists for key rotation (CP-RNF06-02). Deploy the new key as
 * {@code APP_CREDENTIALS_KEY} and the retired one as
 * {@code APP_CREDENTIALS_KEY_PREVIOUS}; the readers keep working because the cipher
 * falls back to the previous key. Then run this command with
 * {@code --app.credentials.reencrypt=true}; rows that already carry the current
 * format and key are skipped, so running it again changes nothing (idempotent).
 *
 * <p>It reads and writes through the platform pool because row level security would
 * otherwise hide every clinic but the current one; the clinic id of each row is the
 * associated data the cipher is bound to. Only counts are logged, never a plaintext
 * or a ciphertext.
 */
@Component
public class CredentialReencryptionCommand {

    private static final Logger LOG = LoggerFactory.getLogger(CredentialReencryptionCommand.class);

    private final JdbcTemplate platformJdbc;
    private final CredentialCipher cipher;

    public CredentialReencryptionCommand(
            @Qualifier("platformJdbcTemplate") JdbcTemplate platformJdbc, CredentialCipher cipher) {
        this.platformJdbc = platformJdbc;
        this.cipher = cipher;
    }

    /**
     * Re-encrypts every credential row that is not in the current format.
     *
     * @throws IllegalStateException when {@code APP_CREDENTIALS_KEY} is missing: without
     *     it nothing can be rewritten and the operator has to notice.
     */
    public ReencryptionSummary reencryptAll() {
        if (cipher instanceof UnconfiguredCredentialCipher) {
            throw new IllegalStateException(
                    "APP_CREDENTIALS_KEY is not configured; the credentials cannot be re-encrypted.");
        }
        Counters counters = new Counters();
        counters.add(reencryptWhatsAppTokens());
        counters.add(reencryptWhatsAppPins());
        counters.add(reencryptMailboxPasswords());
        counters.add(reencryptMfaSecrets());
        ReencryptionSummary summary = new ReencryptionSummary(
                counters.reencrypted, counters.alreadyCurrent, counters.failed);
        LOG.info("Credential re-encryption finished: {} re-encrypted, {} already current, {} failed.",
                summary.reencrypted(), summary.alreadyCurrent(), summary.failed());
        return summary;
    }

    private Counters reencryptWhatsAppTokens() {
        return reencryptByClinic(
                "credenciales_whatsapp", "token_cifrado",
                "select id_clinica, token_cifrado from credenciales_whatsapp "
                        + "where token_cifrado is not null",
                "update credenciales_whatsapp set token_cifrado = ? where id_clinica = ?");
    }

    private Counters reencryptWhatsAppPins() {
        return reencryptByClinic(
                "credenciales_whatsapp", "pin_cifrado",
                "select id_clinica, pin_cifrado from credenciales_whatsapp "
                        + "where pin_cifrado is not null",
                "update credenciales_whatsapp set pin_cifrado = ? where id_clinica = ?");
    }

    private Counters reencryptMailboxPasswords() {
        return reencryptByClinic(
                "credenciales_correo", "secreto_cifrado",
                "select id_clinica, secreto_cifrado from credenciales_correo "
                        + "where secreto_cifrado is not null",
                "update credenciales_correo set secreto_cifrado = ? where id_clinica = ?");
    }

    /**
     * The second factor shares the cipher. A PLATAFORMA account has no clinic, so it
     * uses the platform binding id, exactly like the services that write it.
     */
    private Counters reencryptMfaSecrets() {
        Counters counters = new Counters();
        List<MfaRow> rows = platformJdbc.query(
                "select id_clinica, id_usuario, totp_secret_cifrado from usuarios "
                        + "where totp_secret_cifrado is not null",
                (rs, rowNum) -> {
                    long clinic = rs.getLong("id_clinica");
                    Long clinicId = rs.wasNull() ? null : clinic;
                    return new MfaRow(clinicId, rs.getLong("id_usuario"),
                            rs.getBytes("totp_secret_cifrado"));
                });
        for (MfaRow row : rows) {
            counters.count(rewrite(CredentialCipher.bindingId(row.clinicId()), row.secret(),
                    rewritten -> platformJdbc.update(
                            "update usuarios set totp_secret_cifrado = ? where id_usuario = ?",
                            rewritten, row.userId()),
                    "usuarios.totp_secret_cifrado", row.clinicId()));
        }
        return counters;
    }

    private Counters reencryptByClinic(
            String table, String column, String selectSql, String updateSql) {
        Counters counters = new Counters();
        List<ClinicRow> rows = platformJdbc.query(selectSql,
                (rs, rowNum) -> new ClinicRow(rs.getLong("id_clinica"), rs.getBytes(column)));
        for (ClinicRow row : rows) {
            counters.count(rewrite(row.clinicId(), row.value(),
                    rewritten -> platformJdbc.update(updateSql, rewritten, row.clinicId()),
                    table + "." + column, row.clinicId()));
        }
        return counters;
    }

    private Outcome rewrite(
            long bindingId, byte[] stored, Rewriter rewriter, String target, Long clinicId) {
        if (stored == null) {
            return Outcome.ALREADY_CURRENT;
        }
        try {
            if (cipher.isCurrent(bindingId, stored)) {
                return Outcome.ALREADY_CURRENT;
            }
            byte[] rewritten = cipher.encrypt(bindingId, cipher.decrypt(bindingId, stored));
            rewriter.write(rewritten);
            return Outcome.REENCRYPTED;
        } catch (RuntimeException failure) {
            // Never log the secret or the exception message of a failed decryption: it
            // could carry bytes of the value. The clinic and column are enough.
            LOG.warn("Could not re-encrypt {} of clinic {}; it stays as it was.", target, clinicId);
            return Outcome.FAILED;
        }
    }

    private enum Outcome {
        REENCRYPTED,
        ALREADY_CURRENT,
        FAILED
    }

    @FunctionalInterface
    private interface Rewriter {
        void write(byte[] rewritten);
    }

    private record ClinicRow(long clinicId, byte[] value) {
    }

    private record MfaRow(Long clinicId, long userId, byte[] secret) {
    }

    private static final class Counters {
        private int reencrypted;
        private int alreadyCurrent;
        private int failed;

        private void count(Outcome outcome) {
            switch (outcome) {
                case REENCRYPTED -> reencrypted++;
                case ALREADY_CURRENT -> alreadyCurrent++;
                case FAILED -> failed++;
            }
        }

        private void add(Counters other) {
            reencrypted += other.reencrypted;
            alreadyCurrent += other.alreadyCurrent;
            failed += other.failed;
        }
    }

    /** What a re-encryption run changed, by count; never contains a secret. */
    public record ReencryptionSummary(int reencrypted, int alreadyCurrent, int failed) {
    }
}
