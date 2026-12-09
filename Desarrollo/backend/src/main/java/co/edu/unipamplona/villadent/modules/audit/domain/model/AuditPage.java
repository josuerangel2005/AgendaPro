package co.edu.unipamplona.villadent.modules.audit.domain.model;

import java.util.List;

/** Página de resultados de auditoría. */
public record AuditPage(
        List<AuditRecord> items,
        int page,
        int size,
        long totalElements,
        int totalPages) {

    public AuditPage {
        items = items == null ? List.of() : List.copyOf(items);
    }
}
