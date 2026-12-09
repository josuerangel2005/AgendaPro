package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

import java.util.List;

/**
 * Removes the images a clinic stored in the external provider. The provider is a
 * best-effort dependency of the clinic purge: a failure here never rolls back the
 * database transaction, and no patient or staff data is written to the logs.
 */
public interface ClinicImagePurger {

    void purge(List<String> galleryPublicIds, List<String> assistantPublicIds, List<String> dentistPublicIds);
}
