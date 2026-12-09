package co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivens;

public interface AssistantPhotoStorage {
    StoredImage upload(byte[] bytes, String contentType);

    /** Removes a stored photo from the provider; a missing photo is not an error. */
    void purge(String publicId);

    record StoredImage(String url, String publicId) {}
}
