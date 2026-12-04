package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicGalleryImageNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicGalleryOrderException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicGalleryUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryRepository;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.transaction.annotation.Transactional;

/** Edits the description and the order of the photos already stored. */
public class UpdateClinicGalleryService implements UpdateClinicGalleryUseCase {

    private final ClinicGalleryRepository gallery;

    public UpdateClinicGalleryService(ClinicGalleryRepository gallery) {
        this.gallery = gallery;
    }

    @Override
    @Transactional
    public ClinicGalleryImage updateAlt(Long clinicId, long imageId, String alt) {
        ClinicGalleryImage image = gallery.findActiveById(clinicId, imageId)
                .orElseThrow(ClinicGalleryImageNotFoundException::new);
        String description = ClinicGalleryImage.normalizeAlt(alt);
        gallery.updateAlt(clinicId, imageId, description);
        return new ClinicGalleryImage(image.id(), image.url(), description, image.position());
    }

    @Override
    @Transactional
    public List<ClinicGalleryImage> reorder(Long clinicId, List<Long> orderedIds) {
        List<ClinicGalleryImage> active = gallery.findActive(clinicId);
        validateOrder(active, orderedIds);
        gallery.saveOrder(clinicId, orderedIds);
        return gallery.findActive(clinicId);
    }

    /** The request must name every active photo exactly once: no gaps, no strangers. */
    private void validateOrder(List<ClinicGalleryImage> active, List<Long> orderedIds) {
        if (orderedIds == null || orderedIds.size() != active.size()) {
            throw new InvalidClinicGalleryOrderException();
        }
        for (Long id : orderedIds) {
            if (id == null) {
                throw new InvalidClinicGalleryOrderException();
            }
        }
        Set<Long> requested = new HashSet<>(orderedIds);
        if (requested.size() != orderedIds.size()) {
            throw new InvalidClinicGalleryOrderException();
        }
        Set<Long> current = new HashSet<>(active.stream().map(ClinicGalleryImage::id).toList());
        if (!current.equals(requested)) {
            throw new InvalidClinicGalleryOrderException();
        }
    }
}
