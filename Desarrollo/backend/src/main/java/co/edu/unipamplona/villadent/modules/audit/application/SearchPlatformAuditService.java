package co.edu.unipamplona.villadent.modules.audit.application;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditPage;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditQuery;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.SearchPlatformAuditUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens.PlatformAuditLog;

public class SearchPlatformAuditService implements SearchPlatformAuditUseCase {

    private final PlatformAuditLog platformLog;

    public SearchPlatformAuditService(PlatformAuditLog platformLog) {
        this.platformLog = platformLog;
    }

    @Override
    public AuditPage search(AuditQuery query) {
        return platformLog.search(query);
    }
}
