package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

/**
 * Encrypts and decrypts the secrets a clinic stores to send messages (the WhatsApp
 * token and the SMTP application password).
 *
 * <p>Every operation is bound to the owning clinic: the clinic id is used as
 * associated authenticated data (AAD) for the AEAD cipher, so a ciphertext copied
 * into another clinic's row fails authentication instead of decrypting to that
 * clinic's secret (CP-RNF06-01).
 *
 * <p>Implementations must also understand the older format written before the
 * clinic binding existed (no AAD, no version prefix) so a deployment never loses
 * access to credentials stored earlier (CP-RNF06-02).
 */
public interface CredentialCipher {

    /**
     * Binding id for data that belongs to no clinic (a PLATAFORMA account's second
     * factor, for example). Real clinic ids start at 1, so 0 never collides with a
     * clinic row.
     */
    long PLATFORM_CLINIC_ID = 0L;

    /**
     * Maps a nullable clinic id onto the value used as associated data. Platform
     * accounts have no clinic and use {@link #PLATFORM_CLINIC_ID}.
     */
    static long bindingId(Long clinicId) {
        return clinicId == null ? PLATFORM_CLINIC_ID : clinicId;
    }

    /**
     * Encrypts {@code plaintext} bound to {@code clinicId} with the current key.
     *
     * @return the versioned ciphertext, safe to store in the database.
     */
    byte[] encrypt(long clinicId, String plaintext);

    /**
     * Decrypts a stored ciphertext for {@code clinicId}. Both the current and the
     * previous key are tried, and the legacy (pre-binding) format is still read.
     *
     * @throws IllegalStateException when the ciphertext cannot be authenticated:
     *     it was tampered with, belongs to another clinic, or no configured key
     *     can read it.
     */
    String decrypt(long clinicId, byte[] ciphertext);

    /**
     * Whether {@code ciphertext} is already stored in the current format and can be
     * decrypted with the current key alone. Rotation uses this to re-encrypt only
     * what is stale, which keeps the re-encryption command idempotent
     * (CP-RNF06-02).
     */
    boolean isCurrent(long clinicId, byte[] ciphertext);
}
