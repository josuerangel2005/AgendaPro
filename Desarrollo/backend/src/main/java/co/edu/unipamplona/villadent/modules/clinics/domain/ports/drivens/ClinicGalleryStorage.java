package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

/** Stores the carousel photos outside the database and answers with their public data. */
public interface ClinicGalleryStorage {

    StoredImage store(byte[] bytes, String contentType);

    /** Removes a stored photo from the provider; a missing photo is not an error. */
    void purge(String publicId);

    record StoredImage(String publicId, String url) {
    }
}
