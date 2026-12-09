package co.edu.unipamplona.villadent.modules.assistants.infrastructure.web;

import co.edu.unipamplona.villadent.support.TestAuthorities;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivens.AssistantPhotoStorage;
import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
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
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * CP-RF11-13, CP-RF11-14, CP-RF11-15, CP-RF11-16 and CP-RF11-19: the auxiliar edits her
 * own profile (names, position, photo, description) and appears in the public team,
 * without ever touching the {@code odontologos} table.
 */
@Import({TestcontainersConfiguration.class, AssistantProfileIntegrationTest.FakePhotoStorage.class})
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
class AssistantProfileIntegrationTest {
    static final String PROFILE = "/api/v1/assistants/me/profile";
    static final String PHOTO = "/api/v1/assistants/me/photo";
    static final String PUBLIC = "/api/v1/public/assistants";
    static final String UPDATE = body("Recepcionista");

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired PostgreSQLContainer postgres;
    long userId;
    long assistantId;

    @TestConfiguration(proxyBeanMethods = false)
    static class FakePhotoStorage {
        @Bean
        @Primary
        AssistantPhotoStorage fakeAssistantPhotoStorage() {
            return new AssistantPhotoStorage() {
                @Override
                public StoredImage upload(byte[] bytes, String contentType) {
                    if (bytes.length == 4 && bytes[3] == 42) {
                        throw new IllegalStateException("Simulated upload failure");
                    }
                    assertThat(contentType).startsWith("image/");
                    return new AssistantPhotoStorage.StoredImage(
                            "https://example.test/assistant-photo", "assistant-profile-photo");
                }

                @Override
                public void purge(String publicId) {
                    // The fake keeps no remote asset to remove.
                }
            };
        }
    }

    @BeforeEach
    void seed() {
        userId = db.queryForObject("""
                INSERT INTO usuarios (nombre, correo, password_hash, id_clinica)
                VALUES ('Ana María Pérez Ruiz', ?, 'unused', 1)
                RETURNING id_usuario
                """, Long.class, UUID.randomUUID() + "@example.test");
        db.update("""
                INSERT INTO usuario_roles (id_usuario, id_rol)
                SELECT ?, id_rol FROM roles WHERE nombre_rol = 'AUXILIAR'
                """, userId);
        assistantId = db.queryForObject("""
                INSERT INTO auxiliares (id_clinica, id_usuario, primer_nombre, primer_apellido)
                VALUES (1, ?, 'Ana', 'Pérez')
                RETURNING id_auxiliar
                """, Long.class, userId);
    }

    RequestPostProcessor as(String role) {
        return jwt().jwt(token -> token.claim("userId", userId).claim("role", role).claim("clinicId", 1L))
                .authorities(TestAuthorities.of(role));
    }

    @Test
    @DisplayName("CP-RF11-13: the auxiliar saves her profile, reloads it and uploads a photo")
    void updatesAndReloads() throws Exception {
        update()
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(assistantId))
                .andExpect(jsonPath("$.fullName").value("Laura María Peña Ortiz"))
                .andExpect(jsonPath("$.position").value("Recepcionista"))
                .andExpect(jsonPath("$.photoUrl").isEmpty());

        mvc.perform(get(PROFILE).with(as("AUXILIAR"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(assistantId))
                .andExpect(jsonPath("$.firstName").value("Laura"))
                .andExpect(jsonPath("$.secondName").value("María"))
                .andExpect(jsonPath("$.firstSurname").value("Peña"))
                .andExpect(jsonPath("$.secondSurname").value("Ortiz"))
                .andExpect(jsonPath("$.fullName").value("Laura María Peña Ortiz"))
                .andExpect(jsonPath("$.position").value("Recepcionista"))
                .andExpect(jsonPath("$.description").value("Auxiliar de recepción"));
        assertThat(db.queryForMap("""
                SELECT primer_nombre, segundo_nombre, primer_apellido, segundo_apellido, cargo, descripcion
                FROM auxiliares WHERE id_auxiliar=?
                """, assistantId))
                .containsEntry("primer_nombre", "Laura").containsEntry("segundo_nombre", "María")
                .containsEntry("primer_apellido", "Peña").containsEntry("segundo_apellido", "Ortiz")
                .containsEntry("cargo", "Recepcionista")
                .containsEntry("descripcion", "Auxiliar de recepción");

        upload(jpeg(5 * 1024 * 1024)).andExpect(status().isOk())
                .andExpect(jsonPath("$.photoUrl").value("https://example.test/assistant-photo"));
        assertPhotoStored();

        upload(jpeg(5 * 1024 * 1024 + 1)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("La imagen no puede superar 5 MB."));
        upload(new byte[]{'%', 'P', 'D', 'F'}).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("La imagen debe ser JPG, PNG o WebP."));
        assertPhotoStored();

        byte[] failingImage = jpeg(4);
        failingImage[3] = 42;
        upload(failingImage).andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.detail").value("No pudimos subir la imagen. Intenta de nuevo."));
        assertPhotoStored();
    }

    @Test
    @DisplayName("CP-RF11-15: only an auxiliar can use the profile endpoints")
    void roles() throws Exception {
        for (var request : List.of(get(PROFILE), put(PROFILE), put(PHOTO))) {
            mvc.perform(request).andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.detail").value("Debes iniciar sesión para continuar."));
            mvc.perform(request.with(as("ODONTOLOGO"))).andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.detail").value("No tienes permisos para realizar esta acción."));
        }
        assertThat(db.queryForMap("SELECT primer_nombre, primer_apellido, foto_url FROM auxiliares WHERE id_auxiliar=?",
                assistantId))
                .containsEntry("primer_nombre", "Ana").containsEntry("primer_apellido", "Pérez")
                .containsEntry("foto_url", null);
    }

    @Test
    @DisplayName("CP-RF11-13: an assistant account created outside «Personal» gets her profile on first read")
    void createsTheMissingProfileOnFirstRead() throws Exception {
        db.update("DELETE FROM auxiliares WHERE id_auxiliar = ?", assistantId);

        mvc.perform(get(PROFILE).with(as("AUXILIAR"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.firstName").value("Ana"))
                .andExpect(jsonPath("$.secondName").value("María"))
                .andExpect(jsonPath("$.firstSurname").value("Pérez"))
                .andExpect(jsonPath("$.secondSurname").value("Ruiz"))
                .andExpect(jsonPath("$.fullName").value("Ana María Pérez Ruiz"));
        assertThat(db.queryForObject(
                "SELECT count(*) FROM auxiliares WHERE id_clinica = 1 AND id_usuario = ?", Integer.class, userId))
                .isOne();
    }

    @Test
    @DisplayName("CP-RF11-16: the public team lists an active auxiliar without private fields")
    void publicTeam() throws Exception {
        update().andExpect(status().isOk());
        upload(jpeg(3)).andExpect(status().isOk());

        mvc.perform(get(PUBLIC)).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + assistantId + ")].name")
                        .value(contains("Laura María Peña Ortiz")))
                .andExpect(jsonPath("$[?(@.id == " + assistantId + ")].photoUrl")
                        .value(contains("https://example.test/assistant-photo")))
                .andExpect(jsonPath("$[?(@.id == " + assistantId + ")].position")
                        .value(contains("Recepcionista")))
                .andExpect(jsonPath("$[?(@.id == " + assistantId + ")].description")
                        .value(contains("Auxiliar de recepción")))
                .andExpect(jsonPath("$..email").isEmpty())
                .andExpect(jsonPath("$..phone").isEmpty())
                .andExpect(jsonPath("$..userId").isEmpty())
                .andExpect(jsonPath("$..photoPublicId").isEmpty());

        db.update("UPDATE auxiliares SET activo = false WHERE id_auxiliar = ?", assistantId);

        mvc.perform(get(PUBLIC)).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + assistantId + ")]").isEmpty());
    }

    @Test
    @DisplayName("CP-RF11-14: requires a position and limits it to 80 characters")
    void validatesPosition() throws Exception {
        update(body(" ")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("El cargo es obligatorio."));
        update(body("x".repeat(81))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("El cargo no puede superar 80 caracteres."));
        assertThat(db.queryForObject("SELECT cargo FROM auxiliares WHERE id_auxiliar=?", String.class, assistantId))
                .isEqualTo("Auxiliar administrativa");
    }

    @Test
    @DisplayName("CP-RF11-19: the auxiliar publishes her own position")
    void publishesOwnPosition() throws Exception {
        update().andExpect(status().isOk()).andExpect(jsonPath("$.position").value("Recepcionista"));
        mvc.perform(get(PUBLIC)).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + assistantId + ")].position")
                        .value(contains("Recepcionista")));

        // An assistant whose profile exists only through the DB default publishes the default.
        long legacyUserId = db.queryForObject("""
                INSERT INTO usuarios (nombre, correo, password_hash, id_clinica)
                VALUES ('Sara Rueda', ?, 'unused', 1)
                RETURNING id_usuario
                """, Long.class, UUID.randomUUID() + "@example.test");
        db.update("""
                INSERT INTO usuario_roles (id_usuario, id_rol)
                SELECT ?, id_rol FROM roles WHERE nombre_rol = 'AUXILIAR'
                """, legacyUserId);
        long legacyAssistantId = db.queryForObject("""
                INSERT INTO auxiliares (id_clinica, id_usuario, primer_nombre, primer_apellido)
                VALUES (1, ?, 'Sara', 'Rueda')
                RETURNING id_auxiliar
                """, Long.class, legacyUserId);

        mvc.perform(get(PUBLIC)).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + legacyAssistantId + ")].position")
                        .value(contains("Auxiliar administrativa")));
    }

    @Test
    @DisplayName("CP-RF11-19: a staff rename and a photo upload keep her position")
    void renameAndPhotoKeepPosition() throws Exception {
        update().andExpect(status().isOk()).andExpect(jsonPath("$.position").value("Recepcionista"));

        mvc.perform(put("/api/v1/staff/" + userId).with(as("AUXILIAR"))
                        .contentType("application/json")
                        .content("{\"name\":\"Laura María Peña Ortiz\",\"email\":\"laura@example.test\"}"))
                .andExpect(status().isOk());
        assertThat(db.queryForObject("SELECT cargo FROM auxiliares WHERE id_usuario=?", String.class, userId))
                .isEqualTo("Recepcionista");

        upload(jpeg(16)).andExpect(status().isOk()).andExpect(jsonPath("$.position").value("Recepcionista"));
        assertThat(db.queryForObject("SELECT cargo FROM auxiliares WHERE id_usuario=?", String.class, userId))
                .isEqualTo("Recepcionista");
    }

    @Test
    @DisplayName("CP-RF11-19: an auxiliar added from «Personal» starts with the default position")
    void staffRegistrationStartsWithDefaultPosition() throws Exception {
        mvc.perform(post("/api/v1/staff").with(as("AUXILIAR")).contentType("application/json")
                        .content("""
                                {"name":"Sofía Contreras Gómez","email":"sofia@example.test",
                                 "password":"ClaveSegura123!","role":"AUXILIAR"}
                                """))
                .andExpect(status().isCreated());

        assertThat(db.queryForList("""
                SELECT a.cargo FROM auxiliares a JOIN usuarios u ON u.id_usuario = a.id_usuario
                WHERE u.correo = 'sofia@example.test'
                """, String.class)).containsExactly("Auxiliar administrativa");
    }

    @Test
    @DisplayName("V26: the migration backfills an existing assistant account name")
    void backfillsLegacyAccountNames() throws Exception {
        var config = Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .schemas("rf_assistants").target(MigrationVersion.fromVersion("23"));
        config.load().migrate();
        db.update("""
                INSERT INTO rf_assistants.usuarios (nombre, correo, password_hash, id_rol, id_clinica)
                SELECT legacy.nombre, legacy.correo, 'unused', role.id_rol, 1
                FROM (VALUES ('Ana María del Carmen Pérez Ruiz', 'ana@example.test'),
                             ('Sara Rueda', 'sara@example.test'),
                             ('Lucía Gómez Rojas', 'lucia@example.test')) AS legacy (nombre, correo)
                CROSS JOIN rf_assistants.roles AS role
                WHERE role.nombre_rol = 'AUXILIAR'
                """);
        config.target(MigrationVersion.fromVersion("26")).load().migrate();

        assertThat(db.queryForList("""
                SELECT concat_ws('|', primer_nombre, segundo_nombre, primer_apellido, segundo_apellido)
                FROM rf_assistants.auxiliares ORDER BY id_auxiliar
                """, String.class))
                .containsExactly("Ana|María del Carmen|Pérez|Ruiz", "Sara|Rueda", "Lucía|Gómez|Rojas");
        assertThat(db.queryForList("SELECT activo FROM rf_assistants.auxiliares", Boolean.class))
                .containsOnly(true);
    }

    private ResultActions update() throws Exception {
        return update(UPDATE);
    }

    private ResultActions update(String body) throws Exception {
        return mvc.perform(put(PROFILE).with(as("AUXILIAR")).contentType("application/json").content(body));
    }

    private static String body(String position) {
        return """
                {"firstName":"Laura","secondName":"María","firstSurname":"Peña","secondSurname":"Ortiz",
                 "position":"%s","description":"Auxiliar de recepción"}
                """.formatted(position);
    }

    private ResultActions upload(byte[] bytes) throws Exception {
        return mvc.perform(multipart(HttpMethod.PUT, PHOTO)
                .file(new MockMultipartFile("photo", "photo.jpg", "image/jpeg", bytes)).with(as("AUXILIAR")));
    }

    private void assertPhotoStored() {
        assertThat(db.queryForMap("SELECT foto_url, foto_public_id FROM auxiliares WHERE id_auxiliar=?", assistantId))
                .containsEntry("foto_url", "https://example.test/assistant-photo")
                .containsEntry("foto_public_id", "assistant-profile-photo");
    }

    private static byte[] jpeg(int size) {
        byte[] data = new byte[size];
        data[0] = (byte) 0xff;
        data[1] = (byte) 0xd8;
        data[2] = (byte) 0xff;
        return data;
    }
}
