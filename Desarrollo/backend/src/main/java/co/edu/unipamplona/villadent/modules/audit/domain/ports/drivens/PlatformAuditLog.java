package co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditPage;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditQuery;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditRecord;
import co.edu.unipamplona.villadent.modules.audit.domain.model.PlatformAuditEntry;

import java.util.List;

/** Bitácora de la plataforma; sobrevive a la eliminación de una clínica. */
public interface PlatformAuditLog {

    void record(PlatformAuditEntry entry);

    AuditPage search(AuditQuery query);

    List<AuditRecord> findAll(AuditQuery query);
}
