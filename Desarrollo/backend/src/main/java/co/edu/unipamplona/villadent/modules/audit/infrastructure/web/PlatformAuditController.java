package co.edu.unipamplona.villadent.modules.audit.infrastructure.web;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditQuery;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.SearchPlatformAuditUseCase;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/platform/audit")
public class PlatformAuditController {

    private final SearchPlatformAuditUseCase searchAudit;
    private final AuditWebMapper mapper;

    public PlatformAuditController(SearchPlatformAuditUseCase searchAudit, AuditWebMapper mapper) {
        this.searchAudit = searchAudit;
        this.mapper = mapper;
    }

    @GetMapping
    public PlatformAuditPageResponse list(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long userId,
            @RequestParam(required = false) String action,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        AuditQuery query = mapper.toQuery(from, to, userId, action, page, size);
        return mapper.toPlatformResponse(searchAudit.search(query));
    }
}
