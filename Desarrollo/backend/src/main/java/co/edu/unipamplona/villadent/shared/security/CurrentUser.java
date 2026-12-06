package co.edu.unipamplona.villadent.shared.security;

import java.util.List;
import java.util.Set;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

/**
 * Typed access to the authenticated staff member carried by the request JWT.
 */
@Component
public class CurrentUser {

    public long userId() {
        Object claim = jwt().getClaim("userId");
        if (claim instanceof Number number) {
            return number.longValue();
        }
        throw new IllegalStateException("El token no identifica al usuario.");
    }

    public String role() {
        return jwt().getClaimAsString("role");
    }

    public Set<String> roles() {
        List<String> roles = jwt().getClaimAsStringList("roles");
        if (roles != null && !roles.isEmpty()) {
            return Set.copyOf(roles);
        }
        String legacyRole = jwt().getClaimAsString("role");
        return legacyRole == null ? Set.of() : Set.of(legacyRole);
    }

    public Set<String> permissions() {
        List<String> permissions = jwt().getClaimAsStringList("permissions");
        return permissions == null ? Set.of() : Set.copyOf(permissions);
    }

    public boolean hasPermission(String permission) {
        return permissions().contains(permission);
    }

    public Long clinicId() {
        Object claim = jwt().getClaim("clinicId");
        return claim instanceof Number number ? number.longValue() : null;
    }

    public boolean isDentist() {
        return roles().contains("ODONTOLOGO");
    }

    private Jwt jwt() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication instanceof JwtAuthenticationToken token && token.getPrincipal() instanceof Jwt jwt) {
            return jwt;
        }
        throw new IllegalStateException("No hay un usuario autenticado en el contexto.");
    }
}
