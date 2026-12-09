package co.edu.unipamplona.villadent.modules.assistants.infrastructure.cloudinary;

import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivens.AssistantPhotoStorage;
import co.edu.unipamplona.villadent.shared.cloudinary.CloudinaryClient;
import org.springframework.stereotype.Component;

/** Assistant photos live in their own Cloudinary folder, next to the dentist ones. */
@Component
public class CloudinaryAssistantPhotoStorage implements AssistantPhotoStorage {
    private final CloudinaryClient client;

    public CloudinaryAssistantPhotoStorage(CloudinaryClient client) {
        this.client = client;
    }

    @Override
    public StoredImage upload(byte[] bytes, String contentType) {
        var asset = client.upload("image", null, "villadent/assistants", "profile-photo", contentType, bytes);
        if (asset.secureUrl() == null || asset.secureUrl().isBlank()) {
            throw new IllegalStateException("Cloudinary did not return an image URL");
        }
        return new StoredImage(asset.secureUrl(), asset.publicId());
    }

    @Override
    public void purge(String publicId) {
        client.destroy("image", publicId);
    }
}
