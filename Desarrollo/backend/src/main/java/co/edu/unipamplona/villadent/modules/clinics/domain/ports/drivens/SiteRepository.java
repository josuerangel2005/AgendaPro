package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;

/** Persistence port for the draft/published site of a clinic. */
public interface SiteRepository {

    SiteSnapshot findSnapshot(long clinicId);

    SiteContent findPublishedOrDefault(long clinicId);

    /**
     * Saves the draft only if {@code expectedVersion} is still the stored version.
     *
     * @throws co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteDraftConflictException
     *     when another person already saved a newer draft
     */
    void saveDraft(long clinicId, SiteContent content, int expectedVersion);

    /** Copies the draft into the published document. */
    void publish(long clinicId, SiteContent draft);

    /** Copies the published document back into the draft. */
    void discardDraft(long clinicId);

    /** Loads a stored version into the draft and increases its version counter. */
    void restoreDraft(long clinicId, SiteContent content);
}
