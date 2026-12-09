package co.edu.unipamplona.villadent.modules.audit.application;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditQuery;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditRecord;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.ExportAuditUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens.AuditLog;

import java.util.List;

public class ExportAuditService implements ExportAuditUseCase {

    private final AuditLog clinicLog;

    public ExportAuditService(AuditLog clinicLog) {
        this.clinicLog = clinicLog;
    }

    @Override
    public List<AuditRecord> export(AuditQuery query) {
        return clinicLog.findAll(query);
    }
}
