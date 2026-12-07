package co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import java.util.Set;

public interface RegisterStaffUseCase {

    StaffSummary register(RegisterStaffCommand command);

    record RegisterStaffCommand(String name, String email, String password, Set<Role> roles, String specialty) {

        public RegisterStaffCommand(String name, String email, String password, Role role, String specialty) {
            this(name, email, password, Set.of(role), specialty);
        }
    }
}
