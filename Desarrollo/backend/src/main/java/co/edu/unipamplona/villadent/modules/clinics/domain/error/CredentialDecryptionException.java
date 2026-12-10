package co.edu.unipamplona.villadent.modules.clinics.domain.error;

/**
 * A stored credential could not be decrypted for its clinic: tampered, truncated,
 * copied from another clinic or encrypted with a key that is no longer configured.
 * Readers treat it as "no usable credentials"; a missing key is a different,
 * configuration error and is not this exception.
 */
public class CredentialDecryptionException extends IllegalStateException {

    public CredentialDecryptionException(String message) {
        super(message);
    }

    public CredentialDecryptionException(String message, Throwable cause) {
        super(message, cause);
    }
}
