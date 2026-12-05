package co.edu.unipamplona.villadent.modules.users.application;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.SetUserActiveUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.UserSummary;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.shared.error.ConflictException;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import org.springframework.transaction.annotation.Transactional;

public class SetUserActiveService implements SetUserActiveUseCase {

    private final UserRepository users;

    public SetUserActiveService(UserRepository users) {
        this.users = users;
    }

    @Override
    @Transactional
    public UserSummary setActive(Long id, boolean active) {
        User user = users.findById(id)
                .orElseThrow(() -> new NotFoundException("No se encontró el usuario."));
        if (!active && user.isActive() && user.hasRole(Role.ADMIN)
                && !users.existsOtherActiveAdmin(id)) {
            throw new ConflictException("LAST_ADMIN_CANNOT_BE_DEACTIVATED",
                    "No puedes desactivar al último administrador de la clínica.");
        }
        return RegisterUserService.toSummary(users.save(user.changeActive(active)));
    }
}
