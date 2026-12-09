package co.edu.unipamplona.villadent.shared.security;

import co.edu.unipamplona.villadent.modules.users.domain.model.Permission;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.RolePermissions;
import co.edu.unipamplona.villadent.shared.e2e.E2eManageLinkController;
import co.edu.unipamplona.villadent.shared.e2e.E2eWhatsAppInboundController;
import co.edu.unipamplona.villadent.shared.error.ProblemDetailAccessDeniedHandler;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.shared.error.ProblemDetailAuthenticationEntryPoint;
import co.edu.unipamplona.villadent.modules.users.infrastructure.security.MustChangePasswordFilter;
import jakarta.servlet.DispatcherType;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private static final String CATALOGS = "/api/v1/users/**";
    private static final Set<String> LOOPBACK_DOMAINS = Set.of("localhost", "127.0.0.1");
    private static final String ISSUER = "agendapro";
    private static final String CLINIC_CLAIM = "clinicId";
    private static final String MFA_CLAIM = "mfa";
    private static final String MFA_CHALLENGE = "challenge";
    private static final OAuth2TokenValidator<Jwt> CLINIC_CLAIM_VALIDATOR = SecurityConfig::validateClinicClaim;
    private static final OAuth2TokenValidator<Jwt> NOT_A_CHALLENGE = SecurityConfig::rejectChallengeTokens;
    private static final OAuth2TokenValidator<Jwt> IS_A_CHALLENGE = SecurityConfig::requireChallengeClaim;

    @Value("${JWT_SECRET:local-dev-jwt-secret-at-least-32-bytes-long-enough}")
    private String jwtSecret;

    @Bean
    public JwtDecoder jwtDecoder() {
        NimbusJwtDecoder decoder =
                NimbusJwtDecoder.withSecretKey(secretKey()).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(ISSUER), CLINIC_CLAIM_VALIDATOR, NOT_A_CHALLENGE));
        return decoder;
    }

    /**
     * Decoder of the five minute challenge of the second factor, and only of it: same key
     * and same issuer as the session token, wrapped in a validator that refuses anything
     * without the challenge claim. Two separate decoders is what keeps a challenge from
     * being used as a session token and a session token from being used as a challenge.
     */
    @Bean
    public JwtDecoder mfaChallengeJwtDecoder() {
        NimbusJwtDecoder decoder =
                NimbusJwtDecoder.withSecretKey(secretKey()).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(ISSUER), IS_A_CHALLENGE));
        return decoder;
    }

    /**
     * A challenge proves a password, not a session: the resource server refuses it, so
     * holding one never reaches a protected endpoint without the second step.
     */
    private static OAuth2TokenValidatorResult rejectChallengeTokens(Jwt jwt) {
        if (MFA_CHALLENGE.equals(jwt.getClaimAsString(MFA_CLAIM))) {
            return OAuth2TokenValidatorResult.failure(new OAuth2Error(
                    "invalid_token", "El paso del segundo factor no es una sesión.", null));
        }
        return OAuth2TokenValidatorResult.success();
    }

    private static OAuth2TokenValidatorResult requireChallengeClaim(Jwt jwt) {
        if (MFA_CHALLENGE.equals(jwt.getClaimAsString(MFA_CLAIM))) {
            return OAuth2TokenValidatorResult.success();
        }
        return OAuth2TokenValidatorResult.failure(new OAuth2Error(
                "invalid_token", "El token no es un paso del segundo factor.", null));
    }

    /** Staff tokens must name their clinic; only platform administrators may omit it. */
    private static OAuth2TokenValidatorResult validateClinicClaim(Jwt jwt) {
        Object clinicId = jwt.getClaim("clinicId");
        if (clinicId instanceof Number || isPlatform(jwt)) {
            return OAuth2TokenValidatorResult.success();
        }
        return OAuth2TokenValidatorResult.failure(new OAuth2Error(
                "invalid_token", "El token no indica la clínica del usuario.", null));
    }

    private static List<String> permissionCodes(String roleName) {
        try {
            return RolePermissions.permissionsFor(Role.valueOf(roleName)).stream()
                    .map(Permission::code)
                    .toList();
        } catch (IllegalArgumentException unknownRole) {
            return List.of();
        }
    }

    private static boolean isPlatform(Jwt jwt) {
        List<String> roles = jwt.getClaimAsStringList("roles");
        return (roles != null && roles.contains("PLATAFORMA"))
                || "PLATAFORMA".equals(jwt.getClaimAsString("role"));
    }

    @Bean
    public JwtEncoder jwtEncoder() {
        return NimbusJwtEncoder.withSecretKey(secretKey()).algorithm(MacAlgorithm.HS256).build();
    }

    private SecretKey secretKey() {
        byte[] keyBytes = jwtSecret.getBytes(StandardCharsets.UTF_8);
        return new SecretKeySpec(keyBytes, "HmacSHA256");
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            List<GrantedAuthority> authorities = new ArrayList<>();
            List<String> roles = jwt.getClaimAsStringList("roles");
            if (roles == null || roles.isEmpty()) {
                String legacyRole = jwt.getClaimAsString("role");
                roles = legacyRole == null ? List.of() : List.of(legacyRole);
            }
            roles.forEach(role -> authorities.add(new SimpleGrantedAuthority("ROLE_" + role)));
            List<String> permissions = jwt.getClaimAsStringList("permissions");
            if (permissions == null || permissions.isEmpty()) {
                // Tokens issued before the permission claim still authorize their role's
                // permissions, so an upgrade does not sign everybody out.
                permissions = roles.stream()
                        .map(SecurityConfig::permissionCodes)
                        .flatMap(List::stream)
                        .distinct()
                        .toList();
            }
            permissions.forEach(permission -> authorities.add(new SimpleGrantedAuthority(permission)));
            return authorities;
        });
        return converter;
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${app.platform.domain:}") String platformDomain,
            ObjectProvider<ClinicRepository> clinics) {
        return request -> corsConfiguration(platformDomain, clinics);
    }

    private static CorsConfiguration corsConfiguration(
            String platformDomain, ObjectProvider<ClinicRepository> clinics) {
        List<String> patterns = new ArrayList<>();
        patterns.add("http://localhost:*");
        patterns.add("http://127.0.0.1:*");
        if (platformDomain != null && !platformDomain.isBlank()) {
            String domain = platformDomain.trim();
            if (isLoopbackDevelopmentDomain(domain)) {
                // Local development and the e2e stack serve each clinic on
                // `{slug}.localhost` over plain http, so the browser sends that origin.
                // Only a loopback platform domain gets here; a real one stays https only.
                patterns.add("http://*.localhost:*");
            }
            patterns.add("https://" + domain);
            patterns.add("https://*." + domain);
        }
        patterns.addAll(verifiedClinicDomains(clinics));
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(patterns);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setExposedHeaders(List.of("Location", "Content-Disposition"));
        configuration.setAllowCredentials(true);
        return configuration;
    }

    /** The platform domain of a local checkout: clinics are `{slug}.localhost` over http. */
    private static boolean isLoopbackDevelopmentDomain(String domain) {
        String normalized = domain.toLowerCase(Locale.ROOT);
        while (normalized.endsWith(".")) {
            normalized = normalized.substring(0, normalized.length() - 1);
        }
        return LOOPBACK_DOMAINS.contains(normalized);
    }

    private static List<String> verifiedClinicDomains(ObjectProvider<ClinicRepository> clinics) {
        try {
            ClinicRepository repository = clinics.getIfAvailable();
            if (repository == null) {
                return List.of();
            }
            return repository.findVerifiedDomains().stream()
                    .map(domain -> "https://" + domain)
                    .toList();
        } catch (RuntimeException ignored) {
            return List.of();
        }
    }

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            ProblemDetailAuthenticationEntryPoint authenticationEntryPoint,
            ProblemDetailAccessDeniedHandler accessDeniedHandler,
            Environment environment,
            ObjectProvider<MustChangePasswordFilter> passwordFilter) throws Exception {
        passwordFilter.ifAvailable(filter -> http.addFilterBefore(filter, AuthorizationFilter.class));
        http
            .csrf(csrf -> csrf.disable())
            .cors(Customizer.withDefaults())
            .formLogin(form -> form.disable())
            .httpBasic(basic -> basic.disable())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint(authenticationEntryPoint)
                .accessDeniedHandler(accessDeniedHandler))
            .authorizeHttpRequests(auth -> {
                if (environment.acceptsProfiles(Profiles.of("e2e"))) {
                    auth.requestMatchers(HttpMethod.POST, E2eManageLinkController.PATH).permitAll();
                    auth.requestMatchers(HttpMethod.POST, E2eWhatsAppInboundController.PATH).permitAll();
                }
                auth
                    // The servlet container forwards 404s and unhandled exceptions to /error.
                    // Security re-checks that dispatch, so blocking it would turn every error
                    // on a public path into a 401. The original request was already authorized.
                    .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                    .requestMatchers("/api/v1/public/**", "/api/v1/auth/login", "/api/v1/auth/login/mfa",
                            "/api/v1/auth/verify-email", "/api/v1/auth/password/forgot",
                            "/api/v1/auth/password/reset", "/actuator/health").permitAll()
                    .requestMatchers("/api/v1/platform/**").hasRole("PLATAFORMA")
                    // WhatsApp Embedded Signup: let ODONTOLOGO reach the controller so it
                    // answers with the domain ProblemDetail instead of the generic 403.
                    .requestMatchers("/api/v1/clinic/whatsapp/**")
                        .hasAnyRole("AUXILIAR", "ODONTOLOGO", "ADMIN")
                    .requestMatchers("/api/v1/clinic/**").hasAuthority("clinica:configurar")
                    .requestMatchers("/api/v1/reports/**").hasAuthority("reportes:ver")
                    .requestMatchers("/api/v1/audit/**").hasAuthority("auditoria:ver")
                    .requestMatchers(HttpMethod.PATCH, "/api/v1/staff/*/desactivar")
                        .hasAuthority("personal:desactivar")
                    .requestMatchers(HttpMethod.POST, "/api/v1/staff/*/mfa/reset")
                        .hasAuthority("personal:desactivar")
                    .requestMatchers(HttpMethod.PATCH, "/api/v1/staff/*/activar")
                        .hasAuthority("personal:crear")
                    .requestMatchers(HttpMethod.POST, "/api/v1/staff/*/verify-email")
                        .hasAuthority("personal:crear")
                    .requestMatchers("/api/v1/staff/**").hasAuthority("personal:crear")
                    .requestMatchers("/api/v1/assistants/me/profile", "/api/v1/assistants/me/photo")
                        .hasAnyRole("AUXILIAR", "ADMIN")
                    .requestMatchers("/api/v1/dentists/me/profile", "/api/v1/dentists/me/photo").hasRole("ODONTOLOGO")
                    .requestMatchers(HttpMethod.GET, "/api/v1/patients/*/export")
                            .hasAuthority("pacientes:exportar")
                    .requestMatchers(HttpMethod.GET, CATALOGS, "/api/v1/dentists/**", "/api/v1/procedures/**",
                            "/api/v1/patients/**").hasAnyRole("AUXILIAR", "ODONTOLOGO", "ADMIN")
                    .requestMatchers(HttpMethod.PATCH, "/api/v1/users/*/desactivar")
                        .hasAuthority("personal:desactivar")
                    .requestMatchers(HttpMethod.PATCH, "/api/v1/users/*/activar")
                        .hasAuthority("personal:crear")
                    .requestMatchers(CATALOGS).hasAuthority("personal:crear")
                    .requestMatchers("/api/v1/dentists/**", "/api/v1/procedures/**")
                        .hasAuthority("servicios:gestionar")
                    .requestMatchers("/api/v1/patients/**").hasAuthority("pacientes:gestionar")
                    .requestMatchers("/api/v1/onboarding/**").hasRole("ADMIN")
                    .requestMatchers(HttpMethod.GET, "/api/v1/plan").hasRole("ADMIN")
                    .requestMatchers(HttpMethod.GET, "/api/v1/appointments/**")
                        .hasAnyAuthority("agenda:ver_todas", "agenda:ver_propia")
                    .requestMatchers(HttpMethod.POST, "/api/v1/appointments")
                        .hasAuthority("citas:gestionar")
                    .requestMatchers(HttpMethod.POST, "/api/v1/appointments/*/reschedule")
                        .hasAuthority("citas:gestionar")
                    .requestMatchers(HttpMethod.PATCH, "/api/v1/appointments/**")
                        .hasAuthority("citas:gestionar")
                    .anyRequest().authenticated();
            })
            .oauth2ResourceServer(oauth2 -> oauth2.authenticationEntryPoint(authenticationEntryPoint)
                .jwt(jwt -> jwt.decoder(jwtDecoder())
                    .jwtAuthenticationConverter(jwtAuthenticationConverter())));
        return http.build();
    }
}
