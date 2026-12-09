package co.edu.unipamplona.villadent.modules.audit.application;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditUserOption;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.AuditCatalogUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.ListUsersUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.UserSummary;

import java.util.List;

public class AuditCatalogService implements AuditCatalogUseCase {

    private final ListUsersUseCase users;

    public AuditCatalogService(ListUsersUseCase users) {
        this.users = users;
    }

    @Override
    public List<AuditAction> clinicActions() {
        return AuditAction.clinicActions();
    }

    @Override
    public List<AuditUserOption> users() {
        return users.list().stream()
                .map(this::toOption)
                .toList();
    }

    private AuditUserOption toOption(UserSummary user) {
        return new AuditUserOption(user.id(), user.name());
    }
}
