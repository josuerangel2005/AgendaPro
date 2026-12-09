package co.edu.unipamplona.villadent.modules.audit.infrastructure.web;

import java.time.Instant;
import java.util.List;

public record PlatformAuditResponse(
        Long id,
        Instant occurredAt,
        String actorType,
        Long userId,
        String userName,
        List<String> roles,
        String action,
        String targetType,
        String targetId,
        String ip,
        Long targetClinicId,
        String targetClinicSlug) {
}
