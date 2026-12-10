package co.edu.unipamplona.villadent.modules.clinics.infrastructure.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * CP-RNF06: the stored WhatsApp/e-mail secrets are bound to their clinic (AAD) and
 * survive a key rotation. These tests use the real AES-GCM cipher; no Spring context
 * is needed because the behavior lives entirely inside the adapter.
 */
class RNF06CredentialCipherBindingTest {

    private static final String CURRENT_KEY = "current-credentials-key-32-characters!";
    private static final String PREVIOUS_KEY = "previous-credentials-key-32-chars!!!";

    // ------------------------------------------------------------------
    // CP-RNF06-01: ciphertext bound to its clinic
    // ------------------------------------------------------------------

    @Test
    @DisplayName("CP-RNF06-01: ciphertext copied into another clinic cannot be decrypted")
    void ciphertextFromOneClinicFailsInAnother() {
        AesGcmCredentialCipher cipher = new AesGcmCredentialCipher(CURRENT_KEY);
        byte[] storedForClinicA = cipher.encrypt(1L, "token-de-la-clinica-A");

        // The same bytes reach clinic B's row (e.g. a manual copy of the column).
        assertThatThrownBy(() -> cipher.decrypt(2L, storedForClinicA))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("No se pudo descifrar la credencial")
                .hasMessageNotContaining("token-de-la-clinica-A");

        // The original clinic still reads its own secret.
        assertThat(cipher.decrypt(1L, storedForClinicA)).isEqualTo("token-de-la-clinica-A");
    }

    // ------------------------------------------------------------------
    // CP-RNF06-02: rotation and legacy compatibility
    // ------------------------------------------------------------------

    @Test
    @DisplayName("CP-RNF06-02: a legacy ciphertext without AAD stays readable")
    void legacyCiphertextStaysReadable() throws Exception {
        AesGcmCredentialCipher cipher = new AesGcmCredentialCipher(CURRENT_KEY);
        byte[] legacy = legacyEncrypt(CURRENT_KEY, "secreto-legado-sin-aad");

        assertThat(cipher.decrypt(1L, legacy)).isEqualTo("secreto-legado-sin-aad");
        assertThat(cipher.isCurrent(1L, legacy)).isFalse();

        byte[] reEncrypted = cipher.encrypt(1L, cipher.decrypt(1L, legacy));
        assertThat(cipher.isCurrent(1L, reEncrypted)).isTrue();
        assertThat(cipher.decrypt(1L, reEncrypted)).isEqualTo("secreto-legado-sin-aad");
    }

    @Test
    @DisplayName("CP-RNF06-02: ciphertext of the previous key stays readable after rotation")
    void previousKeyCiphertextStaysReadable() {
        // Before rotation the old key was the current one, so its blobs carry the
        // current key id but were encrypted with the old key.
        byte[] writtenWithOldKey = new AesGcmCredentialCipher(PREVIOUS_KEY).encrypt(1L, "secreto-rotado");

        AesGcmCredentialCipher rotated =
                new AesGcmCredentialCipher(CURRENT_KEY, PREVIOUS_KEY);

        assertThat(rotated.decrypt(1L, writtenWithOldKey)).isEqualTo("secreto-rotado");
        assertThat(rotated.isCurrent(1L, writtenWithOldKey)).isFalse();

        byte[] reEncrypted = rotated.encrypt(1L, rotated.decrypt(1L, writtenWithOldKey));
        assertThat(rotated.isCurrent(1L, reEncrypted)).isTrue();
    }

    @Test
    @DisplayName("CP-RNF06-02: a current-format blob written with the current key is current")
    void currentKeyBlobIsCurrent() {
        AesGcmCredentialCipher cipher = new AesGcmCredentialCipher(CURRENT_KEY, PREVIOUS_KEY);
        byte[] blob = cipher.encrypt(9L, "valor");

        assertThat(cipher.isCurrent(9L, blob)).isTrue();
        assertThat(cipher.isCurrent(10L, blob)).isFalse();
    }

    /**
     * Reproduces the pre-rotation format: iv(12) + ciphertext+tag, no magic prefix and
     * no associated data. This is what rows written before CP-RNF06 look like.
     */
    private static byte[] legacyEncrypt(String keyMaterial, String plaintext) throws Exception {
        byte[] iv = new byte[12];
        new SecureRandom().nextBytes(iv);
        SecretKeySpec key = new SecretKeySpec(
                MessageDigest.getInstance("SHA-256").digest(keyMaterial.getBytes(StandardCharsets.UTF_8)),
                "AES");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
        byte[] blocked = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
        return ByteBuffer.allocate(iv.length + blocked.length).put(iv).put(blocked).array();
    }
}
