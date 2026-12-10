package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;

/** Publishes the current draft, stores its version and records the audit entry. */
public interface PublishSiteUseCase {

    /**
     * @param note optional note shown in the version history, at most 120 characters
     * @param staffUserId authenticated staff member that publishes
     */
    SiteSnapshot publish(long clinicId, String note, long staffUserId);
}
