package co.edu.unipamplona.villadent.modules.clinics.infrastructure.cloudinary;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteImageStorage;
import co.edu.unipamplona.villadent.shared.cloudinary.CloudinaryClient;
import java.util.UUID;

/** Stores images uploaded from the site editor, one public id per upload. */
public class SiteImageCloudinaryStorage implements SiteImageStorage {

    private static final String FOLDER = "villadent/clinics";

    private final CloudinaryClient client;

    public SiteImageCloudinaryStorage(CloudinaryClient client) {
        this.client = client;
    }

    @Override
    public String store(byte[] bytes, String contentType) {
        var asset = client.upload(
                "image",
                null,
                FOLDER,
                "site-image-" + UUID.randomUUID(),
                contentType,
                bytes);
        if (asset.secureUrl() == null || asset.secureUrl().isBlank()) {
            throw new IllegalStateException("Cloudinary did not return an image URL");
        }
        return asset.secureUrl();
    }
}
