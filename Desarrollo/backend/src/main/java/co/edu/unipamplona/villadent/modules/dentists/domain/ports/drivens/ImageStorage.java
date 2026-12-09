package co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens;

public interface ImageStorage {
    StoredImage upload(byte[] bytes, String contentType);

    /** Removes a stored photo from the provider; a missing photo is not an error. */
    void purge(String publicId);

    record StoredImage(String url, String publicId) {}
}
