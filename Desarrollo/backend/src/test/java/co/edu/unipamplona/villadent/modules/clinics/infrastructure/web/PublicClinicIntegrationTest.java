package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
class PublicClinicIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    @DisplayName("CP-RF14-01: the public clinic is resolved from the X-Clinic-Slug header")
    void returnsThePublicClinicForTheSlugHeader() throws Exception {
        mockMvc.perform(get("/api/v1/public/clinic").header("X-Clinic-Slug", "villadent"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slug").value("villadent"))
                .andExpect(jsonPath("$.name").value("Centro Odontológico Villadent"))
                .andExpect(jsonPath("$.shortName").value("Villadent"))
                .andExpect(jsonPath("$.address").value(
                        "Cra. 10 #21-14, Villa Del Rosario, Norte de Santander, Colombia"))
                .andExpect(jsonPath("$.phone").value("+57 314 4223133"))
                .andExpect(jsonPath("$.whatsapp").value("+57 314 4223133"))
                .andExpect(jsonPath("$.timeZone").value("America/Bogota"))
                .andExpect(jsonPath("$.countryCode").value("57"))
                .andExpect(jsonPath("$.schedule[0].dayOfWeek").value(1))
                .andExpect(jsonPath("$.schedule[0].shifts[0].name").value("Mañana"))
                .andExpect(jsonPath("$.schedule[0].shifts[0].start").value("08:00"))
                .andExpect(jsonPath("$.schedule[0].shifts[0].end").value("12:00"))
                .andExpect(jsonPath("$.schedule[0].shifts[1].name").value("Tarde"))
                .andExpect(jsonPath("$.schedule[0].shifts[1].start").value("14:00"))
                .andExpect(jsonPath("$.schedule[0].shifts[1].end").value("18:00"))
                .andExpect(jsonPath("$.schedule[5].dayOfWeek").value(6))
                .andExpect(jsonPath("$.schedule[5].shifts.length()").value(0))
                .andExpect(jsonPath("$.schedule[6].dayOfWeek").value(7))
                .andExpect(jsonPath("$.schedule[6].shifts[0].start").value("08:00"))
                .andExpect(jsonPath("$.schedule[6].shifts[0].end").value("13:00"))
                .andExpect(jsonPath("$.branding.logoUrl").value("/brand/villadent-logo.png"))
                .andExpect(jsonPath("$.branding.primaryColor").value("#0E7490"))
                .andExpect(jsonPath("$.privacyPolicy").isNotEmpty())
                .andExpect(content().string(not(containsString("token"))))
                .andExpect(content().string(not(containsString("phoneNumberId"))));
    }

    @Test
    @DisplayName("CP-RF14-01: the public clinic is resolved from the Host header")
    void returnsThePublicClinicForTheHostHeader() throws Exception {
        mockMvc.perform(get("/api/v1/public/clinic").header(HttpHeaders.HOST, "villadent.example.com"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slug").value("villadent"))
                .andExpect(jsonPath("$.name").value("Centro Odontológico Villadent"));
    }

    @Test
    @DisplayName("CP-RF14-02: an unknown clinic returns 404 with code clinic_not_found")
    void anUnknownClinicIsNotFound() throws Exception {
        mockMvc.perform(get("/api/v1/public/clinic").header("X-Clinic-Slug", "no-existe"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clinic_not_found"));
    }

    @Test
    @DisplayName("CP-RF14-02: an unknown Host without a slug falls back to the default clinic")
    void anUnknownHostWithoutASlugUsesTheDefaultClinic() throws Exception {
        // Vercel rewrites to *.ts.net, the Docker dev frontend and the e2e proxy
        // all reach the API with a Host that is not a registered clinic domain.
        mockMvc.perform(get("/api/v1/public/clinic").header(HttpHeaders.HOST, "api:8080"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slug").value("villadent"));
    }

    @Test
    @DisplayName("CP-RF14-02: an unknown platform subdomain is not saved by the default clinic")
    void anUnknownPlatformSubdomainIsNotFound() throws Exception {
        mockMvc.perform(get("/api/v1/public/clinic").header(HttpHeaders.HOST, "no-existe.agendapro.co"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clinic_not_found"));
    }

    @Test
    @DisplayName("CP-RF14-02: a registered but unverified domain returns 404 instead of the default clinic")
    void anUnverifiedDomainIsNotFound() throws Exception {
        jdbcTemplate.update("""
                INSERT INTO clinicas (slug, nombre, nombre_corto, activa)
                VALUES ('clinica-dominio', 'Clínica dominio', 'Dominio', TRUE)
                ON CONFLICT (slug) DO UPDATE SET activa = TRUE
                """);
        Long clinicId = jdbcTemplate.queryForObject(
                "SELECT id_clinica FROM clinicas WHERE slug = 'clinica-dominio'", Long.class);
        jdbcTemplate.update("""
                INSERT INTO dominios_clinica (dominio, id_clinica, verificado)
                VALUES ('pendiente.example.com', ?, FALSE)
                ON CONFLICT ((lower(dominio))) WHERE liberado_en IS NULL DO UPDATE SET id_clinica = EXCLUDED.id_clinica, verificado = FALSE
                """, clinicId);

        mockMvc.perform(get("/api/v1/public/clinic").header(HttpHeaders.HOST, "pendiente.example.com"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clinic_not_found"));
    }

    @Test
    @DisplayName("CP-RF14-02: a registered domain of an inactive clinic returns 404")
    void aDomainOfAnInactiveClinicIsNotFound() throws Exception {
        jdbcTemplate.update("""
                INSERT INTO clinicas (slug, nombre, nombre_corto, activa)
                VALUES ('clinica-dominio-inactiva', 'Clínica inactiva', 'Inactiva', FALSE)
                ON CONFLICT (slug) DO UPDATE SET activa = FALSE
                """);
        Long clinicId = jdbcTemplate.queryForObject(
                "SELECT id_clinica FROM clinicas WHERE slug = 'clinica-dominio-inactiva'", Long.class);
        jdbcTemplate.update("""
                INSERT INTO dominios_clinica (dominio, id_clinica, verificado)
                VALUES ('inactiva.example.com', ?, TRUE)
                ON CONFLICT ((lower(dominio))) WHERE liberado_en IS NULL DO UPDATE SET id_clinica = EXCLUDED.id_clinica, verificado = TRUE
                """, clinicId);

        mockMvc.perform(get("/api/v1/public/clinic").header(HttpHeaders.HOST, "inactiva.example.com"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clinic_not_found"));
    }

    @Test
    @DisplayName("CP-RF14-02: a verified domain of an active clinic resolves that clinic")
    void aVerifiedDomainResolvesItsClinic() throws Exception {
        jdbcTemplate.update("""
                INSERT INTO clinicas (slug, nombre, nombre_corto, activa)
                VALUES ('clinica-verificada', 'Clínica verificada', 'Verificada', TRUE)
                ON CONFLICT (slug) DO UPDATE SET activa = TRUE
                """);
        Long clinicId = jdbcTemplate.queryForObject(
                "SELECT id_clinica FROM clinicas WHERE slug = 'clinica-verificada'", Long.class);
        jdbcTemplate.update("""
                INSERT INTO dominios_clinica (dominio, id_clinica, verificado)
                VALUES ('verificada.example.com', ?, TRUE)
                ON CONFLICT ((lower(dominio))) WHERE liberado_en IS NULL DO UPDATE SET id_clinica = EXCLUDED.id_clinica, verificado = TRUE
                """, clinicId);

        mockMvc.perform(get("/api/v1/public/clinic").header(HttpHeaders.HOST, "verificada.example.com"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slug").value("clinica-verificada"))
                .andExpect(jsonPath("$.name").value("Clínica verificada"));
    }

    @Test
    @DisplayName("CP-RF14-02: a slug subdomain resolves that clinic for public requests")
    void aSlugSubdomainResolvesItsClinic() throws Exception {
        jdbcTemplate.update("""
                INSERT INTO clinicas (slug, nombre, nombre_corto, activa)
                VALUES ('demo', 'Clínica demo', 'Demo', TRUE)
                ON CONFLICT (slug) DO UPDATE SET nombre = EXCLUDED.nombre, activa = TRUE
                """);

        mockMvc.perform(get("/api/v1/public/clinic").header(HttpHeaders.HOST, "demo.localhost"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slug").value("demo"))
                .andExpect(jsonPath("$.name").value("Clínica demo"));
    }

    @Test
    @DisplayName("CP-RF14-02: plain localhost keeps the default clinic")
    void plainLocalhostKeepsTheDefaultClinic() throws Exception {
        mockMvc.perform(get("/api/v1/public/clinic").header(HttpHeaders.HOST, "localhost:8080"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slug").value("villadent"));
    }

    @Test
    @DisplayName("CP-RF14-02: an inactive clinic returns 404 with code clinic_not_found")
    void anInactiveClinicIsNotFound() throws Exception {
        jdbcTemplate.update("""
                INSERT INTO clinicas (slug, nombre, nombre_corto, activa)
                VALUES ('clinica-cerrada', 'Clínica cerrada', 'Cerrada', FALSE)
                ON CONFLICT (slug) DO UPDATE SET activa = FALSE
                """);

        mockMvc.perform(get("/api/v1/public/clinic").header("X-Clinic-Slug", "clinica-cerrada"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clinic_not_found"));
    }
}
