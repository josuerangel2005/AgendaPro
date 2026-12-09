package co.edu.unipamplona.villadent.modules.clinics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryStorage;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.RolePermissions;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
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
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** S5: the auxiliary manages the carousel of its own clinic from the settings screen. */
@Import({TestcontainersConfiguration.class, ClinicGalleryIntegrationTest.FakeGalleryStorage.class})
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
class ClinicGalleryIntegrationTest {

    static final String GALLERY = "/api/v1/clinic/settings/gallery";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;

    long clinicId;
    String slug;

    @TestConfiguration(proxyBeanMethods = false)
    static class FakeGalleryStorage {
        private static final AtomicInteger COUNTER = new AtomicInteger();

        @Bean
        @Primary
        ClinicGalleryStorage fakeClinicGalleryStorage() {
            return new ClinicGalleryStorage() {
                @Override
                public StoredImage store(byte[] bytes, String contentType) {
                    return next(bytes, contentType);
                }

                @Override
                public void purge(String publicId) {
                    // The fake keeps no remote asset to remove.
                }
            };
        }

        static ClinicGalleryStorage.StoredImage next(byte[] bytes, String contentType) {
            if (bytes.length == 5 && bytes[4] == 42) {
                throw new IllegalStateException("Simulated upload failure");
            }
            int index = COUNTER.incrementAndGet();
            return new ClinicGalleryStorage.StoredImage(
                    "gallery-" + index, "https://example.test/gallery/" + index + ".png");
        }

        static void reset() {
            COUNTER.set(0);
        }
    }

    @BeforeEach
    void seedClinic() {
        FakeGalleryStorage.reset();
        slug = "galeria-" + UUID.randomUUID();
        clinicId = TenantTestSupport.createClinic(db, slug, "Clínica Galería", true);
        db.update("DELETE FROM imagenes_clinica WHERE id_clinica = ?", clinicId);
    }

    RequestPostProcessor as(String role) {
        List<GrantedAuthority> authorities = new ArrayList<>();
        authorities.add(new SimpleGrantedAuthority("ROLE_" + role));
        RolePermissions.permissionsFor(Role.valueOf(role)).stream()
                .map(permission -> new SimpleGrantedAuthority(permission.code()))
                .forEach(authorities::add);
        return jwt().jwt(token -> token.claim("userId", 1L).claim("role", role).claim("clinicId", clinicId))
                .authorities(authorities.toArray(GrantedAuthority[]::new));
    }

    @Test
    @DisplayName("An auxiliary uploads a photo and the public profile lists it")
    void uploadsAndPublishesThePhoto() throws Exception {
        upload(png(16), "Fachada de la clínica").andExpect(status().isCreated())
                .andExpect(jsonPath("$.url").value("https://example.test/gallery/1.png"))
                .andExpect(jsonPath("$.alt").value("Fachada de la clínica"))
                .andExpect(jsonPath("$.position").value(0));

        mvc.perform(get(GALLERY).with(as("AUXILIAR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));

        mvc.perform(get("/api/v1/public/clinic").header("X-Clinic-Slug", slug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.gallery.length()").value(1))
                .andExpect(jsonPath("$.gallery[0].url").value("https://example.test/gallery/1.png"))
                .andExpect(jsonPath("$.gallery[0].alt").value("Fachada de la clínica"))
                .andExpect(jsonPath("$.gallery[0].publicId").doesNotExist());
    }

    @Test
    @DisplayName("The description is editable and an empty one clears it")
    void editsTheDescription() throws Exception {
        long imageId = upload(png(16), "Sala").andReturn().getResponse().getContentAsString()
                .transform(this::idOf);

        mvc.perform(patch(GALLERY + "/" + imageId).with(as("AUXILIAR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"alt\":\"  Sala de espera  \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alt").value("Sala de espera"));

        mvc.perform(patch(GALLERY + "/" + imageId).with(as("AUXILIAR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"alt\":\"\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alt").doesNotExist());
    }

    @Test
    @DisplayName("The order is the one the auxiliary sends")
    void reordersTheCarousel() throws Exception {
        long first = upload(png(16), null).andReturn().getResponse().getContentAsString().transform(this::idOf);
        long second = upload(png(16), null).andReturn().getResponse().getContentAsString().transform(this::idOf);

        mvc.perform(put(GALLERY + "/order").with(as("AUXILIAR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ids\":[" + second + "," + first + "]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(second))
                .andExpect(jsonPath("$[0].position").value(0))
                .andExpect(jsonPath("$[1].id").value(first))
                .andExpect(jsonPath("$[1].position").value(1));
    }

    @Test
    @DisplayName("An order that does not name every photo answers 400 INVALID_CLINIC_GALLERY_ORDER")
    void rejectsAnIncompleteOrder() throws Exception {
        long first = upload(png(16), null).andReturn().getResponse().getContentAsString().transform(this::idOf);
        upload(png(16), null);

        mvc.perform(put(GALLERY + "/order").with(as("AUXILIAR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ids\":[" + first + "]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CLINIC_GALLERY_ORDER"));
    }

    @Test
    @DisplayName("Removing a photo deactivates it and the public profile stops listing it")
    void removesWithoutDeleting() throws Exception {
        long imageId = upload(png(16), null).andReturn().getResponse().getContentAsString()
                .transform(this::idOf);

        mvc.perform(delete(GALLERY + "/" + imageId).with(as("AUXILIAR")))
                .andExpect(status().isNoContent());

        assertThat(db.queryForObject(
                "SELECT activa FROM imagenes_clinica WHERE id_imagen = ?", Boolean.class, imageId))
                .isFalse();
        mvc.perform(get("/api/v1/public/clinic").header("X-Clinic-Slug", slug))
                .andExpect(jsonPath("$.gallery.length()").value(0));
    }

    @Test
    @DisplayName("The ninth photo answers 409 CLINIC_GALLERY_LIMIT_REACHED")
    void limitsTheCarouselToEightPhotos() throws Exception {
        for (int index = 0; index < 8; index++) {
            upload(png(16), null).andExpect(status().isCreated());
        }

        upload(png(16), null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CLINIC_GALLERY_LIMIT_REACHED"))
                .andExpect(jsonPath("$.detail").value("La galería admite hasta 8 fotos."));

        assertThat(db.queryForObject(
                "SELECT count(*) FROM imagenes_clinica WHERE id_clinica = ? AND activa = TRUE",
                Integer.class, clinicId)).isEqualTo(8);
    }

    @Test
    @DisplayName("A PDF answers 400 INVALID_CLINIC_GALLERY_IMAGE")
    void rejectsPdfBytes() throws Exception {
        upload(new byte[] {'%', 'P', 'D', 'F'}, null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CLINIC_GALLERY_IMAGE"))
                .andExpect(jsonPath("$.detail").value("La imagen debe ser JPG, PNG o WebP."));
    }

    @Test
    @DisplayName("A photo over the 160-character description answers 400 INVALID_CLINIC_GALLERY_ALT")
    void rejectsALongDescription() throws Exception {
        upload(png(16), "a".repeat(161)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CLINIC_GALLERY_ALT"))
                .andExpect(jsonPath("$.detail")
                        .value("La descripción de la foto no puede superar 160 caracteres."));
    }

    @Test
    @DisplayName("A failing storage answers 502 and stores no row")
    void failedUploadStoresNothing() throws Exception {
        byte[] failing = png(5);
        failing[4] = 42;

        upload(failing, null).andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.code").value("CLINIC_GALLERY_UPLOAD_FAILED"));

        assertThat(db.queryForObject(
                "SELECT count(*) FROM imagenes_clinica WHERE id_clinica = ?", Integer.class, clinicId))
                .isZero();
    }

    @Test
    @DisplayName("Only an auxiliary manages the carousel")
    void onlyAnAuxiliaryManagesTheCarousel() throws Exception {
        mvc.perform(multipart(GALLERY).file(part(png(16))))
                .andExpect(status().isUnauthorized());
        mvc.perform(multipart(GALLERY).file(part(png(16))).with(as("ODONTOLOGO")))
                .andExpect(status().isForbidden());
        mvc.perform(get(GALLERY).with(as("ODONTOLOGO"))).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("A clinic never sees or removes the carousel of another one")
    void isolatesEveryClinic() throws Exception {
        long otherClinic = TenantTestSupport.createClinic(
                db, "galeria-b-" + UUID.randomUUID(), "Clínica B", true);
        Long otherImage = db.queryForObject("""
                INSERT INTO imagenes_clinica (id_clinica, url, public_id, orden, activa)
                VALUES (?, 'https://example.test/b.png', 'b', 0, TRUE)
                RETURNING id_imagen
                """, Long.class, otherClinic);

        mvc.perform(get(GALLERY).with(as("AUXILIAR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        mvc.perform(delete(GALLERY + "/" + otherImage).with(as("AUXILIAR")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CLINIC_GALLERY_IMAGE_NOT_FOUND"));

        assertThat(db.queryForObject(
                "SELECT activa FROM imagenes_clinica WHERE id_imagen = ?", Boolean.class, otherImage))
                .isTrue();
    }

    private ResultActions upload(byte[] bytes, String alt) throws Exception {
        var request = multipart(GALLERY).file(part(bytes)).with(as("AUXILIAR"));
        if (alt != null) {
            request = request.param("alt", alt);
        }
        return mvc.perform(request);
    }

    private static MockMultipartFile part(byte[] bytes) {
        return new MockMultipartFile("image", "photo.png", "image/png", bytes);
    }

    private long idOf(String body) {
        var matcher = java.util.regex.Pattern.compile("\"id\":(\\d+)").matcher(body);
        if (!matcher.find()) {
            throw new IllegalStateException(body);
        }
        return Long.parseLong(matcher.group(1));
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
