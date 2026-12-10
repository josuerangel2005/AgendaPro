package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteVersion;
import java.util.List;
import java.util.Optional;

/** Persistence port for the immutable versions stored on every publish. */
public interface SiteVersionRepository {

    /** Newest first, capped at 50 rows. */
    List<SiteVersion> findVersions(long clinicId);

    /** The stored document of a version of this clinic, or empty when it does not exist. */
    Optional<SiteContent> findVersionContent(long clinicId, long versionId);

    /** Stores an immutable copy of the published document. */
    void recordVersion(long clinicId, SiteContent content, String note, Long publishedBy);
}
