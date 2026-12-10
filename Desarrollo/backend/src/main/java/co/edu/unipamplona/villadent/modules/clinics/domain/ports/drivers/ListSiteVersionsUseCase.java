package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteVersion;
import java.util.List;

/** Lists the published versions of the clinic's site, newest first. */
public interface ListSiteVersionsUseCase {

    List<SiteVersion> list(long clinicId);
}
