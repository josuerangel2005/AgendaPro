package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;

/** Throws away the draft, restoring the published document. */
public interface DiscardSiteDraftUseCase {

    SiteSnapshot discard(long clinicId);
}
