package co.edu.unipamplona.villadent.modules.audit.application;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditPage;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditQuery;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.SearchAuditUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens.AuditLog;

public class SearchAuditService implements SearchAuditUseCase {

    private final AuditLog clinicLog;

    public SearchAuditService(AuditLog clinicLog) {
        this.clinicLog = clinicLog;
    }

    @Override
    public AuditPage search(AuditQuery query) {
        return clinicLog.search(query);
    }
}
