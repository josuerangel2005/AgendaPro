package co.edu.unipamplona.villadent.modules.clinics.infrastructure.cloudinary;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryStorage;
import co.edu.unipamplona.villadent.shared.cloudinary.CloudinaryClient;
import java.util.UUID;

/**
 * Stores the carousel photos in the clinic folder. Every photo gets its own public id:
 * unlike the logo, the gallery keeps them all at once.
 */
public class ClinicGalleryCloudinaryStorage implements ClinicGalleryStorage {

    private static final String FOLDER = "villadent/clinics";

    private final CloudinaryClient client;

    public ClinicGalleryCloudinaryStorage(CloudinaryClient client) {
        this.client = client;
    }

    @Override
    public StoredImage store(byte[] bytes, String contentType) {
        var asset = client.upload(
                "image",
                null,
                FOLDER,
                "clinic-gallery-" + UUID.randomUUID(),
                contentType,
                bytes);
        if (asset.secureUrl() == null || asset.secureUrl().isBlank()) {
            throw new IllegalStateException("Cloudinary did not return an image URL");
        }
        return new StoredImage(asset.publicId(), asset.secureUrl());
    }

    @Override
    public void purge(String publicId) {
        client.destroy("image", publicId);
    }
}
