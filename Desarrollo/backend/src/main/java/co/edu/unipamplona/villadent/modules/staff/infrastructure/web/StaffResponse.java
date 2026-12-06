package co.edu.unipamplona.villadent.modules.staff.infrastructure.web;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.Set;

/** One row of the admin staff panel. `dentistId`/`specialty` are null for auxiliares. */
public record StaffResponse(Long id, String name, String email, Set<Role> roles, boolean active,
                            Long dentistId, String specialty, boolean emailVerified) {

    public StaffResponse(Long id, String name, String email, Role role, boolean active,
                         Long dentistId, String specialty, boolean emailVerified) {
        this(id, name, email, Set.of(role), active, dentistId, specialty, emailVerified);
    }

    /** Primary role kept for callers that still need a single value. */
    @JsonProperty("role")
    public Role role() {
        return roles == null || roles.isEmpty() ? null : roles.iterator().next();
    }
}
