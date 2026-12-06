package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ImagenClinicaJpaRepository extends JpaRepository<ImagenClinicaJpaEntity, Long> {

    List<ImagenClinicaJpaEntity> findByClinicIdAndActiveTrueOrderByPositionAscIdAsc(Long clinicId);

    long countByClinicIdAndActiveTrue(Long clinicId);

    Optional<ImagenClinicaJpaEntity> findByIdAndClinicIdAndActiveTrue(Long id, Long clinicId);
}
