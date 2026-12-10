package co.edu.unipamplona.villadent.shared.security;

import co.edu.unipamplona.villadent.shared.ratelimit.RateLimitDecision;
import co.edu.unipamplona.villadent.shared.ratelimit.SlidingWindowRateLimiter;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Optional;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.ObjectMapper;

/**
 * Per-clinic brake (CP-RNF07-01), next to the per-client one.
 *
 * <p>Two counters, both in memory and per instance, in one minute windows:
 *
 * <ul>
 *   <li>authenticated staff requests, keyed by clinic, so one clinic saturating its
 *       panel never spends the quota of another;</li>
 *   <li>public requests, keyed by clinic and client IP, so one visitor of one clinic
 *       site cannot exhaust the quota of that clinic for everybody, nor touch another
 *       clinic. It runs on top of the existing per-IP limits, which stay unchanged.</li>
 * </ul>
 *
 * <p>It is registered after {@link TenantResolutionFilter} (order -89, tenancy runs at
 * -90) so the clinic is already known, and after Spring Security's chain (-100) so an
 * authenticated request is already authenticated. Platform requests carry no clinic and
 * are left alone; so are the webhook and the patient manage link, which resolve their
 * clinic inside the handler. A rejection is the same {@code ProblemDetail} shape as the
 * public brake, with the message the plan fixes for this case.
 */
public class ClinicRateLimitFilter extends OncePerRequestFilter {

    static final String RATE_LIMITED = "RATE_LIMITED";
    static final String RATE_LIMITED_DETAIL =
            "Demasiadas solicitudes. Intenta de nuevo en un momento.";

    private static final String PUBLIC_PREFIX = "/api/v1/public/";
    private static final String STAFF_FAMILY = "clinic-staff|";
    private static final String PUBLIC_FAMILY = "clinic-public|";

    private final SlidingWindowRateLimiter staffRateLimiter;
    private final SlidingWindowRateLimiter publicRateLimiter;
    private final ClientIpResolver clientIpResolver;
    private final ObjectMapper objectMapper;
    private final boolean enabled;
    private final int staffPerMinute;
    private final int publicPerMinute;

    public ClinicRateLimitFilter(
            SlidingWindowRateLimiter staffRateLimiter,
            SlidingWindowRateLimiter publicRateLimiter,
            ClientIpResolver clientIpResolver,
            ObjectMapper objectMapper,
            boolean enabled,
            int staffPerMinute,
            int publicPerMinute) {
        this.staffRateLimiter = staffRateLimiter;
        this.publicRateLimiter = publicRateLimiter;
        this.clientIpResolver = clientIpResolver;
        this.objectMapper = objectMapper;
        this.enabled = enabled;
        this.staffPerMinute = staffPerMinute;
        this.publicPerMinute = publicPerMinute;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!enabled) {
            return true;
        }
        String path = request.getRequestURI();
        return path.startsWith("/error") || path.startsWith("/actuator");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        Optional<Long> clinicId = TenantContext.currentClinicId();
        if (clinicId.isEmpty()) {
            chain.doFilter(request, response);
            return;
        }
        String key = keyFor(request, clinicId.get());
        if (key == null) {
            chain.doFilter(request, response);
            return;
        }
        RateLimitDecision decision = isStaff() && !isPublicPath(request)
                ? staffRateLimiter.tryAcquire(STAFF_FAMILY + clinicId.get(), staffPerMinute)
                : publicRateLimiter.tryAcquire(
                        PUBLIC_FAMILY + clinicId.get() + "|" + clientIpResolver.resolve(request),
                        publicPerMinute);
        if (!decision.allowed()) {
            writeRateLimited(response, decision.retryAfterSeconds());
            return;
        }
        chain.doFilter(request, response);
    }

    /**
     * Returns the counter a request belongs to, or null when it is outside the two
     * families. An authenticated request to a public path still counts as public: the
     * public quota is about what the clinic site receives, not about who sends it.
     */
    private String keyFor(HttpServletRequest request, long clinicId) {
        if (isPublicPath(request)) {
            return PUBLIC_FAMILY + clinicId;
        }
        if (isStaff()) {
            return STAFF_FAMILY + clinicId;
        }
        return null;
    }

    private static boolean isPublicPath(HttpServletRequest request) {
        return request.getRequestURI().startsWith(PUBLIC_PREFIX);
    }

    private static boolean isStaff() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication instanceof JwtAuthenticationToken;
    }

    private void writeRateLimited(HttpServletResponse response, long retryAfterSeconds) throws IOException {
        ProblemDetail problemDetail = ProblemDetail.forStatusAndDetail(
                HttpStatus.TOO_MANY_REQUESTS, RATE_LIMITED_DETAIL);
        problemDetail.setTitle(RATE_LIMITED);
        problemDetail.setProperty("code", RATE_LIMITED);
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(retryAfterSeconds));
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(objectMapper.writeValueAsString(problemDetail));
    }
}
