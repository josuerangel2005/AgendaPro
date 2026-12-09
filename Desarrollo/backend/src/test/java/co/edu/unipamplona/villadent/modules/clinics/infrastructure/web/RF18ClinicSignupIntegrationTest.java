package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.shared.email.CapturingJavaMailSenderFactory;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import co.edu.unipamplona.villadent.modules.users.EmailVerificationTestConfiguration;
import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.reminders.scheduler.enabled=false",
        "app.email.platform.user=plataforma@agendapro.test",
        "app.email.platform.password=secreto-de-aplicacion",
        "app.email.platform.sender=no-reply@agendapro.co",
        "app.email.platform.sender-name=AgendaPro"
})
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
@Import({TestcontainersConfiguration.class, EmailVerificationTestConfiguration.class})
class RF18ClinicSignupIntegrationTest {

    private static final String PASSWORD = "clave-segura";
    private static final String CONFIRMATION_EXPIRED =
            "El enlace de confirmación venció o ya fue usado.";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate db;

    @Autowired
    private PasswordHasher passwordHasher;

    @Autowired
    private CapturingJavaMailSenderFactory transport;

    @BeforeEach
    void clearMail() {
        transport.clear();
    }

    private String signupBody(String clinicName, String slug, String adminName, String email) {
        return """
                {"clinicName":"%s","slug":"%s","adminName":"%s","email":"%s","password":"%s","website":""}
                """.formatted(clinicName, slug, adminName, email, PASSWORD);
    }

    private void signup(String clinicName, String slug, String adminName, String email) throws Exception {
        mockMvc.perform(post("/api/v1/public/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody(clinicName, slug, adminName, email)))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.email").value(email));
    }

    @Test
    @DisplayName("CP-RF18-01: el registro crea la clínica y su primer administrador con los valores por defecto")
    void signupCreatesPendingClinicAndFirstAdmin() throws Exception {
        String slug = "clinica-nueva-01";
        String email = "admin-" + slug + "@example.test";

        signup("Clínica Nueva", slug, "Ana Pérez", email);

        Map<String, Object> clinic = db.queryForMap(
                "select id_clinica, activa, confirmada_en, nombre, zona_horaria, codigo_pais "
                        + "from clinicas where slug = ?", slug);
        assertThat(clinic.get("activa")).isEqualTo(false);
        assertThat(clinic.get("confirmada_en")).isNull();
        assertThat(clinic.get("nombre")).isEqualTo("Clínica Nueva");
        assertThat(clinic.get("zona_horaria")).isEqualTo("America/Bogota");
        assertThat(clinic.get("codigo_pais")).isEqualTo("57");

        long clinicId = ((Number) clinic.get("id_clinica")).longValue();
        List<Map<String, Object>> users = db.queryForList(
                "select id_usuario, nombre, correo, password_hash, correo_verificado_en "
                        + "from usuarios where id_clinica = ?", clinicId);
        assertThat(users).hasSize(1);
        assertThat(users.get(0).get("nombre")).isEqualTo("Ana Pérez");
        assertThat(users.get(0).get("correo")).isEqualTo(email);
        assertThat(users.get(0).get("correo_verificado_en")).isNull();
        assertThat(passwordHasher.matches(PASSWORD, (String) users.get(0).get("password_hash")))
                .isTrue();

        List<String> roles = db.queryForList(
                "select r.nombre_rol from usuario_roles ur join roles r on r.id_rol = ur.id_rol "
                        + "where ur.id_usuario = ?", String.class,
                ((Number) users.get(0).get("id_usuario")).longValue());
        assertThat(roles).containsExactly("ADMIN");

        Integer scheduleRows = db.queryForObject(
                "select count(*) from horarios_clinica where id_clinica = ? and activo = true",
                Integer.class, clinicId);
        assertThat(scheduleRows).isEqualTo(11);

        assertThat(transport.latestTokenTo(email)).isPresent();
    }

    @Test
    @DisplayName("CP-RF18-02: la clínica pendiente no es pública, el administrador no ingresa y la confirmación la activa")
    void pendingClinicIsHiddenUntilEmailConfirmation() throws Exception {
        String slug = "clinica-pendiente-02";
        String email = "admin-" + slug + "@example.test";
        signup("Clínica Pendiente", slug, "Luis Gómez", email);

        mockMvc.perform(get("/api/v1/public/clinic").header("X-Clinic-Slug", slug))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/v1/auth/login")
                        .header("X-Clinic-Slug", slug)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"%s"}
                                """.formatted(email, PASSWORD)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("CLINIC_SIGNUP_PENDING"))
                .andExpect(jsonPath("$.detail").value("Confirma tu correo para activar la cuenta."));

        String token = transport.latestTokenTo(email).orElseThrow();
        mockMvc.perform(post("/api/v1/public/signup/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"%s"}
                                """.formatted(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slug").value(slug));

        mockMvc.perform(get("/api/v1/public/clinic").header("X-Clinic-Slug", slug))
                .andExpect(status().isOk());

        TenantTestSupport.login(mockMvc, slug, email, PASSWORD);
    }

    @Test
    @DisplayName("CP-RF18-02: el enlace de confirmación vence a las 24 horas y sirve una sola vez")
    void confirmationLinkExpiresAndIsSingleUse() throws Exception {
        String slug = "clinica-token-02";
        String email = "admin-" + slug + "@example.test";
        signup("Clínica Token", slug, "Marta Ruiz", email);
        String token = transport.latestTokenTo(email).orElseThrow();

        mockMvc.perform(post("/api/v1/public/signup/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"%s"}
                                """.formatted(token)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/public/signup/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"%s"}
                                """.formatted(token)))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.code").value("SIGNUP_TOKEN_INVALID"))
                .andExpect(jsonPath("$.detail").value(CONFIRMATION_EXPIRED));

        String expiredEmail = "admin-expired-02@example.test";
        String expiredSlug = "clinica-vencida-02";
        signup("Clínica Vencida", expiredSlug, "Sara Díaz", expiredEmail);
        String expiredToken = transport.latestTokenTo(expiredEmail).orElseThrow();
        db.update("""
                update tokens_registro_clinica set expira_en = ?
                 where id_clinica = (select id_clinica from clinicas where slug = ?)
                """, Timestamp.from(Instant.now().minusSeconds(3600)), expiredSlug);

        mockMvc.perform(post("/api/v1/public/signup/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"%s"}
                                """.formatted(expiredToken)))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.detail").value(CONFIRMATION_EXPIRED));
    }

    @Test
    @DisplayName("CP-RF18-02: el reenvío responde siempre igual y entrega un enlace nuevo")
    void resendIssuesANewLinkWithoutRevealingAccounts() throws Exception {
        String slug = "clinica-reenvio-02";
        String email = "admin-" + slug + "@example.test";
        signup("Clínica Reenvío", slug, "Nora Silva", email);
        String firstToken = transport.latestTokenTo(email).orElseThrow();
        transport.clear();

        mockMvc.perform(post("/api/v1/public/signup/resend")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s"}
                                """.formatted(email)))
                .andExpect(status().isAccepted());

        String secondToken = transport.latestTokenTo(email).orElseThrow();
        assertThat(secondToken).isNotEqualTo(firstToken);

        mockMvc.perform(post("/api/v1/public/signup/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"%s"}
                                """.formatted(firstToken)))
                .andExpect(status().isGone());

        mockMvc.perform(post("/api/v1/public/signup/resend")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"nadie-por-aqui@example.test"}
                                """))
                .andExpect(status().isAccepted());
    }

    @Test
    @DisplayName("CP-RF18-03: el enlace se valida por formato, palabras reservadas y clínicas existentes")
    void slugRulesAreEnforced() throws Exception {
        mockMvc.perform(post("/api/v1/public/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody("Clínica Mala", "ab", "Ana", "ana-ab@example.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("SIGNUP_SLUG_INVALID"))
                .andExpect(jsonPath("$.detail").value(
                        "El enlace solo puede tener letras minúsculas, números y guiones (3 a 40 caracteres)."));

        mockMvc.perform(post("/api/v1/public/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody("Clínica Mala", "Mal_Slug", "Ana", "ana-mal@example.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("SIGNUP_SLUG_INVALID"));

        mockMvc.perform(post("/api/v1/public/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody("Clínica Mala", "admin", "Ana", "ana-admin@example.test")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SIGNUP_SLUG_TAKEN"))
                .andExpect(jsonPath("$.detail").value("Ese enlace ya está en uso."));

        TenantTestSupport.createClinic(db, "clinica-existente-03", "Existente", true);
        mockMvc.perform(post("/api/v1/public/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody("Clínica Mala", "clinica-existente-03", "Ana", "ana-existente@example.test")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Ese enlace ya está en uso."));

        TenantTestSupport.createClinic(db, "clinica-borrada-03", "Borrada", true);
        db.update("update clinicas set eliminada_en = ? where slug = ?",
                Timestamp.from(Instant.now()), "clinica-borrada-03");
        mockMvc.perform(post("/api/v1/public/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody("Clínica Mala", "clinica-borrada-03", "Ana", "ana-borrada@example.test")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Ese enlace ya está en uso."));
    }

    @Test
    @DisplayName("CP-RF18-03: el correo se valida por formato y por cuentas existentes")
    void emailRulesAreEnforced() throws Exception {
        mockMvc.perform(post("/api/v1/public/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody("Clínica Correo", "clinica-correo-03", "Ana", "sin-arroba")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("SIGNUP_EMAIL_INVALID"))
                .andExpect(jsonPath("$.detail").value("El correo no es válido."));

        long clinicId = TenantTestSupport.createClinic(db, "clinica-dueno-03", "Dueño", true);
        TenantTestSupport.createUser(db, clinicId, "Otra", "ocupado@example.test",
                passwordHasher.hash(PASSWORD), "ADMIN");

        mockMvc.perform(post("/api/v1/public/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody("Clínica Correo", "clinica-correo-03", "Ana", "ocupado@example.test")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SIGNUP_EMAIL_TAKEN"))
                .andExpect(jsonPath("$.detail").value("Ese correo ya tiene una cuenta."));
    }

    @Test
    @DisplayName("CP-RF18-03: la disponibilidad del enlace responde si puede usarse y por qué no")
    void slugAvailabilityReportsAvailabilityAndReason() throws Exception {
        mockMvc.perform(get("/api/v1/public/signup/slug-availability")
                        .param("slug", "clinica-libre-03"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true))
                .andExpect(jsonPath("$.reason").doesNotExist());

        mockMvc.perform(get("/api/v1/public/signup/slug-availability")
                        .param("slug", "admin"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.reason").value("Ese enlace ya está en uso."));

        mockMvc.perform(get("/api/v1/public/signup/slug-availability")
                        .param("slug", "x"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.reason").value(
                        "El enlace solo puede tener letras minúsculas, números y guiones (3 a 40 caracteres)."));
    }
}
