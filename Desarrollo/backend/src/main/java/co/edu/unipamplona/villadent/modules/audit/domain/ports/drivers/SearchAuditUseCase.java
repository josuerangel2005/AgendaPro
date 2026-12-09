package co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditPage;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditQuery;

/** Consulta paginada de la bitácora de la clínica. */
public interface SearchAuditUseCase {

    AuditPage search(AuditQuery query);
}
