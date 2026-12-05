package co.edu.unipamplona.villadent.modules.clinics;

import co.edu.unipamplona.villadent.support.TestAuthorities;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicLogoStorage;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** The auxiliary uploads the logo of its own clinic; the dark logo is a separate field. */
@Import({TestcontainersConfiguration.class, ClinicLogoIntegrationTest.FakeLogoStorage.class})
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
class ClinicLogoIntegrationTest {

    static final String LOGO = "/api/v1/clinic/settings/logo";
    static final String STORED_URL = "https://example.test/villadent/clinics/clinic-logo.png";
    static final String PREVIOUS_DARK_LOGO = "https://example.test/villadent/clinics/clinic-logo-dark.png";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    long clinicId;

    @TestConfiguration(proxyBeanMethods = false)
    static class FakeLogoStorage {
        @Bean
        @Primary
        ClinicLogoStorage fakeClinicLogoStorage() {
            return (bytes, contentType) -> {
                if (bytes.length == 5 && bytes[4] == 42) {
                    throw new IllegalStateException("Simulated upload failure");
                }
                assertThat(contentType).isEqualTo("image/png");
                return STORED_URL;
            };
        }
    }

    @BeforeEach
    void seedClinicWithADarkLogo() {
        clinicId = TenantTestSupport.createClinic(
                db, "logo-" + UUID.randomUUID(), "Clínica Logo", true);
        db.update("UPDATE configuracion_clinica SET logo_oscuro_url = ? WHERE id_clinica = ?",
                PREVIOUS_DARK_LOGO, clinicId);
    }

    RequestPostProcessor as(String role) {
        return jwt().jwt(token -> token.claim("userId", 1L).claim("role", role).claim("clinicId", clinicId))
                .authorities(TestAuthorities.of(role));
    }

    @Test
    @DisplayName("An auxiliary uploads a PNG and the clinic keeps its dark logo")
    void anAuxiliaryUploadsTheLogo() throws Exception {
        upload(png(16)).andExpect(status().isOk())
                .andExpect(jsonPath("$.logoUrl").value(STORED_URL));

        Map<String, Object> configuration = configuration();
        assertThat(configuration).containsEntry("logo_url", STORED_URL)
                .containsEntry("logo_oscuro_url", PREVIOUS_DARK_LOGO);

        // The settings endpoint that existed before keeps answering both logos.
        mvc.perform(get("/api/v1/clinic/settings").with(as("AUXILIAR"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.branding.logoUrl").value(STORED_URL))
                .andExpect(jsonPath("$.branding.logoDarkUrl").value(PREVIOUS_DARK_LOGO));
    }

    @Test
    @DisplayName("A logo one byte over 5 MiB answers 400 CLINIC_LOGO_TOO_LARGE")
    void rejectsOversizedLogos() throws Exception {
        upload(png(5 * 1024 * 1024 + 1)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CLINIC_LOGO_TOO_LARGE"))
                .andExpect(jsonPath("$.detail").value("La imagen no puede superar 5 MB."));

        assertThat(configuration()).containsEntry("logo_url", null);
    }

    @Test
    @DisplayName("PDF bytes answer 400 INVALID_CLINIC_LOGO")
    void rejectsPdfBytes() throws Exception {
        upload(new byte[] {'%', 'P', 'D', 'F', '1'}).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CLINIC_LOGO"))
                .andExpect(jsonPath("$.detail").value("La imagen debe ser JPG, PNG o WebP."));

        assertThat(configuration()).containsEntry("logo_url", null);
    }

    @Test
    @DisplayName("A failing storage answers 502 CLINIC_LOGO_UPLOAD_FAILED and keeps the old logo")
    void failedUploadKeepsThePreviousLogo() throws Exception {
        byte[] failing = png(5);
        failing[4] = 42;

        upload(failing).andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.code").value("CLINIC_LOGO_UPLOAD_FAILED"))
                .andExpect(jsonPath("$.detail").value("No pudimos subir la imagen. Intenta de nuevo."));

        assertThat(configuration()).containsEntry("logo_url", null)
                .containsEntry("logo_oscuro_url", PREVIOUS_DARK_LOGO);
    }

    @Test
    @DisplayName("Only an auxiliary uploads the logo")
    void onlyAnAuxiliaryUploadsTheLogo() throws Exception {
        byte[] image = png(16);

        mvc.perform(multipart(HttpMethod.PUT, LOGO).file(part(image)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Debes iniciar sesión para continuar."));

        mvc.perform(multipart(HttpMethod.PUT, LOGO).file(part(image)).with(as("ODONTOLOGO")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.detail").value("No tienes permisos para realizar esta acción."));

        assertThat(configuration()).containsEntry("logo_url", null);
    }

    @Test
    @DisplayName("An auxiliary removes the logo and the dark logo survives")
    void anAuxiliaryRemovesTheLogo() throws Exception {
        db.update("UPDATE configuracion_clinica SET logo_url = ? WHERE id_clinica = ?",
                STORED_URL, clinicId);

        mvc.perform(delete(LOGO).with(as("AUXILIAR"))).andExpect(status().isNoContent());

        assertThat(configuration()).containsEntry("logo_url", null)
                .containsEntry("logo_oscuro_url", PREVIOUS_DARK_LOGO);
    }

    private ResultActions upload(byte[] bytes) throws Exception {
        return mvc.perform(multipart(HttpMethod.PUT, LOGO).file(part(bytes)).with(as("AUXILIAR")));
    }

    private static MockMultipartFile part(byte[] bytes) {
        return new MockMultipartFile("logo", "logo.png", "image/png", bytes);
    }

    private Map<String, Object> configuration() {
        return db.queryForMap(
                "SELECT logo_url, logo_oscuro_url FROM configuracion_clinica WHERE id_clinica = ?", clinicId);
    }

    private static byte[] png(int size) {
        byte[] data = new byte[Math.max(size, 4)];
        data[0] = (byte) 0x89;
        data[1] = 'P';
        data[2] = 'N';
        data[3] = 'G';
        return data;
    }
}
