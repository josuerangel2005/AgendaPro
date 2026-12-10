package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;

/** Validates and stores a new draft using optimistic concurrency. */
public interface SaveSiteDraftUseCase {

    SiteSnapshot save(long clinicId, SiteContent content, int draftVersion);
}
