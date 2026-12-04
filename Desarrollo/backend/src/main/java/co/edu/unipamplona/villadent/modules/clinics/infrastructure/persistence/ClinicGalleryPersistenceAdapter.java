package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicGalleryImageNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryRepository;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Repository;

@Repository
public class ClinicGalleryPersistenceAdapter implements ClinicGalleryRepository {

    private final ImagenClinicaJpaRepository images;
    private final ClinicGalleryPersistenceMapper mapper;

    public ClinicGalleryPersistenceAdapter(
            ImagenClinicaJpaRepository images, ClinicGalleryPersistenceMapper mapper) {
        this.images = images;
        this.mapper = mapper;
    }

    @Override
    public List<ClinicGalleryImage> findActive(Long clinicId) {
        return images.findByClinicIdAndActiveTrueOrderByPositionAscIdAsc(clinicId).stream()
                .map(mapper::toDomain)
                .toList();
    }

    @Override
    public long countActive(Long clinicId) {
        return images.countByClinicIdAndActiveTrue(clinicId);
    }

    @Override
    public Optional<ClinicGalleryImage> findActiveById(Long clinicId, long imageId) {
        return images.findByIdAndClinicIdAndActiveTrue(imageId, clinicId).map(mapper::toDomain);
    }

    @Override
    public ClinicGalleryImage add(
            Long clinicId, String url, String publicId, String alt, int position) {
        ImagenClinicaJpaEntity entity = new ImagenClinicaJpaEntity();
        entity.setClinicId(clinicId);
        entity.setUrl(url);
        entity.setPublicId(publicId);
        entity.setAlt(alt);
        entity.setPosition((short) position);
        entity.setActive(true);
        return mapper.toDomain(images.save(entity));
    }

    @Override
    public void updateAlt(Long clinicId, long imageId, String alt) {
        ImagenClinicaJpaEntity entity = activeEntity(clinicId, imageId);
        entity.setAlt(alt);
        images.save(entity);
    }

    @Override
    public void deactivate(Long clinicId, long imageId) {
        ImagenClinicaJpaEntity entity = activeEntity(clinicId, imageId);
        entity.setActive(false);
        images.save(entity);
    }

    @Override
    public void saveOrder(Long clinicId, List<Long> orderedIds) {
        for (int position = 0; position < orderedIds.size(); position++) {
            ImagenClinicaJpaEntity entity = activeEntity(clinicId, orderedIds.get(position));
            entity.setPosition((short) position);
            images.save(entity);
        }
    }

    private ImagenClinicaJpaEntity activeEntity(Long clinicId, long imageId) {
        return images.findByIdAndClinicIdAndActiveTrue(imageId, clinicId)
                .orElseThrow(ClinicGalleryImageNotFoundException::new);
    }
}
