package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;
import java.util.List;

public record PublicClinicResponse(
        String slug,
        String name,
        String shortName,
        String address,
        String phone,
        String whatsapp,
        String timeZone,
        String countryCode,
        List<ScheduleDayResponse> schedule,
        BrandingResponse branding,
        List<GalleryImageResponse> gallery,
        String privacyPolicy,
        SiteContent site) {
}
