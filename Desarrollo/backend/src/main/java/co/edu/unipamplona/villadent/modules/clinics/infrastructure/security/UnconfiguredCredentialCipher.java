package co.edu.unipamplona.villadent.modules.clinics.infrastructure.security;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;

/**
 * Cipher used while {@code APP_CREDENTIALS_KEY} is missing.
 *
 * <p>The application still boots without the key, but reading or writing the
 * per-clinic WhatsApp credentials fails with an explicit error instead of
 * encrypting real tokens with a public fallback key.
 */
public class UnconfiguredCredentialCipher implements CredentialCipher {

    static final String MISSING_KEY_MESSAGE =
            "La clave de credenciales APP_CREDENTIALS_KEY no está configurada; "
                    + "las credenciales de WhatsApp no se pueden leer ni guardar.";

    @Override
    public byte[] encrypt(long clinicId, String plaintext) {
        throw new IllegalStateException(MISSING_KEY_MESSAGE);
    }

    @Override
    public String decrypt(long clinicId, byte[] ciphertext) {
        throw new IllegalStateException(MISSING_KEY_MESSAGE);
    }

    @Override
    public boolean isCurrent(long clinicId, byte[] ciphertext) {
        throw new IllegalStateException(MISSING_KEY_MESSAGE);
    }
}
