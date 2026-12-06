package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

public record BrandingResponse(
        String logoUrl,
        String primaryColor,
        String accentColor,
        String siteDescription,
        String faviconUrl) {
}
