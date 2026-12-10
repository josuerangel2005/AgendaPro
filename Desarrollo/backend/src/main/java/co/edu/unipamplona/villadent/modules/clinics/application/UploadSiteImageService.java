package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicLogoUploadException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicLogo;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UploadSiteImageUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteImageStorage;
import org.springframework.transaction.annotation.Transactional;

public class UploadSiteImageService implements UploadSiteImageUseCase {

    private final SiteImageStorage storage;

    public UploadSiteImageService(SiteImageStorage storage) {
        this.storage = storage;
    }

    @Override
    @Transactional
    public String upload(long clinicId, byte[] bytes) {
        // Reuses the clinic logo validation so both uploads reject the same files with the same texts.
        ClinicLogo image = ClinicLogo.of(bytes);
        try {
            return storage.store(image.bytes(), image.contentType());
        } catch (RuntimeException exception) {
            throw new ClinicLogoUploadException(exception);
        }
    }
}
