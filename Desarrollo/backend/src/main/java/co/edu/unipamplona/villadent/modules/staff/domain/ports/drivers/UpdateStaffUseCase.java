package co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import java.util.Set;

public interface UpdateStaffUseCase {

    StaffSummary update(Long id, UpdateStaffCommand command);

    record UpdateStaffCommand(String name, String email, String specialty, Set<Role> roles) {

        public UpdateStaffCommand(String name, String email, String specialty) {
            this(name, email, specialty, null);
        }
    }
}
