package co.edu.unipamplona.villadent.modules.clinics.infrastructure.cloudinary;

import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivens.AssistantPhotoStorage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicImagePurger;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.ImageStorage;
import java.util.List;
import java.util.function.Consumer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Removes the images a clinic uploaded to Cloudinary. Deleting the database rows already
 * succeeded by the time this runs, so every failure is logged against the asset public id
 * and never rolls the offboarding back; the public id is provider data, not patient data.
 */
@Component
public class CloudinaryClinicImagePurger implements ClinicImagePurger {

    private static final Logger log = LoggerFactory.getLogger(CloudinaryClinicImagePurger.class);

    private final AssistantPhotoStorage assistantPhotoStorage;
    private final ImageStorage dentistImageStorage;

    public CloudinaryClinicImagePurger(
            AssistantPhotoStorage assistantPhotoStorage,
            ImageStorage dentistImageStorage) {
        this.assistantPhotoStorage = assistantPhotoStorage;
        this.dentistImageStorage = dentistImageStorage;
    }

    @Override
    public void purge(
            List<String> assistantPublicIds,
            List<String> dentistPublicIds) {
        purgeAll(assistantPhotoStorage::purge, assistantPublicIds);
        purgeAll(dentistImageStorage::purge, dentistPublicIds);
    }

    private void purgeAll(Consumer<String> purge, List<String> publicIds) {
        if (publicIds == null) {
            return;
        }
        for (String publicId : publicIds) {
            if (publicId == null || publicId.isBlank()) {
                continue;
            }
            try {
                purge.accept(publicId);
            } catch (RuntimeException exception) {
                log.warn("Could not purge Cloudinary asset {}: {}", publicId, exception.getMessage());
            }
        }
    }
}
