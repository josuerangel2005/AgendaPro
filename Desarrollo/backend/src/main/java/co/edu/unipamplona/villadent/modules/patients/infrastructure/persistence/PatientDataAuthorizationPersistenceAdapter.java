package co.edu.unipamplona.villadent.modules.patients.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.patients.domain.model.DataAuthorization;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.PatientDataAuthorizationRepository;
import java.util.List;
import org.springframework.stereotype.Repository;

@Repository
public class PatientDataAuthorizationPersistenceAdapter implements PatientDataAuthorizationRepository {

    private final DataAuthorizationJpaRepository authorizations;
    private final DataAuthorizationPersistenceMapper mapper;

    public PatientDataAuthorizationPersistenceAdapter(
            DataAuthorizationJpaRepository authorizations,
            DataAuthorizationPersistenceMapper mapper) {
        this.authorizations = authorizations;
        this.mapper = mapper;
    }

    @Override
    public DataAuthorization save(DataAuthorization authorization) {
        DataAuthorizationJpaEntity entity = new DataAuthorizationJpaEntity();
        mapper.updateEntity(authorization, entity);
        return mapper.toDomain(authorizations.save(entity));
    }

    @Override
    public List<DataAuthorization> findByPatientId(Long patientId) {
        return authorizations.findByPatientIdOrderByGrantedAtAsc(patientId)
                .stream()
                .map(mapper::toDomain)
                .toList();
    }
}
