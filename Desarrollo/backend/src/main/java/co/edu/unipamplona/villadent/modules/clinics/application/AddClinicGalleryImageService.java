package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicGalleryLimitReachedException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicGalleryUploadException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryUpload;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.AddClinicGalleryImageUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryStorage;
import org.springframework.transaction.annotation.Transactional;

/**
 * Validates the photo, stores it and appends it to the carousel. The eight-photo limit is
 * checked before the upload, so a rejected gallery never pays for an asset it will not use.
 */
public class AddClinicGalleryImageService implements AddClinicGalleryImageUseCase {

    private final ClinicGalleryRepository gallery;
    private final ClinicGalleryStorage storage;

    public AddClinicGalleryImageService(
            ClinicGalleryRepository gallery, ClinicGalleryStorage storage) {
        this.gallery = gallery;
        this.storage = storage;
    }

    @Override
    @Transactional
    public ClinicGalleryImage add(Long clinicId, byte[] bytes, String alt) {
        long active = gallery.countActive(clinicId);
        if (active >= ClinicGalleryImage.MAX_ACTIVE_IMAGES) {
            throw new ClinicGalleryLimitReachedException();
        }
        ClinicGalleryUpload upload = ClinicGalleryUpload.of(bytes);
        String description = ClinicGalleryImage.normalizeAlt(alt);
        ClinicGalleryStorage.StoredImage stored;
        try {
            stored = storage.store(upload.bytes(), upload.contentType());
        } catch (RuntimeException exception) {
            throw new ClinicGalleryUploadException(exception);
        }
        return gallery.add(clinicId, stored.url(), stored.publicId(), description, (int) active);
    }
}
