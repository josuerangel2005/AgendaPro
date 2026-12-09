package co.edu.unipamplona.villadent.modules.audit.infrastructure.config;

import co.edu.unipamplona.villadent.modules.audit.application.AuditCatalogService;
import co.edu.unipamplona.villadent.modules.audit.application.ExportAuditService;
import co.edu.unipamplona.villadent.modules.audit.application.RecordAuditEntryService;
import co.edu.unipamplona.villadent.modules.audit.application.SearchAuditService;
import co.edu.unipamplona.villadent.modules.audit.application.SearchPlatformAuditService;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.AuditCatalogUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.ExportAuditUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.SearchAuditUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.SearchPlatformAuditUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens.AuditContextPort;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens.AuditLog;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens.PlatformAuditLog;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.ListUsersUseCase;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

@Configuration
public class AuditConfig {

    @Bean
    public RecordAuditEntryUseCase recordAuditEntryUseCase(
            AuditLog clinicAuditLog,
            PlatformAuditLog platformAuditLog,
            AuditContextPort auditContext,
            Clock clock) {
        return new RecordAuditEntryService(clinicAuditLog, platformAuditLog, auditContext, clock);
    }

    @Bean
    public SearchAuditUseCase searchAuditUseCase(AuditLog clinicAuditLog) {
        return new SearchAuditService(clinicAuditLog);
    }

    @Bean
    public ExportAuditUseCase exportAuditUseCase(AuditLog clinicAuditLog) {
        return new ExportAuditService(clinicAuditLog);
    }

    @Bean
    public AuditCatalogUseCase auditCatalogUseCase(ListUsersUseCase listUsersUseCase) {
        return new AuditCatalogService(listUsersUseCase);
    }

    @Bean
    public SearchPlatformAuditUseCase searchPlatformAuditUseCase(PlatformAuditLog platformAuditLog) {
        return new SearchPlatformAuditService(platformAuditLog);
    }
}
