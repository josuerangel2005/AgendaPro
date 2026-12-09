package co.edu.unipamplona.villadent.modules.audit.domain.model;

import java.time.Instant;
import java.util.List;

/** Entrada leída de cualquiera de las dos bitácoras. */
public record AuditRecord(
        Long id,
        Instant occurredAt,
        ActorType actorType,
        Long userId,
        String userName,
        List<String> roles,
        AuditAction action,
        AuditTargetType targetType,
        String targetId,
        String ip,
        Long targetClinicId,
        String targetClinicSlug) {

    public AuditRecord {
        roles = roles == null ? List.of() : List.copyOf(roles);
    }
}
