package co.edu.unipamplona.villadent.modules.users.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import java.util.Set;

/** User data safe to cross a module or port boundary: never includes the password hash. */
public record UserSummary(
        Long id,
        String name,
        String email,
        Set<Role> roles,
        boolean active,
        boolean emailVerified) {

    /** Primary role kept for callers that still need a single value. */
    public Role role() {
        return roles == null || roles.isEmpty() ? null : roles.iterator().next();
    }
}
