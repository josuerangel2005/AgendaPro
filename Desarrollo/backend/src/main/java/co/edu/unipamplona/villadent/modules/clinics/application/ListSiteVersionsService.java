package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteVersion;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ListSiteVersionsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteVersionRepository;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;

public class ListSiteVersionsService implements ListSiteVersionsUseCase {

    private final SiteVersionRepository versionRepository;

    public ListSiteVersionsService(SiteVersionRepository versionRepository) {
        this.versionRepository = versionRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<SiteVersion> list(long clinicId) {
        return versionRepository.findVersions(clinicId);
    }
}
