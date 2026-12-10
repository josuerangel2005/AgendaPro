package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.DiscardSiteDraftUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteRepository;
import org.springframework.transaction.annotation.Transactional;

public class DiscardSiteDraftService implements DiscardSiteDraftUseCase {

    private final SiteRepository siteRepository;

    public DiscardSiteDraftService(SiteRepository siteRepository) {
        this.siteRepository = siteRepository;
    }

    @Override
    @Transactional
    public SiteSnapshot discard(long clinicId) {
        siteRepository.discardDraft(clinicId);
        return siteRepository.findSnapshot(clinicId);
    }
}
