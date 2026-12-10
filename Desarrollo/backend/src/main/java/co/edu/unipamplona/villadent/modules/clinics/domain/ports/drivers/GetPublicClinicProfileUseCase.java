package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicBranding;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;
import java.util.List;

public interface GetPublicClinicProfileUseCase {

    PublicClinicProfile getBySlug(String slug);

    PublicClinicProfile getById(long clinicId);

    record PublicClinicProfile(
            Clinic clinic,
            ClinicSchedule schedule,
            ClinicBranding branding,
            List<ClinicGalleryImage> gallery,
            String privacyPolicy,
            SiteContent site) {
    }
}
