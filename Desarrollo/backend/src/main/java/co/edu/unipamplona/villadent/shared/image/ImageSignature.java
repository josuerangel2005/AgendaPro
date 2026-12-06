package co.edu.unipamplona.villadent.shared.image;

import java.util.Optional;

/**
 * Magic-byte detection of the raster formats the platform accepts. The browser-declared
 * name and content type are never trusted: a file is what its first bytes say it is.
 */
public final class ImageSignature {

    private ImageSignature() {
    }

    /** `image/jpeg`, `image/png` or `image/webp`, or empty when the bytes are none of them. */
    public static Optional<String> contentTypeOf(byte[] bytes) {
        if (bytes == null) {
            return Optional.empty();
        }
        if (matches(bytes, 0, 0xff, 0xd8, 0xff)) {
            return Optional.of("image/jpeg");
        }
        if (matches(bytes, 0, 0x89, 'P', 'N', 'G')) {
            return Optional.of("image/png");
        }
        if (matches(bytes, 0, 'R', 'I', 'F', 'F') && matches(bytes, 8, 'W', 'E', 'B', 'P')) {
            return Optional.of("image/webp");
        }
        return Optional.empty();
    }

    private static boolean matches(byte[] bytes, int offset, int... expected) {
        if (bytes.length < offset + expected.length) {
            return false;
        }
        for (int index = 0; index < expected.length; index++) {
            if (Byte.toUnsignedInt(bytes[offset + index]) != expected[index]) {
                return false;
            }
        }
        return true;
    }
}
