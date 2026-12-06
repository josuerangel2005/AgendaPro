package co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import java.util.Set;

/**
 * One staff member as the admin panel needs it: the user account plus, for an
 * odontólogo, the linked dentist record.
 */
public record StaffSummary(Long id, String name, String email, Set<Role> roles, boolean active,
                           Long dentistId, String specialty, boolean emailVerified) {

    public StaffSummary(Long id, String name, String email, Role role, boolean active,
                        Long dentistId, String specialty, boolean emailVerified) {
        this(id, name, email, Set.of(role), active, dentistId, specialty, emailVerified);
    }

    /** Primary role kept for callers that still need a single value. */
    public Role role() {
        return roles == null || roles.isEmpty() ? null : roles.iterator().next();
    }
}
