package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

import java.util.List;

/** Complete editable document of a clinic's public landing page. */
public record SiteContent(int schemaVersion, SiteHeader header, List<SiteBlock> blocks, SiteFooter footer) {

    public static final int CURRENT_SCHEMA_VERSION = 1;
}
