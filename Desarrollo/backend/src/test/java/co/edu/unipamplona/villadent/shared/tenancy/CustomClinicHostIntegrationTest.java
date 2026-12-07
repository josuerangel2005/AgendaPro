package co.edu.unipamplona.villadent.shared.tenancy;

import co.edu.unipamplona.villadent.support.TestAuthorities;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = {
    "app.bootstrap-admin.enabled=false",
    "app.tenancy.default-slug=host-fallback"
})
@AutoConfigureMockMvc
class CustomClinicHostIntegrationTest {

    private static final String PROFILE = "/api/v1/public/clinic";
    private static final String CLINIC_HOST = "X-Clinic-Host";
    private static final String DOMAIN = "citas.villadent.com";
    private static final String FALLBACK = "host-fallback";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired PasswordHasher passwords;

    private long clinicA;
    private long clinicB;

    @BeforeEach
    void seedClinics() {
        clinicA = db.queryForObject("SELECT id_clinica FROM clinicas WHERE slug = 'villadent'", Long.class);
        clinicB = TenantTestSupport.createClinic(db, FALLBACK, "Fallback Clinic", true);
        db.update("""
                INSERT INTO dominios_clinica (dominio, id_clinica, verificado)
                VALUES (?, ?, true), (?, ?, false)
                ON CONFLICT DO NOTHING
                """, DOMAIN, clinicA, "unverified.villadent.com", clinicA);
    }

    @Test
    @DisplayName("CP-RF14-21: returns the name and branding of the verified custom domain")
    void resolvesVerifiedDomain() throws Exception {
        mvc.perform(get(PROFILE).header(HttpHeaders.HOST, "api:8080").header(CLINIC_HOST, DOMAIN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Centro Odontológico Villadent"))
                .andExpect(jsonPath("$.branding.primaryColor").value("#0E7490"));
    }

    @Test
    @DisplayName("CP-RF14-21: unknown and unverified domains never fall back to a clinic or slug")
    void rejectsUnmatchedDomains() throws Exception {
        for (String host : new String[] {
                "otro.ejemplo.com", "unverified.villadent.com", "villadent.otro.com",
                "www.citas.villadent.com", "villadent.agendapro.co"
        }) {
            mvc.perform(get(PROFILE).header(HttpHeaders.HOST, "api:8080").header(CLINIC_HOST, host))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("clinic_not_found"));
        }
    }

    @Test
    @DisplayName("CP-RF14-21: a clinic B session cannot select A or an unknown domain")
    void rejectsAuthenticatedMismatch() throws Exception {
        long user = TenantTestSupport.createUser(
                db, clinicB, "Assistant B", UUID.randomUUID() + "@example.test", "unused", "AUXILIAR");
        RequestPostProcessor assistant = jwt().jwt(token -> token
                        .claim("userId", user).claim("clinicId", clinicB).claim("role", "AUXILIAR"))
                .authorities(TestAuthorities.of("AUXILIAR"));
        for (String host : new String[] {DOMAIN, "otro.ejemplo.com"}) {
            mvc.perform(get(PROFILE).with(assistant).header(HttpHeaders.HOST, "api:8080")
                            .header(CLINIC_HOST, host))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("forbidden"));
        }
    }

    @Test
    @DisplayName("CP-RF14-21: the explicit slug takes precedence over the explicit host")
    void preservesSlugPrecedence() throws Exception {
        mvc.perform(get(PROFILE).header("X-Clinic-Slug", FALLBACK).header(CLINIC_HOST, DOMAIN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slug").value(FALLBACK));
    }

    @Test
    @DisplayName("CP-RF14-21: login selects the clinic of the verified custom domain")
    void selectsLoginClinic() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        String password = "a-test-password";
        TenantTestSupport.createUser(db, clinicA, "Assistant A", email, passwords.hash(password), "AUXILIAR");
        mvc.perform(post("/api/v1/auth/login").header(HttpHeaders.HOST, "api:8080")
                        .header(CLINIC_HOST, DOMAIN).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"%s"}
                                """.formatted(email, password)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }
}
