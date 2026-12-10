package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

import java.util.List;

/**
 * Header of the public site. The logo, clinic name and colors keep coming from the
 * existing branding configuration; this document only edits navigation and the CTA.
 */
public record SiteHeader(List<SiteNavItem> navItems, String ctaLabel, SiteTarget ctaTarget) {
}
