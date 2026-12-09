package co.edu.unipamplona.villadent.modules.audit.infrastructure.web;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditPage;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditQuery;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditRecord;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditUserOption;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

@Component
public class AuditWebMapper {

    private static final ZoneId BOGOTA = ZoneId.of("America/Bogota");
    private static final int DEFAULT_SIZE = 20;
    private static final int MAX_SIZE = 100;

    public AuditQuery toQuery(
            LocalDate from, LocalDate to, Long userId, String action, int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = size <= 0 ? DEFAULT_SIZE : Math.min(size, MAX_SIZE);
        return new AuditQuery(
                from == null ? null : from.atStartOfDay(BOGOTA).toInstant(),
                to == null ? null : to.plusDays(1).atStartOfDay(BOGOTA).toInstant(),
                userId,
                action == null || action.isBlank() ? null : action,
                safePage,
                safeSize);
    }

    public AuditPageResponse toResponse(AuditPage page) {
        List<AuditResponse> items = page.items().stream()
                .map(this::toResponse)
                .toList();
        return new AuditPageResponse(items, page.page(), page.size(), page.totalElements(), page.totalPages());
    }

    public PlatformAuditPageResponse toPlatformResponse(AuditPage page) {
        List<PlatformAuditResponse> items = page.items().stream()
                .map(this::toPlatformResponse)
                .toList();
        return new PlatformAuditPageResponse(
                items, page.page(), page.size(), page.totalElements(), page.totalPages());
    }

    public AuditResponse toResponse(AuditRecord record) {
        return new AuditResponse(
                record.id(),
                record.occurredAt(),
                record.actorType().name(),
                record.userId(),
                record.userName(),
                record.roles(),
                record.action().code(),
                record.targetType().name(),
                record.targetId(),
                record.ip());
    }

    public PlatformAuditResponse toPlatformResponse(AuditRecord record) {
        return new PlatformAuditResponse(
                record.id(),
                record.occurredAt(),
                record.actorType().name(),
                record.userId(),
                record.userName(),
                record.roles(),
                record.action().code(),
                record.targetType().name(),
                record.targetId(),
                record.ip(),
                record.targetClinicId(),
                record.targetClinicSlug());
    }

    public AuditActionResponse toResponse(AuditAction action) {
        return new AuditActionResponse(action.code(), action.label());
    }

    public AuditUserResponse toResponse(AuditUserOption option) {
        return new AuditUserResponse(option.id(), option.name());
    }
}
