package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import java.util.List;
import java.util.Optional;

/** Photos of the home carousel of one clinic, in the order its auxiliary chose. */
public interface ClinicGalleryRepository {

    List<ClinicGalleryImage> findActive(Long clinicId);

    long countActive(Long clinicId);

    Optional<ClinicGalleryImage> findActiveById(Long clinicId, long imageId);

    /** Inserts one photo at the end of the carousel and returns it as it was stored. */
    ClinicGalleryImage add(
            Long clinicId, String url, String publicId, String alt, int position);

    void updateAlt(Long clinicId, long imageId, String alt);

    /** Deactivates one photo; the row and its URL survive, as section 7 of the prompt asks. */
    void deactivate(Long clinicId, long imageId);

    /** Rewrites the position of every active photo, in the given order. */
    void saveOrder(Long clinicId, List<Long> orderedIds);
}
