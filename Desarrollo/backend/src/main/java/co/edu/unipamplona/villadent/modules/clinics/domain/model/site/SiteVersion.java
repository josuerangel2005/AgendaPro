package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

import java.time.Instant;

/** Immutable copy of the site document stored on every publish. */
public record SiteVersion(long id, String note, Instant publishedAt, String publishedBy) {}
