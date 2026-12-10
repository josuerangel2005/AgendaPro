package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

import java.util.List;

/** Complete editable document of a clinic's public landing page. */
public record SiteContent(
        int schemaVersion,
        SiteHeader header,
        List<SiteBlock> blocks,
        SiteFooter footer,
        SiteSeo seo) {

    public static final int CURRENT_SCHEMA_VERSION = 1;

    /** Convenience constructor for documents saved before S7, whose SEO section is absent. */
    public SiteContent(int schemaVersion, SiteHeader header, List<SiteBlock> blocks, SiteFooter footer) {
        this(schemaVersion, header, blocks, footer, null);
    }
}
