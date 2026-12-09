package co.edu.unipamplona.villadent.modules.audit.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditEntry;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditRecord;
import co.edu.unipamplona.villadent.shared.config.CentralMapperConfig;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import java.util.ArrayList;
import java.util.List;

@Mapper(config = CentralMapperConfig.class)
public interface AuditEntryPersistenceMapper {

    @Mapping(target = "targetClinicId", ignore = true)
    @Mapping(target = "targetClinicSlug", ignore = true)
    AuditRecord toDomain(AuditEntryJpaEntity entity);

    @Mapping(target = "id", ignore = true)
    AuditEntryJpaEntity toEntity(AuditEntry entry);

    default AuditAction fromActionCode(String code) {
        return AuditAction.fromCode(code)
                .orElseThrow(() -> new IllegalStateException("Acción de auditoría desconocida: " + code));
    }

    default String toActionCode(AuditAction action) {
        return action == null ? null : action.code();
    }

    default List<String> splitRoles(String roles) {
        if (roles == null || roles.isBlank()) {
            return List.of();
        }
        List<String> values = new ArrayList<>();
        for (String role : roles.split(",")) {
            String trimmed = role.trim();
            if (!trimmed.isEmpty()) {
                values.add(trimmed);
            }
        }
        return List.copyOf(values);
    }

    default String joinRoles(List<String> roles) {
        return roles == null || roles.isEmpty() ? null : String.join(",", roles);
    }
}
