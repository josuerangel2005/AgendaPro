package co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditUserOption;

import java.util.List;

/** Catálogos que alimentan los filtros del registro de auditoría. */
public interface AuditCatalogUseCase {

    List<AuditAction> clinicActions();

    List<AuditUserOption> users();
}
