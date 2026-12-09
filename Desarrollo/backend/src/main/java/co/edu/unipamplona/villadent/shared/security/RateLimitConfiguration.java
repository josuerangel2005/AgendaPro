package co.edu.unipamplona.villadent.shared.security;

import co.edu.unipamplona.villadent.shared.ratelimit.SlidingWindowRateLimiter;
import java.time.Clock;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.ObjectMapper;

/**
 * Wires the brake on the entry points that need no account: the two public ones
 * ({@code POST /api/v1/public/appointments} and {@code GET /api/v1/public/availability},
 * per hour) and the challenge of the second factor
 * ({@code POST /api/v1/auth/login/mfa}, per minute).
 */
@Configuration
public class RateLimitConfiguration {

    /**
     * Spring Security's chain runs at -100 and tenancy resolution at -90. The brake runs
     * right after security and before the clinic lookup, so a rejected request never
     * costs a database round trip.
     */
    private static final int RATE_LIMIT_FILTER_ORDER = -95;

    /** Both public quotas are per hour, the window of the counter. */
    private static final Duration PUBLIC_WINDOW = Duration.ofHours(1);

    /**
     * The second factor is counted per minute: a six digit code has 30 seconds of life
     * per step and the challenge lives five minutes, so a per hour quota would let an
     * attacker guess hundreds of codes inside one challenge.
     */
    private static final Duration MFA_WINDOW = Duration.ofMinutes(1);

    @Bean
    public SlidingWindowRateLimiter publicEndpointRateLimiter(Clock clock) {
        return new SlidingWindowRateLimiter(clock, PUBLIC_WINDOW);
    }

    /**
     * Its own counter and its own window, not a second key of the public one: the two
     * families must not share a quota.
     */
    @Bean
    public SlidingWindowRateLimiter mfaChallengeRateLimiter(Clock clock) {
        return new SlidingWindowRateLimiter(clock, MFA_WINDOW);
    }

    @Bean
    public PublicEndpointRateLimitFilter publicEndpointRateLimitFilter(
            SlidingWindowRateLimiter publicEndpointRateLimiter,
            SlidingWindowRateLimiter mfaChallengeRateLimiter,
            ClientIpResolver clientIpResolver,
            ObjectMapper objectMapper,
            @Value("${app.rate-limit.enabled:true}") boolean enabled,
            @Value("${app.rate-limit.appointments-per-hour:10}") int appointmentsPerHour,
            @Value("${app.rate-limit.availability-per-hour:120}") int availabilityPerHour,
            @Value("${app.rate-limit.mfa-challenge-per-minute:10}") int mfaChallengePerMinute) {
        return new PublicEndpointRateLimitFilter(
                publicEndpointRateLimiter,
                mfaChallengeRateLimiter,
                clientIpResolver,
                objectMapper,
                enabled,
                appointmentsPerHour,
                availabilityPerHour,
                mfaChallengePerMinute);
    }

    @Bean
    public FilterRegistrationBean<PublicEndpointRateLimitFilter> publicEndpointRateLimitFilterRegistration(
            PublicEndpointRateLimitFilter filter) {
        FilterRegistrationBean<PublicEndpointRateLimitFilter> registration =
                new FilterRegistrationBean<>(filter);
        registration.setOrder(RATE_LIMIT_FILTER_ORDER);
        return registration;
    }

    /** One counter of its own: an exhausted signup quota never blocks a booking. */
    @Bean
    public SlidingWindowRateLimiter clinicSignupRateLimiter(Clock clock) {
        return new SlidingWindowRateLimiter(clock, PUBLIC_WINDOW);
    }

    @Bean
    public ClinicSignupRateLimitFilter clinicSignupRateLimitFilter(
            ClientIpResolver clientIpResolver,
            ObjectMapper objectMapper,
            SlidingWindowRateLimiter clinicSignupRateLimiter,
            @Value("${app.rate-limit.enabled:true}") boolean enabled,
            @Value("${app.rate-limit.signup-per-hour:5}") int signupPerHour) {
        return new ClinicSignupRateLimitFilter(
                clientIpResolver, objectMapper, clinicSignupRateLimiter, enabled, signupPerHour);
    }

    @Bean
    public FilterRegistrationBean<ClinicSignupRateLimitFilter> clinicSignupRateLimitFilterRegistration(
            ClinicSignupRateLimitFilter filter) {
        FilterRegistrationBean<ClinicSignupRateLimitFilter> registration =
                new FilterRegistrationBean<>(filter);
        registration.setOrder(RATE_LIMIT_FILTER_ORDER);
        return registration;
    }
}
