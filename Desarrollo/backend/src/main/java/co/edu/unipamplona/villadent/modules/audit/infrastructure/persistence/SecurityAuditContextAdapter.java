package co.edu.unipamplona.villadent.modules.audit.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditActor;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens.AuditContextPort;
import co.edu.unipamplona.villadent.shared.security.ClientIpResolver;
import co.edu.unipamplona.villadent.shared.security.CurrentUser;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.List;
import java.util.Optional;

@Component
public class SecurityAuditContextAdapter implements AuditContextPort {

    private final CurrentUser currentUser;
    private final ClientIpResolver ipResolver;
    private final JdbcTemplate platformJdbc;

    public SecurityAuditContextAdapter(
            CurrentUser currentUser,
            ClientIpResolver ipResolver,
            @Qualifier("platformJdbcTemplate") JdbcTemplate platformJdbc) {
        this.currentUser = currentUser;
        this.ipResolver = ipResolver;
        this.platformJdbc = platformJdbc;
    }

    @Override
    public Optional<AuditActor> currentActor() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!(authentication instanceof JwtAuthenticationToken)) {
            return Optional.empty();
        }
        try {
            long userId = currentUser.userId();
            List<String> roles = currentUser.roles().stream().sorted().toList();
            return Optional.of(new AuditActor(
                    co.edu.unipamplona.villadent.modules.audit.domain.model.ActorType.STAFF,
                    userId,
                    nameOf(userId),
                    roles,
                    currentIp()));
        } catch (RuntimeException exception) {
            return Optional.empty();
        }
    }

    @Override
    public String currentIp() {
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes)) {
            return null;
        }
        HttpServletRequest request = attributes.getRequest();
        return request == null ? null : ipResolver.resolve(request);
    }

    @Override
    public Optional<Long> currentClinicId() {
        return TenantContext.currentClinicId();
    }

    private String nameOf(long userId) {
        List<String> names = platformJdbc.query(
                "select nombre from usuarios where id_usuario = ?",
                (rs, rowNum) -> rs.getString("nombre"),
                userId);
        return names.isEmpty() ? null : names.get(0);
    }
}
