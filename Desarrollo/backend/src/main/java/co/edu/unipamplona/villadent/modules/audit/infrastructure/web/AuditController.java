package co.edu.unipamplona.villadent.modules.audit.infrastructure.web;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditQuery;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditRecord;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.AuditCatalogUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.ExportAuditUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.SearchAuditUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.FindClinicBySlugUseCase;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/audit")
public class AuditController {

    private static final MediaType CSV = MediaType.parseMediaType("text/csv;charset=UTF-8");

    private final SearchAuditUseCase searchAudit;
    private final ExportAuditUseCase exportAudit;
    private final AuditCatalogUseCase catalog;
    private final FindClinicBySlugUseCase clinics;
    private final AuditWebMapper mapper;

    public AuditController(
            SearchAuditUseCase searchAudit,
            ExportAuditUseCase exportAudit,
            AuditCatalogUseCase catalog,
            FindClinicBySlugUseCase clinics,
            AuditWebMapper mapper) {
        this.searchAudit = searchAudit;
        this.exportAudit = exportAudit;
        this.catalog = catalog;
        this.clinics = clinics;
        this.mapper = mapper;
    }

    @GetMapping
    public AuditPageResponse list(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long userId,
            @RequestParam(required = false) String action,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        AuditQuery query = mapper.toQuery(from, to, userId, action, page, size);
        return mapper.toResponse(searchAudit.search(query));
    }

    @GetMapping("/export.csv")
    public ResponseEntity<String> exportCsv(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long userId,
            @RequestParam(required = false) String action) {
        AuditQuery query = mapper.toQuery(from, to, userId, action, 0, 20);
        List<AuditRecord> records = exportAudit.export(query);
        String slug = clinics.findById(TenantContext.requireClinicId())
                .map(clinic -> clinic.slug().value())
                .orElse("clinica");
        String filename = "auditoria-" + slug
                + "-" + (from == null ? "inicio" : from)
                + "-" + (to == null ? "fin" : to) + ".csv";
        return ResponseEntity.ok()
                .contentType(CSV)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(filename, StandardCharsets.UTF_8).build().toString())
                .body(AuditCsvWriter.write(records));
    }

    @GetMapping("/actions")
    public List<AuditActionResponse> actions() {
        return catalog.clinicActions().stream().map(mapper::toResponse).toList();
    }

    @GetMapping("/users")
    public List<AuditUserResponse> users() {
        return catalog.users().stream().map(mapper::toResponse).toList();
    }
}
