package co.edu.unipamplona.villadent.modules.users.infrastructure.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class OwnerBackfillRunnerIntegrationTest {

    @Autowired
    private JdbcTemplate db;

    @Autowired
    @Qualifier("platformJdbcTemplate")
    private JdbcTemplate platformJdbc;

    @Autowired
    private PasswordHasher passwordHasher;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository users;

    private OwnerBackfillRunner runner() {
        return new OwnerBackfillRunner(platformJdbc, passwordHasher, true);
    }

    @Test
    @DisplayName("V33: a clinic without an administrator receives a placeholder owner once")
    void createsOnePlaceholderOwnerAndIsIdempotent() {
        String slug = "owner-" + UUID.randomUUID();
        long clinicId = TenantTestSupport.createClinic(db, slug, "Clínica dueño", true);
        String email = "dueno+" + clinicId + "@villadent.co";

        runner().run(null);
        runner().run(null);

        assertThat(platformJdbc.queryForObject("""
                select count(*)
                from usuarios u
                join usuario_roles ur on ur.id_usuario = u.id_usuario
                join roles r on r.id_rol = ur.id_rol
                where u.id_clinica = ? and u.correo = ? and r.nombre_rol = 'ADMIN'
                """, Integer.class, clinicId, email)).isEqualTo(1);
        assertThat(platformJdbc.queryForObject(
                "select debe_cambiar_password from usuarios where id_clinica = ? and correo = ?",
                Boolean.class, clinicId, email)).isTrue();
        assertThat(platformJdbc.queryForObject(
                "select correo_verificado_en is not null from usuarios where id_clinica = ? and correo = ?",
                Boolean.class, clinicId, email)).isTrue();
    }

    @Test
    @DisplayName("V33: the placeholder owner cannot sign in with an unknown password")
    void placeholderOwnerHasNoUsablePassword() throws Exception {
        String slug = "owner-login-" + UUID.randomUUID();
        long clinicId = TenantTestSupport.createClinic(db, slug, "Clínica dueño login", true);
        runner().run(null);
        String email = "dueno+" + clinicId + "@villadent.co";

        mockMvc.perform(post("/api/v1/auth/login")
                        .header("X-Clinic-Slug", slug)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"no-es-la-contraseña"}
                                """.formatted(email)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("V33: a clinic that already has an administrator receives no second owner")
    void doesNotCreateAnOwnerWhenTheClinicAlreadyHasOne() {
        String slug = "owner-present-" + UUID.randomUUID();
        long clinicId = TenantTestSupport.createClinic(db, slug, "Clínica con dueño", true);
        TenantTestSupport.createUser(db, clinicId, "Dueño existente",
                "dueno-existente-" + UUID.randomUUID() + "@villadent.co",
                passwordHasher.hash("clave-segura"), "ADMIN");

        runner().run(null);

        assertThat(platformJdbc.queryForObject("""
                select count(*)
                from usuarios u
                join usuario_roles ur on ur.id_usuario = u.id_usuario
                join roles r on r.id_rol = ur.id_rol
                where u.id_clinica = ? and r.nombre_rol = 'ADMIN'
                """, Integer.class, clinicId)).isEqualTo(1);
    }

    @Test
    @DisplayName("V33: the platform resets the placeholder owner and forces a password change")
    void platformResetsThePlaceholderOwner() throws Exception {
        String slug = "owner-reset-" + UUID.randomUUID();
        long clinicId = TenantTestSupport.createClinic(db, slug, "Clínica reset", true);
        runner().run(null);
        String ownerEmail = "dueno+" + clinicId + "@villadent.co";
        Long ownerId = platformJdbc.queryForObject(
                "select id_usuario from usuarios where id_clinica = ? and correo = ?",
                Long.class, clinicId, ownerEmail);

        String platformEmail = "plataforma-" + UUID.randomUUID() + "@villadent.co";
        users.save(User.createVerified("Plataforma de prueba", platformEmail,
                passwordHasher.hash("clave-plataforma"), Set.of(Role.PLATAFORMA), null, Instant.now()));
        String platformToken = login(platformEmail, "clave-plataforma", null);

        String resetBody = mockMvc.perform(post(
                        "/api/v1/platform/clinics/{clinicId}/staff/{userId}/password/reset",
                        clinicId, ownerId)
                        .header("Authorization", "Bearer " + platformToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String temporaryPassword = com.jayway.jsonpath.JsonPath.read(resetBody, "$.temporaryPassword");

        String ownerToken = login(ownerEmail, temporaryPassword, slug);
        mockMvc.perform(put("/api/v1/auth/password")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"currentPassword":"%s","newPassword":"clave-nueva-segura"}
                                """.formatted(temporaryPassword)))
                .andExpect(status().isOk());

        String finalToken = login(ownerEmail, "clave-nueva-segura", slug);
        mockMvc.perform(get("/api/v1/staff")
                        .header("Authorization", "Bearer " + finalToken))
                .andExpect(status().isOk());
    }

    private String login(String email, String password, String clinicSlug) throws Exception {
        var request = post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"%s","password":"%s"}
                        """.formatted(email, password));
        if (clinicSlug != null) {
            request.header("X-Clinic-Slug", clinicSlug);
        }
        String body = mockMvc.perform(request)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return com.jayway.jsonpath.JsonPath.read(body, "$.token");
    }
}
