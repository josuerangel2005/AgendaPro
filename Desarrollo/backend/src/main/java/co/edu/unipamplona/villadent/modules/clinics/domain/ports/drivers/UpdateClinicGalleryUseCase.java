package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import java.util.List;

/** The description and the order of the carousel, the two things the auxiliary edits. */
public interface UpdateClinicGalleryUseCase {

    ClinicGalleryImage updateAlt(Long clinicId, long imageId, String alt);

    List<ClinicGalleryImage> reorder(Long clinicId, List<Long> orderedIds);
}
