package co.edu.unipamplona.villadent.modules.audit.domain.model;

import java.time.Instant;

/** Filtros y paginación de una consulta a la auditoría. */
public record AuditQuery(
        Instant from,
        Instant to,
        Long userId,
        String action,
        int page,
        int size) {
}
