package co.edu.unipamplona.villadent.modules.clinics.infrastructure.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Arrays;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class AesGcmCredentialCipherTest {

    private final AesGcmCredentialCipher cipher =
            new AesGcmCredentialCipher("test-credentials-key-32-characters!!");

    @Test
    @DisplayName("AD6: the AES-GCM cipher round-trips a WhatsApp token")
    void roundTripsAToken() {
        String token = "EAAG-villadent-whatsapp-token";

        byte[] encrypted = cipher.encrypt(1L, token);
        String decrypted = cipher.decrypt(1L, encrypted);

        assertThat(encrypted).isNotEqualTo(token.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        assertThat(decrypted).isEqualTo(token);
    }

    @Test
    @DisplayName("AD6: a tampered ciphertext is rejected")
    void rejectsATamperedCiphertext() {
        byte[] encrypted = cipher.encrypt(1L, "EAAG-villadent-whatsapp-token");
        byte[] tampered = Arrays.copyOf(encrypted, encrypted.length);
        tampered[tampered.length - 1] ^= 0x01;

        assertThatThrownBy(() -> cipher.decrypt(1L, tampered))
                .isInstanceOf(IllegalStateException.class);
    }
}
