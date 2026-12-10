package co.edu.unipamplona.villadent.modules.clinics.infrastructure.security;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class UnconfiguredCredentialCipherTest {

    private final UnconfiguredCredentialCipher cipher = new UnconfiguredCredentialCipher();

    @Test
    void refusesToEncryptWithoutAKey() {
        assertThatThrownBy(() -> cipher.encrypt(1L, "token-privado"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("APP_CREDENTIALS_KEY");
    }

    @Test
    void refusesToDecryptWithoutAKey() {
        assertThatThrownBy(() -> cipher.decrypt(1L, new byte[] {1, 2, 3}))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("APP_CREDENTIALS_KEY");
    }
}
