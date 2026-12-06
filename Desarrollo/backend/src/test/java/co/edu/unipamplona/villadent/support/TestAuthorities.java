package co.edu.unipamplona.villadent.support;

import co.edu.unipamplona.villadent.modules.users.domain.model.Permission;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.RolePermissions;
import java.util.ArrayList;
import java.util.List;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

/** The authorities a JWT of this role carries: ROLE_* plus its atomic permissions. */
public final class TestAuthorities {

    private TestAuthorities() {
    }

    public static SimpleGrantedAuthority[] of(String roleName) {
        List<SimpleGrantedAuthority> authorities = new ArrayList<>();
        authorities.add(new SimpleGrantedAuthority("ROLE_" + roleName));
        try {
            RolePermissions.permissionsFor(Role.valueOf(roleName)).stream()
                    .map(Permission::code)
                    .map(SimpleGrantedAuthority::new)
                    .forEach(authorities::add);
        } catch (IllegalArgumentException unknownRole) {
            // A probe may use a role the domain does not know; ROLE_* is enough for it.
        }
        return authorities.toArray(SimpleGrantedAuthority[]::new);
    }
}
