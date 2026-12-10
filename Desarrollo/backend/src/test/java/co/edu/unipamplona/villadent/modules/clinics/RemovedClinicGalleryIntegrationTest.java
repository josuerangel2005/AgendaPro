package co.edu.unipamplona.villadent.modules.clinics;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;

/**
 * The home carousel was removed: the clinic gallery endpoints no longer exist. This keeps
 * the deletion honest, so a stale route can never answer again by accident.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class RemovedClinicGalleryIntegrationTest {

    private static final String PASSWORD = "clave-segura";
    private static final String GALLERY_PATH = "/api/v1/clinic/settings/gallery";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PasswordHasher passwordHasher;

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate db;

    private long clinic(String slug, String name) {
        return TenantTestSupport.createClinic(db, slug, name, true);
    }

    private String auxiliarToken(long clinicId, String slug) throws Exception {
        String email = TenantTestSupport.uniqueEmail(slug);
        String passwordHash = passwordHasher.hash(PASSWORD);
        TenantContext.runWith(clinicId, () -> TenantTestSupport.createUser(
                db, clinicId, "Usuario " + slug, email, passwordHash, "AUXILIAR"));
        return TenantTestSupport.login(mockMvc, slug, email, PASSWORD);
    }

    @Test
    @DisplayName("The removed carousel list endpoint answers 404")
    void galleryListIsGone() throws Exception {
        long clinicId = clinic("carousel-gone", "Clínica carrusel");
        String token = auxiliarToken(clinicId, "carousel-gone");

        mockMvc.perform(get(GALLERY_PATH)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("The removed carousel upload endpoint answers 404")
    void galleryUploadIsGone() throws Exception {
        long clinicId = clinic("carousel-upload", "Clínica carrusel");
        String token = auxiliarToken(clinicId, "carousel-upload");

        mockMvc.perform(post(GALLERY_PATH)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token)))
                .andExpect(status().isNotFound());
    }
}
