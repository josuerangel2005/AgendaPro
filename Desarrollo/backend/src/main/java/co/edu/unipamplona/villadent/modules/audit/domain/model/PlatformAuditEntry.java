package co.edu.unipamplona.villadent.modules.audit.domain.model;

import java.time.Instant;
import java.util.List;

/** Entrada por registrar en la bitácora de la plataforma. */
public record PlatformAuditEntry(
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

    public PlatformAuditEntry {
        roles = roles == null ? List.of() : List.copyOf(roles);
    }
}
