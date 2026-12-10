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

    /**
     * The per-clinic brake needs the clinic, so it runs after tenancy resolution at
     * -90. Running before it would count every public request as "no clinic" and let
     * the per-clinic quota be bypassed.
     */
    private static final int CLINIC_RATE_LIMIT_FILTER_ORDER = -89;

    /** Both per-clinic quotas are per minute. */
    private static final Duration CLINIC_WINDOW = Duration.ofMinutes(1);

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

    /** Own counter for the authenticated staff quota of each clinic. */
    @Bean
    public SlidingWindowRateLimiter clinicStaffRateLimiter(Clock clock) {
        return new SlidingWindowRateLimiter(clock, CLINIC_WINDOW);
    }

    /** Own counter for the public quota of each clinic and client address. */
    @Bean
    public SlidingWindowRateLimiter clinicPublicRateLimiter(Clock clock) {
        return new SlidingWindowRateLimiter(clock, CLINIC_WINDOW);
    }

    @Bean
    public ClinicRateLimitFilter clinicRateLimitFilter(
            SlidingWindowRateLimiter clinicStaffRateLimiter,
            SlidingWindowRateLimiter clinicPublicRateLimiter,
            ClientIpResolver clientIpResolver,
            ObjectMapper objectMapper,
            @Value("${app.rate-limit.enabled:true}") boolean enabled,
            @Value("${app.rate-limit.clinic-staff-per-minute:600}") int staffPerMinute,
            @Value("${app.rate-limit.clinic-public-per-minute:600}") int publicPerMinute) {
        return new ClinicRateLimitFilter(
                clinicStaffRateLimiter,
                clinicPublicRateLimiter,
                clientIpResolver,
                objectMapper,
                enabled,
                staffPerMinute,
                publicPerMinute);
    }

    @Bean
    public FilterRegistrationBean<ClinicRateLimitFilter> clinicRateLimitFilterRegistration(
            ClinicRateLimitFilter filter) {
        FilterRegistrationBean<ClinicRateLimitFilter> registration =
                new FilterRegistrationBean<>(filter);
        registration.setOrder(CLINIC_RATE_LIMIT_FILTER_ORDER);
        return registration;
    }
}
