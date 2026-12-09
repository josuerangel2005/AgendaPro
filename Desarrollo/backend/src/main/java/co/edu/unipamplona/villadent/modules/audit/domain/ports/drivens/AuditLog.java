package co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditEntry;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditPage;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditQuery;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditRecord;

import java.util.List;

/** Bitácora de una clínica. */
public interface AuditLog {

    void record(AuditEntry entry);

    AuditPage search(AuditQuery query);

    List<AuditRecord> findAll(AuditQuery query);
}
