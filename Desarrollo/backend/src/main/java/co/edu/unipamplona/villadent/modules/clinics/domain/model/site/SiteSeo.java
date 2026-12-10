package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

/**
 * Search and social metadata of the public site. Every field is optional so a document saved
 * before S7 stays valid and keeps rendering today's default title.
 */
public record SiteSeo(String title, String description, SiteImage image) {}
