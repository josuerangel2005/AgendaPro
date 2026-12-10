package co.edu.unipamplona.villadent.modules.clinics.infrastructure.security;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.CredentialDecryptionException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * AES-GCM credentials cipher.
 *
 * <p>Ciphertext format (current):
 *
 * <pre>
 * [magic 3 bytes: 'V','D',0x01] [keyId 1 byte] [iv 12 bytes] [aes-gcm ciphertext + 16-byte tag]
 * </pre>
 *
 * The clinic id is fed to the cipher as associated authenticated data (AAD), so a
 * value moved to another clinic fails authentication. {@code keyId} is {@code 0}
 * for the current key and {@code 1} for the previous key, which lets a rotation
 * keep the old key configured while the stored rows are re-encrypted.
 *
 * <p>The legacy format written before this change ({@code [iv 12][ciphertext]} with
 * no AAD and no prefix) is still decrypted, both with the current and the previous
 * key, so existing rows survive the deployment. The re-encryption command
 * ({@code app.credentials.reencrypt}) rewrites every legacy row into the current
 * format.
 */
public class AesGcmCredentialCipher implements CredentialCipher {

    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int IV_LENGTH = 12;
    private static final int TAG_LENGTH_BITS = 128;
    private static final int TAG_LENGTH_BYTES = TAG_LENGTH_BITS / 8;

    /** Marks the current format and its version. A legacy IV matches all three bytes
     * only by chance (1 in 16M); {@link #decrypt} then falls back to the legacy read. */
    private static final byte[] MAGIC = {'V', 'D', 0x01};
    private static final byte KEY_ID_CURRENT = 0;
    private static final byte KEY_ID_PREVIOUS = 1;
    private static final int HEADER_LENGTH = MAGIC.length + 1 + IV_LENGTH;

    private static final String INVALID_CIPHERTEXT = "El texto cifrado no es válido.";
    private static final String CANNOT_DECRYPT = "No se pudo descifrar la credencial.";

    private final SecretKeySpec currentKey;
    private final SecretKeySpec previousKey;
    private final SecureRandom random = new SecureRandom();

    public AesGcmCredentialCipher(String credentialsKey) {
        this(credentialsKey, null);
    }

    /**
     * @param credentialsKey the current {@code APP_CREDENTIALS_KEY}; required.
     * @param previousKey the retired key kept while a rotation finishes; may be
     *     {@code null} or blank when no rotation is in progress.
     */
    public AesGcmCredentialCipher(String credentialsKey, String previousKey) {
        this.currentKey = deriveKey(credentialsKey, "La clave de credenciales es obligatoria.");
        this.previousKey = (previousKey == null || previousKey.isBlank())
                ? null
                : deriveKey(previousKey, "La clave de credenciales anterior es obligatoria.");
    }

    private static SecretKeySpec deriveKey(String credentialsKey, String blankMessage) {
        if (credentialsKey == null || credentialsKey.isBlank()) {
            throw new IllegalArgumentException(blankMessage);
        }
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(credentialsKey.getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(digest, "AES");
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("No se pudo inicializar el cifrado de credenciales.", exception);
        }
    }

    @Override
    public byte[] encrypt(long clinicId, String plaintext) {
        if (plaintext == null) {
            throw new IllegalArgumentException("El texto a cifrar es obligatorio.");
        }
        try {
            byte[] iv = new byte[IV_LENGTH];
            random.nextBytes(iv);
            byte[] encrypted = crypt(Cipher.ENCRYPT_MODE, currentKey, iv, associatedData(clinicId),
                    plaintext.getBytes(StandardCharsets.UTF_8));
            return ByteBuffer.allocate(HEADER_LENGTH + encrypted.length)
                    .put(MAGIC)
                    .put(KEY_ID_CURRENT)
                    .put(iv)
                    .put(encrypted)
                    .array();
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("No se pudo cifrar la credencial.", exception);
        }
    }

    @Override
    public String decrypt(long clinicId, byte[] ciphertext) {
        if (ciphertext == null || ciphertext.length <= IV_LENGTH) {
            throw new CredentialDecryptionException(INVALID_CIPHERTEXT);
        }
        byte[] aad = associatedData(clinicId);
        if (isCurrentFormat(ciphertext)) {
            try {
                return decryptCurrentFormat(ciphertext, aad);
            } catch (CredentialDecryptionException currentFormatFailure) {
                try {
                    return decryptLegacy(ciphertext);
                } catch (CredentialDecryptionException legacyFailure) {
                    throw currentFormatFailure;
                }
            }
        }
        return decryptLegacy(ciphertext);
    }

    @Override
    public boolean isCurrent(long clinicId, byte[] ciphertext) {
        if (ciphertext == null || !isCurrentFormat(ciphertext)) {
            return false;
        }
        if (ciphertext[MAGIC.length] != KEY_ID_CURRENT) {
            return false;
        }
        try {
            decryptWith(currentKey, ivOf(ciphertext), associatedData(clinicId), bodyOf(ciphertext));
            return true;
        } catch (CredentialDecryptionException exception) {
            return false;
        }
    }

    private String decryptCurrentFormat(byte[] ciphertext, byte[] aad) {
        byte keyId = ciphertext[MAGIC.length];
        byte[] iv = ivOf(ciphertext);
        byte[] body = bodyOf(ciphertext);
        if (keyId == KEY_ID_PREVIOUS) {
            return decryptWith(requirePreviousKey(), iv, aad, body);
        }
        // A row written with the key that has just been retired still says "current";
        // trying the previous key keeps it readable until the re-encryption runs.
        try {
            return decryptWith(currentKey, iv, aad, body);
        } catch (CredentialDecryptionException currentFailure) {
            if (previousKey == null) {
                throw currentFailure;
            }
            return decryptWith(previousKey, iv, aad, body);
        }
    }

    private String decryptLegacy(byte[] ciphertext) {
        byte[] iv = Arrays.copyOfRange(ciphertext, 0, IV_LENGTH);
        byte[] body = Arrays.copyOfRange(ciphertext, IV_LENGTH, ciphertext.length);
        // Legacy rows never had AAD; the clinic is not authenticated for them, which
        // is exactly why they must be re-encrypted. Read them with the current key,
        // then with the previous key during a rotation that spans the upgrade.
        try {
            return decryptWith(currentKey, iv, null, body);
        } catch (CredentialDecryptionException currentFailure) {
            if (previousKey == null) {
                throw currentFailure;
            }
            return decryptWith(previousKey, iv, null, body);
        }
    }

    private SecretKeySpec requirePreviousKey() {
        if (previousKey == null) {
            throw new IllegalStateException(
                    "La credencial se cifró con una clave anterior que ya no está configurada; "
                            + "configure APP_CREDENTIALS_KEY_PREVIOUS para rotar sin perderla.");
        }
        return previousKey;
    }

    private static String decryptWith(SecretKeySpec key, byte[] iv, byte[] aad, byte[] body) {
        try {
            byte[] decrypted = crypt(Cipher.DECRYPT_MODE, key, iv, aad, body);
            return new String(decrypted, StandardCharsets.UTF_8);
        } catch (GeneralSecurityException exception) {
            throw new CredentialDecryptionException(CANNOT_DECRYPT, exception);
        }
    }

    private static byte[] crypt(int mode, SecretKeySpec key, byte[] iv, byte[] aad, byte[] input)
            throws GeneralSecurityException {
        Cipher cipher = Cipher.getInstance(TRANSFORMATION);
        cipher.init(mode, key, new GCMParameterSpec(TAG_LENGTH_BITS, iv));
        if (aad != null && aad.length > 0) {
            cipher.updateAAD(aad);
        }
        return cipher.doFinal(input);
    }

    private static byte[] ivOf(byte[] ciphertext) {
        return Arrays.copyOfRange(ciphertext, MAGIC.length + 1, HEADER_LENGTH);
    }

    private static byte[] bodyOf(byte[] ciphertext) {
        return Arrays.copyOfRange(ciphertext, HEADER_LENGTH, ciphertext.length);
    }

    private static byte[] associatedData(long clinicId) {
        return ByteBuffer.allocate(Long.BYTES).putLong(clinicId).array();
    }

    private static boolean isCurrentFormat(byte[] ciphertext) {
        if (ciphertext.length < HEADER_LENGTH + TAG_LENGTH_BYTES) {
            return false;
        }
        for (int i = 0; i < MAGIC.length; i++) {
            if (ciphertext[i] != MAGIC[i]) {
                return false;
            }
        }
        return true;
    }
}
