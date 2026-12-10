package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;

/** Loads a stored version back into the draft without touching the published document. */
public interface RestoreSiteVersionUseCase {

    SiteSnapshot restore(long clinicId, long versionId);
}
