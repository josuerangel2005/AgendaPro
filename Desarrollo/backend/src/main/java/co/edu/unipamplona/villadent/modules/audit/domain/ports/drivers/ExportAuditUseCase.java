package co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditQuery;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditRecord;

import java.util.List;

/** Exportación completa (sin paginar) de la bitácora de la clínica. */
public interface ExportAuditUseCase {

    List<AuditRecord> export(AuditQuery query);
}
