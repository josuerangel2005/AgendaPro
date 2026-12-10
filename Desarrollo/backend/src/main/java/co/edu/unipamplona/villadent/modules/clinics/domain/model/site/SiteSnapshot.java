package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

import java.time.Instant;

/**
 * The draft/published state of a clinic's site. {@code publishedAt} is null until the first
 * publication.
 */
public record SiteSnapshot(
        SiteContent draft,
        SiteContent published,
        int draftVersion,
        boolean hasUnpublishedChanges,
        Instant publishedAt) {}
