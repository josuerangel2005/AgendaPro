package co.edu.unipamplona.villadent.modules.users.infrastructure.security;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.shared.error.ProblemDetailAuthenticationEntryPoint;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import tools.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.web.filter.OncePerRequestFilter;

/** Checks session revocation and the temporary-password gate with one account lookup. */
public class MustChangePasswordFilter extends OncePerRequestFilter {

    public static final String CODE = "PASSWORD_CHANGE_REQUIRED";
    public static final String MESSAGE = "Debes cambiar tu contraseña temporal.";

    private static final String CHANGE_PASSWORD_PATH = "/api/v1/auth/password";

    private final UserRepository users;
    private final ObjectMapper objectMapper;

    private final ProblemDetailAuthenticationEntryPoint entryPoint;
    private final DefaultBearerTokenResolver bearerTokens = new DefaultBearerTokenResolver();

    public MustChangePasswordFilter(UserRepository users, ObjectMapper objectMapper,
            ProblemDetailAuthenticationEntryPoint entryPoint) {
        this.users = users;
        this.objectMapper = objectMapper;
        this.entryPoint = entryPoint;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!(authentication instanceof JwtAuthenticationToken token)
                || !token.getToken().getTokenValue().equals(bearerTokens.resolve(request))) {
            chain.doFilter(request, response);
            return;
        }

        User user = findAccount(token);
        Object version = token.getToken().getClaims().getOrDefault("sv", 0);
        if (user == null || !matchesVersion(version, user.sessionVersion())) {
            SecurityContextHolder.clearContext();
            entryPoint.commence(request, response, new BadCredentialsException("Invalid session"));
            return;
        }

        if (user.mustChangePassword() && !isAllowed(request)) {
            writeChangeRequired(response);
            return;
        }
        chain.doFilter(request, response);
    }

    private boolean isAllowed(HttpServletRequest request) {
        return "OPTIONS".equalsIgnoreCase(request.getMethod())
                || ("PUT".equalsIgnoreCase(request.getMethod())
                    && CHANGE_PASSWORD_PATH.equals(request.getRequestURI()));
    }

    private User findAccount(JwtAuthenticationToken token) {
        if (!(token.getToken().getClaim("userId") instanceof Number userId)) {
            return null;
        }
        if (isPlatform(token)) {
            return users.findByClinicAndId(null, userId.longValue()).orElse(null);
        }
        // The signed tenant is needed here: authorization precedes request tenant resolution.
        if (token.getToken().getClaim("clinicId") instanceof Number clinicId) {
            return users.findByIdInClinic(clinicId.longValue(), userId.longValue()).orElse(null);
        }
        return null;
    }

    private boolean isPlatform(JwtAuthenticationToken token) {
        if (Role.PLATAFORMA.name().equals(token.getToken().getClaimAsString("role"))) {
            return true;
        }
        java.util.List<String> roles = token.getToken().getClaimAsStringList("roles");
        return roles != null && roles.contains(Role.PLATAFORMA.name());
    }

    private boolean matchesVersion(Object claim, int currentVersion) {
        return (claim instanceof Integer || claim instanceof Long)
                && ((Number) claim).longValue() == currentVersion;
    }

    private void writeChangeRequired(HttpServletResponse response) throws IOException {
        ProblemDetail problemDetail =
                ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, MESSAGE);
        problemDetail.setTitle(CODE);
        problemDetail.setProperty("code", CODE);
        response.setStatus(HttpStatus.FORBIDDEN.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(objectMapper.writeValueAsString(problemDetail));
    }
}
