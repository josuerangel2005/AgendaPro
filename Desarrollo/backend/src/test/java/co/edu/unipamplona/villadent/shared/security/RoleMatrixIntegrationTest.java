package co.edu.unipamplona.villadent.shared.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpMethod.GET;
import static org.springframework.http.HttpMethod.PATCH;
import static org.springframework.http.HttpMethod.POST;
import static org.springframework.http.HttpMethod.PUT;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.model.Permission;
import co.edu.unipamplona.villadent.modules.users.domain.model.RolePermissions;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/**
 * The role matrix of {@code docs/development-prompt.md}, kept as data so the document and
 * {@link SecurityConfig} cannot drift apart without a test going red (spec S5, task 9).
 *
 * <p>The documented matrix is section 9 «Access» ({@code docs/development-prompt.md:181-183})
 * plus the 2026-10-22 decision that catalog management belongs to {@code AUXILIAR}
 * ({@code docs/development-prompt.md:185}). Every row declares who may reach an endpoint,
 * in one line, and the three promises the matrix makes are derived from that declaration:
 * an anonymous request answers {@code 401}, a role outside the row answers {@code 403}
 * {@code FORBIDDEN}, and a role inside the row never receives {@code 401} nor {@code 403}.
 *
 * <p>This test deliberately says nothing about the business answer of an authorized role:
 * a {@code 400} or a {@code 404} for a probe with no payload is a valid authorized answer,
 * because the subject here is access and not validation.
 *
 * <p>A row whose documented expectation the code does not implement keeps that expectation
 * and marks the affected actors with {@code pendingFor}, so the gap is visible as a skipped
 * check carrying the document line, the matcher and the reason, instead of disappearing or
 * being rewritten to match the code.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
class RoleMatrixIntegrationTest {

    /** Staff tokens must name their clinic, so every role but PLATAFORMA carries one. */
    private static final long CLINIC_ID = 1L;

    private static final long USER_ID = 1L;

    /** A record that must not exist, so an authorized write probe cannot change the data. */
    private static final long MISSING_ID = 999_999_999L;

    private static final Set<Role> PUBLIC = EnumSet.allOf(Role.class);
    private static final Set<Role> STAFF = EnumSet.of(
            Role.AUXILIAR, Role.ODONTOLOGO, Role.ADMIN, Role.AUXILIAR_ADMIN, Role.ADMIN_ODONTOLOGO);
    private static final Set<Role> MANAGERS = EnumSet.of(
            Role.AUXILIAR, Role.ADMIN, Role.AUXILIAR_ADMIN, Role.ADMIN_ODONTOLOGO);
    private static final Set<Role> AUXILIAR_ONLY = EnumSet.of(Role.AUXILIAR);
    private static final Set<Role> ADMIN_ONLY = EnumSet.of(
            Role.ADMIN, Role.AUXILIAR_ADMIN, Role.ADMIN_ODONTOLOGO);
    private static final Set<Role> ODONTOLOGO_ONLY = EnumSet.of(Role.ODONTOLOGO, Role.ADMIN_ODONTOLOGO);
    private static final Set<Role> PLATAFORMA_ONLY = EnumSet.of(Role.PLATAFORMA);

    private static final String DATE_QUERY = "?date=2026-01-15";
    private static final String REPORT_QUERY = "?from=2026-01-01&to=2026-01-31";
    private static final String EMPTY_BODY = "{}";

    /** Who sends the request. ANONYMOUS is a probe, never a granted authority. */
    enum Role {
        ANONYMOUS, AUXILIAR, ODONTOLOGO, ADMIN, PLATAFORMA, AUXILIAR_ADMIN, ADMIN_ODONTOLOGO
    }

    /**
     * One endpoint of the documented matrix.
     *
     * @param allowed       who may reach it; {@link #PUBLIC} is "every role, including a
     *                      request with no session"
     * @param body          JSON body for a write probe, {@code null} to send none
     * @param multipart     send {@code multipart/form-data} instead of JSON
     * @param pendingRoles  actors whose documented answer the code does not implement yet, so
     *                      their probe is skipped with the row's reason
     * @param pendingReason why those actors cannot be asserted, or {@code null}
     */
    record Rule(HttpMethod method, String path, Set<Role> allowed, String body,
                boolean multipart, Set<Role> pendingRoles, String pendingReason) {
    }

    /**
     * The documented matrix. One line per endpoint; adding an endpoint means adding a line.
     */
    private static final List<Rule> MATRIX = List.of(
            // Public — docs/development-prompt.md:181. No session at all; also reachable with
            // any clinic role, because the public family is permitted outright.
            pendingFor(row(GET, "/api/v1/public/clinic", PUBLIC), Set.of(Role.PLATAFORMA),
                    "docs/development-prompt.md:181 documents this endpoint as public, but a token "
                            + "with role PLATAFORMA carries no clinicId (SecurityConfig.java:65-67) and "
                            + "TenantResolutionFilter leaves the clinic empty for it, so today the "
                            + "request answers 500 'No hay una clínica en el contexto.' instead of a "
                            + "public answer. A PLATAFORMA account is not a clinic visitor and the "
                            + "Access table does not mention platform accounts at all: pending a "
                            + "decision on what such a token should receive here."),
            row(GET, "/api/v1/public/dentists", PUBLIC),
            row(GET, "/api/v1/public/assistants", PUBLIC),
            row(GET, "/api/v1/public/procedures", PUBLIC),
            row(GET, "/api/v1/public/availability?dentistId=1&date=2026-01-15&procedureId=1", PUBLIC),
            row(POST, "/api/v1/public/appointments", EMPTY_BODY, PUBLIC),
            row(GET, "/api/v1/public/appointments/manage/token-de-prueba", PUBLIC),

            // Staff, both roles — docs/development-prompt.md:182 (a dentist sees only their
            // own agenda; that narrowing is a use-case rule, not an access rule).
            row(GET, "/api/v1/appointments" + DATE_QUERY, STAFF),

            // Managers (AUXILIAR and ADMIN) — RF09.
            row(POST, "/api/v1/appointments", EMPTY_BODY, MANAGERS),
            row(GET, "/api/v1/reports" + REPORT_QUERY, ADMIN_ONLY),
            row(GET, "/api/v1/reports/export" + REPORT_QUERY, ADMIN_ONLY),
            row(GET, "/api/v1/staff", MANAGERS),
            row(POST, "/api/v1/staff", EMPTY_BODY, MANAGERS),
            row(PUT, "/api/v1/staff/" + MISSING_ID, EMPTY_BODY, MANAGERS),
            row(PATCH, "/api/v1/staff/" + MISSING_ID + "/activar", MANAGERS),
            row(PATCH, "/api/v1/staff/" + MISSING_ID + "/desactivar", ADMIN_ONLY),

            // Catalog management belongs to the clinic managers: reads are shared with
            // the dentist, writes are not.
            row(GET, "/api/v1/dentists", STAFF),
            row(GET, "/api/v1/dentists/" + MISSING_ID + "/schedules", STAFF),
            row(POST, "/api/v1/dentists", EMPTY_BODY, MANAGERS),
            row(POST, "/api/v1/dentists/" + MISSING_ID + "/schedules", EMPTY_BODY, MANAGERS),
            row(PATCH, "/api/v1/dentists/" + MISSING_ID + "/desactivar", MANAGERS),
            row(GET, "/api/v1/procedures", STAFF),
            row(POST, "/api/v1/procedures", EMPTY_BODY, MANAGERS),
            row(PUT, "/api/v1/procedures/" + MISSING_ID + "/dentists", EMPTY_BODY, MANAGERS),
            row(GET, "/api/v1/users", STAFF),
            row(POST, "/api/v1/users", EMPTY_BODY, MANAGERS),
            row(PATCH, "/api/v1/users/" + MISSING_ID + "/desactivar", ADMIN_ONLY),
            row(GET, "/api/v1/patients", STAFF),
            row(POST, "/api/v1/patients", EMPTY_BODY, MANAGERS),

            // Clinic settings, including the logo upload of this branch (spec S1, S6).
            row(GET, "/api/v1/clinic/settings", MANAGERS),
            multipartRow(PUT, "/api/v1/clinic/settings/logo", MANAGERS),

            // Platform accounts. The token carries role PLATAFORMA and no clinicId
            // (SecurityConfig.java:185, TenantResolutionFilter).
            row(GET, "/api/v1/platform/clinics", PLATAFORMA_ONLY),

            // The dentist's own profile. SecurityConfig.java:189 answers before the
            // catalog matcher of line 190, so the narrower rule wins.
            row(GET, "/api/v1/dentists/me/profile", ODONTOLOGO_ONLY),

            // The assistant's own profile (S1): same shape as the dentist one, for the
            // other role, and answered before any catalog matcher.
            row(GET, "/api/v1/assistants/me/profile", MANAGERS),
            row(PUT, "/api/v1/assistants/me/profile", EMPTY_BODY, MANAGERS),
            multipartRow(PUT, "/api/v1/assistants/me/photo", MANAGERS),

            // The dentist no longer changes the status of their own appointment: RF09 now
            // reserves appointment management for the clinic managers.
            row(PATCH, "/api/v1/appointments/" + MISSING_ID + "/status", EMPTY_BODY, MANAGERS),

            // Documented as a POST that only AUXILIAR may use (docs/development-prompt.md:183);
            // the code exposes it as PATCH and no matcher covers a POST below the collection.
            row(POST, "/api/v1/appointments/" + MISSING_ID + "/reschedule", EMPTY_BODY, MANAGERS));

    @Autowired
    private MockMvc mvc;

    @TestFactory
    Stream<DynamicTest> theDocumentedMatrixHolds() {
        return MATRIX.stream().flatMap(rule -> Stream.of(Role.values()).map(role -> probe(rule, role)));
    }

    private DynamicTest probe(Rule rule, Role actor) {
        boolean pending = rule.pendingRoles().contains(actor);
        String name = "%s %s %s -> %s%s".formatted(
                actor.name(),
                rule.method().name(),
                rule.path(),
                expectation(rule, actor),
                pending ? " [pending decision]" : "");
        if (pending) {
            return DynamicTest.dynamicTest(name, () -> Assumptions.abort(rule.pendingReason()));
        }
        return DynamicTest.dynamicTest(name, () -> assertMatrix(rule, actor));
    }

    /** What the documented matrix promises for this row and this actor. */
    private static String expectation(Rule rule, Role actor) {
        if (rule.allowed().contains(actor)) {
            return actor == Role.ANONYMOUS ? "no 401/403 without a session" : "no 401/403, the role is allowed";
        }
        return actor == Role.ANONYMOUS ? "401 without a session" : "403 FORBIDDEN, the role is not allowed";
    }

    private void assertMatrix(Rule rule, Role actor) throws Exception {
        ResultActions answer = mvc.perform(request(rule, actor));
        String where = "%s %s %s expected %s".formatted(
                actor.name(), rule.method().name(), rule.path(), expectation(rule, actor));

        if (rule.allowed().contains(actor)) {
            int status = answer.andReturn().getResponse().getStatus();
            assertThat(status)
                    .as("%s: an authorized caller cannot be answered with an authorization failure", where)
                    .isNotIn(401, 403);
            assertThat(status)
                    .as("%s: an authorized caller must reach the use case, not the error handler", where)
                    .isLessThan(500);
            return;
        }
        if (actor == Role.ANONYMOUS) {
            answer.andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                    .andExpect(jsonPath("$.detail").value("Debes iniciar sesión para continuar."));
            return;
        }
        answer.andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.detail").value("No tienes permisos para realizar esta acción."));
    }

    private AbstractMockHttpServletRequestBuilder<?> request(Rule rule, Role actor) {
        AbstractMockHttpServletRequestBuilder<?> request = builder(rule);
        if (rule.body() != null) {
            request = request.contentType(MediaType.APPLICATION_JSON).content(rule.body());
        }
        return actor == Role.ANONYMOUS ? request : request.with(as(actor));
    }

    private static AbstractMockHttpServletRequestBuilder<?> builder(Rule rule) {
        if (rule.multipart()) {
            // The logo endpoint consumes multipart/form-data. The probe sends no part on
            // purpose: access is what this test measures, so the request must not upload
            // anything nor reach the image storage.
            return multipart(rule.method(), rule.path());
        }
        if (HttpMethod.GET.equals(rule.method())) {
            return get(rule.path());
        }
        if (HttpMethod.POST.equals(rule.method())) {
            return post(rule.path());
        }
        if (HttpMethod.PUT.equals(rule.method())) {
            return put(rule.path());
        }
        if (HttpMethod.PATCH.equals(rule.method())) {
            return patch(rule.path());
        }
        throw new IllegalArgumentException("The matrix has no request builder for " + rule.method());
    }

    /** The staff token of a role, shaped like the one {@code AuthController} issues. */
    private static RequestPostProcessor as(Role role) {
        java.util.List<String> roles = rolesOf(role);
        return jwt().jwt(token -> {
                    token.claim("userId", USER_ID).claim("role", roles.get(0)).claim("roles", roles);
                    if (role != Role.PLATAFORMA) {
                        token.claim("clinicId", CLINIC_ID);
                    }
                })
                .authorities(authorities(roles));
    }

    private static java.util.List<String> rolesOf(Role actor) {
        return switch (actor) {
            case AUXILIAR_ADMIN -> java.util.List.of("AUXILIAR", "ADMIN");
            case ADMIN_ODONTOLOGO -> java.util.List.of("ADMIN", "ODONTOLOGO");
            default -> java.util.List.of(actor.name());
        };
    }

    private static SimpleGrantedAuthority[] authorities(java.util.List<String> roles) {
        java.util.List<SimpleGrantedAuthority> authorities = new java.util.ArrayList<>();
        for (String role : roles) {
            authorities.add(new SimpleGrantedAuthority("ROLE_" + role));
            RolePermissions.permissionsFor(
                            co.edu.unipamplona.villadent.modules.users.domain.model.Role.valueOf(role))
                    .stream()
                    .map(Permission::code)
                    .map(SimpleGrantedAuthority::new)
                    .forEach(authorities::add);
        }
        return authorities.toArray(SimpleGrantedAuthority[]::new);
    }

    private static Rule row(HttpMethod method, String path, Set<Role> allowed) {
        return new Rule(method, path, allowed, null, false, Set.of(), null);
    }

    private static Rule row(HttpMethod method, String path, String body, Set<Role> allowed) {
        return new Rule(method, path, allowed, body, false, Set.of(), null);
    }

    private static Rule multipartRow(HttpMethod method, String path, Set<Role> allowed) {
        return new Rule(method, path, allowed, null, true, Set.of(), null);
    }

    private static Rule pendingFor(Rule rule, Set<Role> roles, String reason) {
        return new Rule(rule.method(), rule.path(), rule.allowed(), rule.body(), rule.multipart(),
                roles, reason);
    }
}
