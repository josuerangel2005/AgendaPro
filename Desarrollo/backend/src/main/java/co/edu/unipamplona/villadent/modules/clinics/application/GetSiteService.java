package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetSiteUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteRepository;
import org.springframework.transaction.annotation.Transactional;

public class GetSiteService implements GetSiteUseCase {

    private final SiteRepository siteRepository;

    public GetSiteService(SiteRepository siteRepository) {
        this.siteRepository = siteRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public SiteSnapshot get(long clinicId) {
        return siteRepository.findSnapshot(clinicId);
    }
}
