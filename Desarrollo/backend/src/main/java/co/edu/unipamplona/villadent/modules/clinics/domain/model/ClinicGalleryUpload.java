package co.edu.unipamplona.villadent.modules.clinics.domain.model;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicGalleryImageTooLargeException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicGalleryImageException;
import co.edu.unipamplona.villadent.shared.image.ImageSignature;

/**
 * A photo the auxiliary uploaded to the home carousel, recognized by its magic bytes and
 * never by the name or the content type the browser declared.
 */
public final class ClinicGalleryUpload {

    /** The same limit the clinic logo uses (spec 6.3). */
    public static final int MAX_BYTES = 5 * 1024 * 1024;

    private final byte[] bytes;
    private final String contentType;

    private ClinicGalleryUpload(byte[] bytes, String contentType) {
        this.bytes = bytes;
        this.contentType = contentType;
    }

    public static ClinicGalleryUpload of(byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            throw new InvalidClinicGalleryImageException();
        }
        if (bytes.length > MAX_BYTES) {
            throw new ClinicGalleryImageTooLargeException();
        }
        String contentType = ImageSignature.contentTypeOf(bytes)
                .orElseThrow(InvalidClinicGalleryImageException::new);
        return new ClinicGalleryUpload(bytes.clone(), contentType);
    }

    public byte[] bytes() {
        return bytes.clone();
    }

    public String contentType() {
        return contentType;
    }
}
