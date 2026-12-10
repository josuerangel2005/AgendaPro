package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.RestoreSiteVersionUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteVersionRepository;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import org.springframework.transaction.annotation.Transactional;

public class RestoreSiteVersionService implements RestoreSiteVersionUseCase {

    private final SiteRepository siteRepository;
    private final SiteVersionRepository versionRepository;

    public RestoreSiteVersionService(
            SiteRepository siteRepository, SiteVersionRepository versionRepository) {
        this.siteRepository = siteRepository;
        this.versionRepository = versionRepository;
    }

    @Override
    @Transactional
    public SiteSnapshot restore(long clinicId, long versionId) {
        SiteContent content = versionRepository
                .findVersionContent(clinicId, versionId)
                .orElseThrow(() -> new NotFoundException("No encontramos esa versión."));
        siteRepository.restoreDraft(clinicId, content);
        return siteRepository.findSnapshot(clinicId);
    }
}
