package co.edu.unipamplona.villadent.modules.clinics;

import co.edu.unipamplona.villadent.support.TestAuthorities;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicFaviconStorage;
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
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** The auxiliary uploads the tab icon of its own clinic, apart from the logo. */
@Import({TestcontainersConfiguration.class, ClinicFaviconIntegrationTest.FakeFaviconStorage.class})
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
class ClinicFaviconIntegrationTest {

    static final String FAVICON = "/api/v1/clinic/settings/favicon";
    static final String STORED_URL = "https://example.test/villadent/clinics/clinic-favicon.ico";
    static final String PREVIOUS_LOGO = "https://example.test/villadent/clinics/clinic-logo.png";
    static final String PREVIOUS_DARK_LOGO = "https://example.test/villadent/clinics/clinic-logo-dark.png";
    static final String PREVIOUS_FAVICON = "https://example.test/villadent/clinics/old-favicon.ico";

    static final int MAX_BYTES = 1024 * 1024;

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    long clinicId;
    String slug;

    @TestConfiguration(proxyBeanMethods = false)
    static class FakeFaviconStorage {
        @Bean
        @Primary
        ClinicFaviconStorage fakeClinicFaviconStorage() {
            return (bytes, contentType) -> {
                if (bytes.length == 6 && bytes[5] == 42) {
                    throw new IllegalStateException("Simulated upload failure");
                }
                assertThat(contentType).isEqualTo("image/x-icon");
                return STORED_URL;
            };
        }
    }

    @BeforeEach
    void seedClinicWithALogo() {
        slug = "favicon-" + UUID.randomUUID();
        clinicId = TenantTestSupport.createClinic(db, slug, "Clínica Favicon", true);
        db.update("UPDATE configuracion_clinica SET logo_url = ? WHERE id_clinica = ?",
                PREVIOUS_LOGO, clinicId);
    }

    RequestPostProcessor as(String role) {
        return jwt().jwt(token -> token.claim("userId", 1L).claim("role", role).claim("clinicId", clinicId))
                .authorities(TestAuthorities.of(role));
    }

    @Test
    @DisplayName("An auxiliary uploads an ICO and both the settings and the public clinic expose it")
    void anAuxiliaryUploadsAnIco() throws Exception {
        upload(ico(64)).andExpect(status().isOk())
                .andExpect(jsonPath("$.faviconUrl").value(STORED_URL));

        assertThat(configuration()).containsEntry("favicon_url", STORED_URL)
                .containsEntry("logo_url", PREVIOUS_LOGO);

        mvc.perform(get("/api/v1/clinic/settings").with(as("AUXILIAR"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.branding.faviconUrl").value(STORED_URL));

        mvc.perform(get("/api/v1/public/clinic").header("X-Clinic-Slug", slug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.branding.faviconUrl").value(STORED_URL))
                .andExpect(jsonPath("$.branding.logoUrl").value(PREVIOUS_LOGO));
    }

    @Test
    @DisplayName("PDF bytes answer 400 INVALID_CLINIC_FAVICON")
    void rejectsPdfBytes() throws Exception {
        upload(new byte[] {'%', 'P', 'D', 'F', '1'}).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CLINIC_FAVICON"))
                .andExpect(jsonPath("$.detail").value("La imagen debe ser JPG, PNG, WebP o ICO."));

        assertThat(configuration()).containsEntry("favicon_url", null);
    }

    @Test
    @DisplayName("A favicon one byte over 1 MiB answers 400 CLINIC_FAVICON_TOO_LARGE")
    void rejectsOversizedFavicons() throws Exception {
        upload(ico(MAX_BYTES + 1)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CLINIC_FAVICON_TOO_LARGE"))
                .andExpect(jsonPath("$.detail").value("La imagen no puede superar 1 MB."));

        assertThat(configuration()).containsEntry("favicon_url", null);
    }

    @Test
    @DisplayName("A failing storage answers 502 CLINIC_FAVICON_UPLOAD_FAILED and keeps the old favicon")
    void failedUploadKeepsThePreviousFavicon() throws Exception {
        db.update("UPDATE configuracion_clinica SET favicon_url = ? WHERE id_clinica = ?",
                PREVIOUS_FAVICON, clinicId);
        byte[] failing = ico(6);
        failing[5] = 42;

        upload(failing).andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.code").value("CLINIC_FAVICON_UPLOAD_FAILED"))
                .andExpect(jsonPath("$.detail").value("No pudimos subir la imagen. Intenta de nuevo."));

        assertThat(configuration()).containsEntry("favicon_url", PREVIOUS_FAVICON)
                .containsEntry("logo_url", PREVIOUS_LOGO);
    }

    @Test
    @DisplayName("Only an auxiliary uploads the favicon")
    void onlyAnAuxiliaryUploadsTheFavicon() throws Exception {
        byte[] image = ico(16);

        mvc.perform(multipart(HttpMethod.PUT, FAVICON).file(part(image)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Debes iniciar sesión para continuar."));

        mvc.perform(multipart(HttpMethod.PUT, FAVICON).file(part(image)).with(as("ODONTOLOGO")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.detail").value("No tienes permisos para realizar esta acción."));

        assertThat(configuration()).containsEntry("favicon_url", null);
    }

    @Test
    @DisplayName("Saving the clinic settings keeps the favicon and the rest of the brand")
    void savingTheSettingsKeepsTheFavicon() throws Exception {
        db.update("""
                UPDATE configuracion_clinica
                   SET favicon_url = ?, logo_oscuro_url = ?
                 WHERE id_clinica = ?
                """, PREVIOUS_FAVICON, PREVIOUS_DARK_LOGO, clinicId);

        mvc.perform(put("/api/v1/clinic/settings").with(as("AUXILIAR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(settingsBody()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.branding.faviconUrl").value(PREVIOUS_FAVICON))
                .andExpect(jsonPath("$.branding.logoUrl").value(PREVIOUS_LOGO))
                .andExpect(jsonPath("$.branding.logoDarkUrl").value(PREVIOUS_DARK_LOGO));

        assertThat(configuration()).containsEntry("favicon_url", PREVIOUS_FAVICON)
                .containsEntry("logo_url", PREVIOUS_LOGO)
                .containsEntry("logo_oscuro_url", PREVIOUS_DARK_LOGO);
    }

    @Test
    @DisplayName("An auxiliary removes the favicon and the logo survives")
    void anAuxiliaryRemovesTheFavicon() throws Exception {
        db.update("UPDATE configuracion_clinica SET favicon_url = ? WHERE id_clinica = ?",
                PREVIOUS_FAVICON, clinicId);

        mvc.perform(delete(FAVICON).with(as("AUXILIAR"))).andExpect(status().isNoContent());

        assertThat(configuration()).containsEntry("favicon_url", null)
                .containsEntry("logo_url", PREVIOUS_LOGO);
    }

    private ResultActions upload(byte[] bytes) throws Exception {
        return mvc.perform(multipart(HttpMethod.PUT, FAVICON).file(part(bytes)).with(as("AUXILIAR")));
    }

    private static MockMultipartFile part(byte[] bytes) {
        return new MockMultipartFile("favicon", "favicon.ico", "image/x-icon", bytes);
    }

    private Map<String, Object> configuration() {
        return db.queryForMap("""
                SELECT favicon_url, logo_url, logo_oscuro_url
                  FROM configuracion_clinica
                 WHERE id_clinica = ?
                """, clinicId);
    }

    private static String settingsBody() {
        return """
                {
                  "name": "Clínica Favicon",
                  "shortName": "Favicon",
                  "address": "Cra. 1 #2-3",
                  "phone": "+57 300 1112233",
                  "timeZone": "America/Bogota",
                  "countryCode": "57",
                  "schedule": [
                    {"dayOfWeek": 1, "shifts": [{"name": "Mañana", "start": "09:00", "end": "11:00"}]}
                  ],
                  "branding": {
                    "logoUrl": "%s",
                    "logoDarkUrl": "%s",
                    "primaryColor": "#123456",
                    "siteDescription": "Sitio"
                  },
                  "privacyPolicy": "Política",
                  "reminderTimes": {"dayBefore": "19:00", "sameDay": "09:00"}
                }
                """.formatted(PREVIOUS_LOGO, PREVIOUS_DARK_LOGO);
    }

    private static byte[] ico(int size) {
        byte[] data = new byte[Math.max(size, 4)];
        data[2] = 0x01;
        return data;
    }
}
