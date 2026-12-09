package co.edu.unipamplona.villadent.modules.audit.infrastructure.web;

import java.util.List;

public record PlatformAuditPageResponse(
        List<PlatformAuditResponse> items,
        int page,
        int size,
        long totalElements,
        int totalPages) {
}
