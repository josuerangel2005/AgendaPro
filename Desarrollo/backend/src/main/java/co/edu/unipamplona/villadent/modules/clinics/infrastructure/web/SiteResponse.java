package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;

/** Draft and published site of the current clinic, with their version metadata. */
public record SiteResponse(
        SiteContent draft,
        SiteContent published,
        int draftVersion,
        boolean hasUnpublishedChanges,
        String publishedAt) {}
