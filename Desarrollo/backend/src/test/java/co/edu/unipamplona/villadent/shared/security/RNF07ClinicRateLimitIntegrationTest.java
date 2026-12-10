package co.edu.unipamplona.villadent.shared.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import co.edu.unipamplona.villadent.shared.tenancy.TenantResolutionFilter;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/**
 * CP-RNF07-01: the per-clinic brake. Two clinics are exercised in the same context:
 * exhausting one clinic's quota answers {@code 429} with {@code Retry-After} and the
 * message the plan fixes, while the other clinic keeps answering {@code 200}.
 *
 * <p>Tiny quotas make the test independent of a minute of waiting. The two families
 * (staff and public) use separate counters, so each test only spends its own.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.rate-limit.enabled=true",
        "app.rate-limit.clinic-staff-per-minute=2",
        "app.rate-limit.clinic-public-per-minute=2",
        "app.verification.client-ip-header=X-Forwarded-For"
})
@AutoConfigureMockMvc
class RNF07ClinicRateLimitIntegrationTest {

    private static final String PASSWORD = "clave-segura";
    private static final String CLINIC_B_SLUG = "rnf06-b";
    private static final String CLINIC_B_NAME = "Clinica RNF07 B";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository users;

    @Autowired
    private PasswordHasher passwordHasher;

    @Autowired
    @Qualifier("fixtureJdbcTemplate")
    private JdbcTemplate ownerJdbc;

    @Test
    @DisplayName("CP-RNF07-01: the staff quota is per clinic; another clinic keeps answering 200")
    void staffQuotaIsPerClinic() throws Exception {
        long clinicB = TenantTestSupport.createClinic(
                ownerJdbc, CLINIC_B_SLUG, CLINIC_B_NAME, true);
        String tokenA = adminToken("villadent", TenantContext.DEFAULT_CLINIC_ID, "rnf06-a");
        String tokenB = adminToken(CLINIC_B_SLUG, clinicB, "rnf06-b");

        assertThat(mockMvc.perform(get("/api/v1/plan")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(tokenA)))
                .andReturn().getResponse().getStatus()).isEqualTo(HttpStatus.OK.value());
        assertThat(mockMvc.perform(get("/api/v1/plan")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(tokenA)))
                .andReturn().getResponse().getStatus()).isEqualTo(HttpStatus.OK.value());

        MvcResult rejected = mockMvc.perform(get("/api/v1/plan")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(tokenA)))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(jsonPath("$.title").value("RATE_LIMITED"))
                .andExpect(jsonPath("$.status").value(HttpStatus.TOO_MANY_REQUESTS.value()))
                .andExpect(jsonPath("$.detail").value(
                        "Demasiadas solicitudes. Intenta de nuevo en un momento."))
                .andReturn();

        assertThat(Long.parseLong(rejected.getResponse().getHeader(HttpHeaders.RETRY_AFTER)))
                .isBetween(1L, 60L);

        mockMvc.perform(get("/api/v1/plan")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(tokenB)))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("CP-RNF07-01: the public quota is per clinic and IP; another clinic keeps answering 200")
    void publicQuotaIsPerClinicAndIp() throws Exception {
        long clinicB = TenantTestSupport.createClinic(
                ownerJdbc, CLINIC_B_SLUG, CLINIC_B_NAME, true);
        String clientIp = "203.0.113.77";

        assertThat(publicClinic(clientIp, "villadent").getResponse().getStatus())
                .isEqualTo(HttpStatus.OK.value());
        assertThat(publicClinic(clientIp, "villadent").getResponse().getStatus())
                .isEqualTo(HttpStatus.OK.value());

        mockMvc.perform(get("/api/v1/public/clinic")
                        .header(TenantResolutionFilter.CLINIC_SLUG_HEADER, "villadent")
                        .header("X-Forwarded-For", clientIp))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(jsonPath("$.detail").value(
                        "Demasiadas solicitudes. Intenta de nuevo en un momento."));

        publicClinic(clientIp, CLINIC_B_SLUG);
        assertThat(publicClinic(clientIp, CLINIC_B_SLUG).getResponse().getStatus())
                .isEqualTo(HttpStatus.OK.value());
    }

    private MvcResult publicClinic(String clientIp, String clinicSlug) throws Exception {
        return mockMvc.perform(get("/api/v1/public/clinic")
                        .header(TenantResolutionFilter.CLINIC_SLUG_HEADER, clinicSlug)
                        .header("X-Forwarded-For", clientIp))
                .andExpect(status().isOk())
                .andReturn();
    }

    private String adminToken(String clinicSlug, long clinicId, String emailPrefix) throws Exception {
        String email = TenantTestSupport.uniqueEmail(emailPrefix);
        User admin = User.create("Admin " + emailPrefix, email, passwordHasher.hash(PASSWORD),
                Role.ADMIN, clinicId);
        // Row level security checks the account against the selected clinic, so the
        // save runs with that clinic in the context even outside an HTTP request.
        TenantContext.runWith(clinicId, () -> users.save(admin));
        return TenantTestSupport.login(mockMvc, clinicSlug, email, PASSWORD);
    }
}
