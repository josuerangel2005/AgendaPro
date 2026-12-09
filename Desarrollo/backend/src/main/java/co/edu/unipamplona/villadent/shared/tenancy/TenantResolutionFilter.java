package co.edu.unipamplona.villadent.shared.tenancy;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.FindClinicBySlugUseCase;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Resolves and scopes the clinic of every request before it reaches a
 * transaction. Staff requests take the clinic from their JWT; public requests
 * from X-Clinic-Slug, X-Clinic-Host or the Host header. The context is always cleared.
 */
public class TenantResolutionFilter extends OncePerRequestFilter {

    public static final String CLINIC_SLUG_HEADER = "X-Clinic-Slug";
    public static final String CLINIC_HOST_HEADER = "X-Clinic-Host";
    private static final String PLATFORM_PREFIX = "/api/v1/platform/";
    private static final String MANAGE_LINK_PREFIX = "/api/v1/public/appointments/manage/";
    private static final String LOGIN_PATH = "/api/v1/auth/login";
    private static final String SIGNUP_PREFIX = "/api/v1/public/signup";

    private final FindClinicBySlugUseCase findClinicBySlug;
    private final String platformDomain;
    private final String platformAdminDomain;
    /**
     * Fallback clinic for a public request whose Host is not a registered domain
     * and that sends neither clinic header (Vercel rewrites, the Docker
     * dev frontend and the e2e proxy all reach the API with an internal Host).
     * Empty disables the fallback (spec 9).
     *
     * <p>TODO(B1): empty this default once clinic sites consistently send a routing header; the fallback exists only until that deploy lands.
     */
    private final String defaultClinicSlug;
    /** Already normalized reserved hosts; {@link ReservedHosts#resolve(String)} supplies the default. */
    private final List<String> reservedHosts;

    public TenantResolutionFilter(
            FindClinicBySlugUseCase findClinicBySlug,
            String platformDomain,
            String platformAdminDomain,
            String defaultClinicSlug,
            List<String> reservedHosts) {
        this.findClinicBySlug = findClinicBySlug;
        this.platformDomain = platformDomain;
        this.platformAdminDomain = platformAdminDomain;
        this.defaultClinicSlug = normalizeSlug(defaultClinicSlug);
        this.reservedHosts = reservedHosts == null ? List.of() : List.copyOf(reservedHosts);
    }

    private static String normalizeSlug(String slug) {
        if (slug == null) {
            return null;
        }
        String trimmed = slug.trim();
        return trimmed.isEmpty() ? null : trimmed.toLowerCase(Locale.ROOT);
    }

    /**
     * The WhatsApp webhook is called by Meta, which sends no clinic header and whose
     * {@code Host} is not a clinic domain. The handler resolves the clinic from the
     * signed payload, so the filter must not answer 404 {@code clinic_not_found} first.
     * The literal is repeated here on purpose: {@code shared} may not depend on a
     * module's web layer.
     */
    private static final String WHATSAPP_WEBHOOK_PATH = "/api/v1/public/whatsapp/webhook";

    /** Publishes the platform hosts the client compares against, so the request needs no tenant. */
    private static final String PUBLIC_PLATFORM_PATH = "/api/v1/public/platform";

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return path.startsWith("/error")
                || path.startsWith("/actuator")
                || path.startsWith(WHATSAPP_WEBHOOK_PATH)
                || path.startsWith(PUBLIC_PLATFORM_PATH);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        try {
            TenantContext.beginRequest();
            if (resolve(request, response)) {
                chain.doFilter(request, response);
            }
        } finally {
            TenantContext.clear();
            TenantContext.endRequest();
        }
    }

    private boolean resolve(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String path = request.getRequestURI();
        Optional<Jwt> jwt = currentJwt();
        if (jwt.isPresent()) {
            if (path.startsWith(PLATFORM_PREFIX)) {
                TenantContext.set(null);
                return true;
            }
            Long jwtClinicId = clinicClaim(jwt.get());
            if (hasClinicHeader(request)) {
                Optional<Clinic> headerClinic = clinicFromHeaders(request);
                if (headerClinic.isEmpty() || jwtClinicId == null
                        || !jwtClinicId.equals(headerClinic.get().id())) {
                    return forbidden(response);
                }
                if (!headerClinic.get().active()) {
                    return inactive(response);
                }
                TenantContext.set(headerClinic.get().id());
                return true;
            }
            Optional<Clinic> hostClinic = clinicFromHost(request);
            if (hostClinic.isPresent() && jwtClinicId != null
                    && !jwtClinicId.equals(hostClinic.get().id())) {
                return forbidden(response);
            }
            if (jwtClinicId != null) {
                Optional<Clinic> jwtClinic = findClinicBySlug.findById(jwtClinicId);
                if (jwtClinic.isEmpty() || !jwtClinic.get().active()) {
                    return inactive(response);
                }
            }
            TenantContext.set(jwtClinicId);
            return true;
        }

        // Public or unauthenticated request.
        if (LOGIN_PATH.equals(path)) {
            return resolveLogin(request, response);
        }
        if (path.startsWith(MANAGE_LINK_PREFIX)) {
            // The manage link resolves its clinic from the appointment row (A6).
            TenantContext.set(null);
            return true;
        }
        if (path.startsWith(SIGNUP_PREFIX)) {
            // The public signup runs before a clinic exists: no tenant to resolve.
            TenantContext.set(null);
            return true;
        }
        Optional<Clinic> clinic = resolvePublicClinic(request);
        if (clinic.isEmpty()) {
            writeProblem(response, 404, "clinic_not_found", "No se encontró la clínica.");
            return false;
        }
        if (!clinic.get().active()) {
            writeProblem(response, 404, "clinic_not_found", "No se encontró la clínica.");
            return false;
        }
        TenantContext.set(clinic.get().id());
        return true;
    }

    /**
     * Login is the only unauthenticated endpoint that may run without a clinic:
     * the platform admin signs in on the platform host (spec 5.3). An explicit
     * slug or a clinic host keeps the per-clinic lookup, so a platform account
     * never signs in there. The platform and admin hosts select the platform
     * accounts, so clinic staff never sign in there. A missing or unknown Host
     * (local development) resolves the default clinic and marks it as the login
     * fallback, which still accepts the platform admin.
     */
    private boolean resolveLogin(HttpServletRequest request, HttpServletResponse response) throws IOException {
        if (hasClinicHeader(request)) {
            return selectLoginClinic(clinicFromHeaders(request), response);
        }
        if (isPlatformHost(request)) {
            TenantContext.set(null);
            return true;
        }
        String host = normalizedHost(request.getHeader(HttpHeaders.HOST));
        if (host != null && isReservedHost(host)) {
            return loginFallback(response);
        }
        if (host != null && isPlatformSubdomain(host)) {
            // A platform subdomain is a clinic host: an unknown label is a 404,
            // never the development default.
            return selectLoginClinic(clinicFromHost(request), response);
        }
        Optional<Clinic> hostClinic = clinicFromHost(request);
        if (hostClinic.isPresent()) {
            return selectLoginClinic(hostClinic, response);
        }
        return loginFallback(response);
    }

    private boolean loginFallback(HttpServletResponse response) {
        Optional<Clinic> fallback = findByDefaultSlug();
        if (fallback.isPresent() && fallback.get().active()) {
            TenantContext.set(fallback.get().id());
            TenantContext.setLoginFallbackClinicId(fallback.get().id());
            return true;
        }
        TenantContext.set(null);
        return true;
    }

    private boolean selectLoginClinic(Optional<Clinic> clinic, HttpServletResponse response) throws IOException {
        // A clinic of a public signup is still inactive, but its administrator has to
        // reach the login to be told that the address is not confirmed yet.
        if (clinic.isEmpty()
                || (!clinic.get().active()
                        && !findClinicBySlug.isPendingSignup(clinic.get().id()))) {
            writeProblem(response, 404, "clinic_not_found", "No se encontró la clínica.");
            return false;
        }
        TenantContext.set(clinic.get().id());
        return true;
    }

    private boolean isPlatformHost(HttpServletRequest request) {
        String host = normalizedHost(request.getHeader(HttpHeaders.HOST));
        return isPlatformHost(host);
    }

    private boolean isPlatformHost(String host) {
        return host != null && (host.equals(normalizedConfiguredHost(platformDomain))
                || host.equals(normalizedConfiguredHost(platformAdminDomain)));
    }

    private String normalizedConfiguredHost(String configuredHost) {
        if (configuredHost == null) {
            return null;
        }
        String normalized = configuredHost.trim().toLowerCase(Locale.ROOT);
        int portSeparator = normalized.indexOf(':');
        if (portSeparator >= 0) {
            normalized = normalized.substring(0, portSeparator);
        }
        return normalized.isEmpty() ? null : normalized;
    }

    private Optional<Clinic> resolvePublicClinic(HttpServletRequest request) {
        if (hasClinicHeader(request)) {
            // An explicit, unknown clinic hint never falls back to the default.
            return clinicFromHeaders(request);
        }
        if (isPlatformHost(request)) {
            // The platform host is not a clinic site.
            return Optional.empty();
        }
        String host = normalizedHost(request.getHeader(HttpHeaders.HOST));
        if (host == null) {
            return findByDefaultSlug();
        }
        if (isReservedHost(host)) {
            // A reserved host (the production proxy, for example) is never a
            // clinic site: a stale unverified row must not turn it into a 404.
            return findByDefaultSlug();
        }
        try {
            Optional<Clinic> byDomain = clinicFromVerifiedDomain(host);
            if (byDomain.isPresent()) {
                return byDomain;
            }
            if (host.endsWith(".localhost")) {
                // demo.localhost resolves the demo clinic, like login already does.
                String label = firstLabel(host);
                return label == null ? Optional.empty() : findClinicBySlug.findBySlug(label);
            }
            if (findClinicBySlug.isRegisteredDomain(host)) {
                // A registered domain that is unverified or belongs to an inactive clinic is a 404.
                return Optional.empty();
            }
            if (isPlatformSubdomain(host)) {
                // {slug}.{platform-domain}: an unknown label is a 404, never the default.
                String label = firstLabel(host);
                return label == null ? Optional.empty() : findClinicBySlug.findBySlug(label);
            }
        } catch (RuntimeException invalidHost) {
            return Optional.empty();
        }
        // Unknown Host (Vercel rewrite to *.ts.net, host.docker.internal:8080,
        // api:8080 in e2e): only the configured default clinic applies.
        return findByDefaultSlug();
    }

    private Optional<Clinic> findByDefaultSlug() {
        if (defaultClinicSlug == null) {
            return Optional.empty();
        }
        try {
            return findClinicBySlug.findBySlug(defaultClinicSlug);
        } catch (RuntimeException invalidSlug) {
            return Optional.empty();
        }
    }

    private boolean isReservedHost(String host) {
        return reservedHosts.stream().anyMatch(reserved -> host.equals(reserved)
                || host.endsWith("." + reserved));
    }

    private boolean isPlatformSubdomain(String host) {
        String base = normalizedConfiguredHost(platformDomain);
        return base != null && host.endsWith("." + base);
    }

    /**
     * Resolves a known clinic from the request Host (verified domain or
     * {@code {slug}.{platform-domain}}). An unknown host yields empty.
     */
    private Optional<Clinic> clinicFromHost(HttpServletRequest request) {
        return clinicFromHost(request.getHeader(HttpHeaders.HOST), false);
    }

    private Optional<Clinic> clinicFromHost(String rawHost, boolean customDomainOnly) {
        String host = normalizedHost(rawHost);
        if (host == null || (customDomainOnly && (isReservedHost(host) || isPlatformHost(host)
                || isPlatformSubdomain(host) || host.endsWith(".localhost")))) {
            return Optional.empty();
        }
        try {
            Optional<Clinic> byDomain = clinicFromVerifiedDomain(host);
            if (customDomainOnly || byDomain.isPresent()) {
                return byDomain;
            }
            String label = firstLabel(host);
            return label == null ? Optional.empty() : findClinicBySlug.findBySlug(label);
        } catch (RuntimeException invalidHost) {
            return Optional.empty();
        }
    }

    private Optional<Clinic> clinicFromVerifiedDomain(String host) {
        return findClinicBySlug.findByDomain(host);
    }

    private boolean hasClinicHeader(HttpServletRequest request) {
        return hasSlugHeader(request) || request.getHeader(CLINIC_HOST_HEADER) != null;
    }

    private boolean hasSlugHeader(HttpServletRequest request) {
        String slug = request.getHeader(CLINIC_SLUG_HEADER);
        return slug != null && !slug.isBlank();
    }

    private Optional<Clinic> clinicFromHeaders(HttpServletRequest request) {
        return hasSlugHeader(request) ? clinicFromSlugHeader(request)
                : clinicFromHost(request.getHeader(CLINIC_HOST_HEADER), true);
    }

    private String firstLabel(String host) {
        String label = host.contains(".") ? host.substring(0, host.indexOf('.')) : host;
        return label.isBlank() ? null : label;
    }

    private Optional<Clinic> clinicFromSlugHeader(HttpServletRequest request) {
        String slug = request.getHeader(CLINIC_SLUG_HEADER);
        if (slug == null || slug.isBlank()) {
            return Optional.empty();
        }
        try {
            return findClinicBySlug.findBySlug(slug.trim().toLowerCase(Locale.ROOT));
        } catch (RuntimeException invalidSlug) {
            return Optional.empty();
        }
    }

    private String normalizedHost(String host) {
        if (host == null || host.isBlank()) {
            return null;
        }
        String normalized = host.trim().toLowerCase(Locale.ROOT);
        int portSeparator = normalized.indexOf(':');
        if (portSeparator >= 0) {
            normalized = normalized.substring(0, portSeparator);
        }
        if (normalized.isEmpty() || normalized.equals("localhost") || normalized.equals("127.0.0.1")) {
            return null;
        }
        return normalized;
    }

    private Optional<Jwt> currentJwt() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication instanceof JwtAuthenticationToken token && token.getPrincipal() instanceof Jwt jwt) {
            return Optional.of(jwt);
        }
        return Optional.empty();
    }

    private Long clinicClaim(Jwt jwt) {
        Object claim = jwt.getClaim("clinicId");
        return claim instanceof Number number ? number.longValue() : null;
    }

    private boolean forbidden(HttpServletResponse response) throws IOException {
        writeProblem(response, 403, "forbidden", "No puedes acceder a otra clínica.");
        return false;
    }

    private boolean inactive(HttpServletResponse response) throws IOException {
        writeProblem(response, 401, "clinic_inactive", "La clínica está inactiva.");
        return false;
    }

    private void writeProblem(HttpServletResponse response, int status, String code, String detail)
            throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        String body = """
                {"type":"about:blank","title":"%s","status":%d,"detail":"%s","code":"%s"}"""
                .formatted(code.toUpperCase(Locale.ROOT), status, detail, code);
        response.getWriter().write(body);
    }
}
