package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;

/** Reads the draft and published site of the current clinic. */
public interface GetSiteUseCase {

    SiteSnapshot get(long clinicId);
}
