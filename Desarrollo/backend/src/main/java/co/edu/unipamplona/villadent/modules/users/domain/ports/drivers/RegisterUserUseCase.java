package co.edu.unipamplona.villadent.modules.users.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import java.util.Set;

public interface RegisterUserUseCase {

    UserSummary register(RegisterUserCommand command);

    record RegisterUserCommand(String name, String email, String password, Set<Role> roles) {

        public RegisterUserCommand(String name, String email, String password, Role role) {
            this(name, email, password, Set.of(role));
        }
    }
}
