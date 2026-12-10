package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;

/** Publishes the current draft and records the audit entry. */
public interface PublishSiteUseCase {

    SiteSnapshot publish(long clinicId);
}
