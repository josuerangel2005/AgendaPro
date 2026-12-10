package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

/** One row of the published version history. */
public record SiteVersionResponse(long id, String note, String publishedAt, String publishedBy) {}
