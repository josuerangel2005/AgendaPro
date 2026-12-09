package co.edu.unipamplona.villadent.modules.patients.infrastructure.persistence;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DataAuthorizationJpaRepository extends JpaRepository<DataAuthorizationJpaEntity, Long> {

    List<DataAuthorizationJpaEntity> findByPatientIdOrderByGrantedAtAsc(Long patientId);
}
