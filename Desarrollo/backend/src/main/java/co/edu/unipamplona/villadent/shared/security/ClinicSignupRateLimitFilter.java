package co.edu.unipamplona.villadent.shared.security;

import co.edu.unipamplona.villadent.shared.ratelimit.RateLimitDecision;
import co.edu.unipamplona.villadent.shared.ratelimit.SlidingWindowRateLimiter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.ObjectMapper;

/**
 * Brake on the public clinic signup and its resend.
 *
 * <p>Both create work that reaches a third party (a database row and an email), so they
 * are counted per client address in one hourly window. The message differs from the
 * generic one on purpose: here the caller is telling us about a clinic, and the answer
 * has to name the retry instead of sounding like a plain flood.
 */
public class ClinicSignupRateLimitFilter extends OncePerRequestFilter {

    static final String SIGNUP_PATH = "/api/v1/public/signup";
    static final String RESEND_PATH = "/api/v1/public/signup/resend";

    static final String RATE_LIMITED = "RATE_LIMITED";
    static final String RATE_LIMITED_DETAIL = "Demasiados intentos. Intenta de nuevo más tarde.";

    private static final String FAMILY = "clinic-signup";

    private final ClientIpResolver clientIpResolver;
    private final ObjectMapper objectMapper;
    private final SlidingWindowRateLimiter limiter;
    private final boolean enabled;
    private final int limit;

    public ClinicSignupRateLimitFilter(
            ClientIpResolver clientIpResolver,
            ObjectMapper objectMapper,
            SlidingWindowRateLimiter limiter,
            boolean enabled,
            int limit) {
        this.clientIpResolver = clientIpResolver;
        this.objectMapper = objectMapper;
        this.limiter = limiter;
        this.enabled = enabled;
        this.limit = limit;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !enabled || !isCounted(request);
    }

    private boolean isCounted(HttpServletRequest request) {
        String path = request.getRequestURI();
        return HttpMethod.POST.matches(request.getMethod())
                && (SIGNUP_PATH.equals(path) || RESEND_PATH.equals(path));
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        String clientIp = clientIpResolver.resolve(request);
        RateLimitDecision decision = limiter.tryAcquire(FAMILY + "|" + clientIp, limit);
        if (!decision.allowed()) {
            writeRateLimited(response, decision.retryAfterSeconds());
            return;
        }
        chain.doFilter(request, response);
    }

    private void writeRateLimited(HttpServletResponse response, long retryAfterSeconds)
            throws IOException {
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
