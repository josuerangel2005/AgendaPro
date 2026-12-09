package co.edu.unipamplona.villadent.modules.patients.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.patients.domain.model.DataAuthorization;
import co.edu.unipamplona.villadent.shared.config.CentralMapperConfig;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;

@Mapper(config = CentralMapperConfig.class)
public interface DataAuthorizationPersistenceMapper {

    @Mapping(target = "id", expression = "java(authorization.id())")
    @Mapping(target = "patientId", expression = "java(authorization.patientId())")
    @Mapping(target = "appointmentId", expression = "java(authorization.appointmentId())")
    @Mapping(target = "whatsapp", expression = "java(authorization.whatsapp())")
    @Mapping(target = "policyVersion", expression = "java(authorization.policyVersion())")
    @Mapping(target = "grantedAt", expression = "java(authorization.grantedAt())")
    void updateEntity(DataAuthorization authorization, @MappingTarget DataAuthorizationJpaEntity entity);

    @Mapping(target = "id", source = "entity.id")
    @Mapping(target = "patientId", source = "entity.patientId")
    @Mapping(target = "appointmentId", source = "entity.appointmentId")
    @Mapping(target = "whatsapp", source = "entity.whatsapp")
    @Mapping(target = "policyVersion", source = "entity.policyVersion")
    @Mapping(target = "grantedAt", source = "entity.grantedAt")
    DataAuthorization toDomain(DataAuthorizationJpaEntity entity);
}
