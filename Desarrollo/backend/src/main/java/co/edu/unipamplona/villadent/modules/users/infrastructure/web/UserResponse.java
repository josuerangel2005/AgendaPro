package co.edu.unipamplona.villadent.modules.users.infrastructure.web;

import co.edu.unipamplona.villadent.modules.users.domain.model.Permission;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.RolePermissions;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.Set;

public record UserResponse(
        Long id,
        String name,
        String email,
        Set<Role> roles,
        List<String> permissions,
        boolean active) {

    public UserResponse(Long id, String name, String email, Role role, boolean active) {
        this(id, name, email, Set.of(role), permissionCodes(Set.of(role)), active);
    }

    /** Primary role kept for callers that still need a single value. */
    @JsonProperty("role")
    public Role role() {
        return roles == null || roles.isEmpty() ? null : roles.iterator().next();
    }

    private static List<String> permissionCodes(Set<Role> roles) {
        return RolePermissions.permissionsFor(roles).stream()
                .map(Permission::code)
                .sorted()
                .toList();
    }
}
