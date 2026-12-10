package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

import java.util.List;

/**
 * Header of the public site. The logo, clinic name and colors keep coming from the
 * existing branding configuration; this document only edits navigation and the CTA.
 *
 * <p>{@code sticky} and {@code whatsappShortcut} are optional (S6): {@code null} means the
 * default behaviour, so a document saved before S6 stays valid.
 */
public record SiteHeader(
        List<SiteNavItem> navItems,
        String ctaLabel,
        SiteTarget ctaTarget,
        Boolean sticky,
        Boolean whatsappShortcut) {

    /** Convenience constructor for documents saved before S6, whose flags are absent. */
    public SiteHeader(List<SiteNavItem> navItems, String ctaLabel, SiteTarget ctaTarget) {
        this(navItems, ctaLabel, ctaTarget, null, null);
    }
}
