package co.edu.unipamplona.villadent.modules.audit.domain.model;

import java.time.Instant;
import java.util.List;

/** Entrada por registrar en la bitácora de una clínica. */
public record AuditEntry(
        Instant occurredAt,
        ActorType actorType,
        Long userId,
        String userName,
        List<String> roles,
        AuditAction action,
        AuditTargetType targetType,
        String targetId,
        String ip,
        Long clinicId) {

    public AuditEntry {
        roles = roles == null ? List.of() : List.copyOf(roles);
    }
}
