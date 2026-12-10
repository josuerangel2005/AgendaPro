package co.edu.unipamplona.villadent.modules.clinics.infrastructure.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.CredentialDecryptionException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class CredentialCipherEdgeCasesTest {

    private static final String KEY = "edge-case-credentials-key-32-chars!!";

    private final AesGcmCredentialCipher cipher = new AesGcmCredentialCipher(KEY);

    @Test
    @DisplayName("CP-RNF06-02: a legacy ciphertext whose IV starts like the new header is still readable")
    void legacyCiphertextWithHeaderLikeIvIsReadable() throws Exception {
        byte[] iv = {'V', 'D', 0x01, 0, 1, 2, 3, 4, 5, 6, 7, 8};
        Cipher gcm = Cipher.getInstance("AES/GCM/NoPadding");
        byte[] key = MessageDigest.getInstance("SHA-256").digest(KEY.getBytes(StandardCharsets.UTF_8));
        gcm.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        byte[] body = gcm.doFinal("legacy-secret-value".getBytes(StandardCharsets.UTF_8));
        byte[] legacy = ByteBuffer.allocate(iv.length + body.length).put(iv).put(body).array();

        assertThat(cipher.decrypt(7L, legacy)).isEqualTo("legacy-secret-value");
    }

    @Test
    @DisplayName("CP-RNF06-01: a truncated ciphertext fails as a decryption error, not an unexpected one")
    void truncatedCiphertextIsADecryptionError() {
        assertThatThrownBy(() -> cipher.decrypt(7L, new byte[] {1, 2, 3}))
                .isInstanceOf(CredentialDecryptionException.class);
    }

    @Test
    @DisplayName("CP-RNF06-01: a missing credentials key is a configuration error, not a decryption error")
    void missingKeyIsNotADecryptionError() {
        assertThatThrownBy(() -> new UnconfiguredCredentialCipher().decrypt(7L, new byte[32]))
                .isInstanceOf(IllegalStateException.class)
                .isNotInstanceOf(CredentialDecryptionException.class);
    }
}
