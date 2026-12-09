package co.edu.unipamplona.villadent.modules.patients.domain.model;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/**
 * The version of a privacy policy is the first 12 hex characters of the SHA-256 of
 * its text. An empty policy hashes the empty string, so the row always records a
 * stable version even before the clinic publishes its policy.
 */
public final class PrivacyPolicyVersion {

    private static final int VERSION_LENGTH = 12;

    private PrivacyPolicyVersion() {
    }

    public static String of(String policy) {
        String text = policy == null ? "" : policy;
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(text.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest).substring(0, VERSION_LENGTH);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is required by the platform.", exception);
        }
    }
}
