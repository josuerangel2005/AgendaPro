package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContentValidator;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SaveSiteDraftUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteRepository;
import org.springframework.transaction.annotation.Transactional;

public class SaveSiteDraftService implements SaveSiteDraftUseCase {

    private final SiteRepository siteRepository;

    public SaveSiteDraftService(SiteRepository siteRepository) {
        this.siteRepository = siteRepository;
    }

    @Override
    @Transactional
    public SiteSnapshot save(long clinicId, SiteContent content, int draftVersion) {
        SiteContentValidator.validate(content);
        siteRepository.saveDraft(clinicId, content, draftVersion);
        return siteRepository.findSnapshot(clinicId);
    }
}
