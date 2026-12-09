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
        "app.rate-limit.enabled=true",
        "app.rate-limit.signup-per-hour=2",
        "app.verification.client-ip-header=X-Forwarded-For",
        "app.email.platform.user=plataforma@agendapro.test",
        "app.email.platform.password=secreto-de-aplicacion",
        "app.email.platform.sender=no-reply@agendapro.co",
        "app.email.platform.sender-name=AgendaPro"
})
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
@Import({TestcontainersConfiguration.class, EmailVerificationTestConfiguration.class})
class RF18ClinicSignupRateLimitIntegrationTest {

    private static final String PASSWORD = "clave-segura";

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

    private String signupBody(String slug, String email, String website) {
        return """
                {"clinicName":"Clínica Limitada","slug":"%s","adminName":"Ana Límite","email":"%s","password":"%s","website":"%s"}
                """.formatted(slug, email, PASSWORD, website);
    }

    @Test
    @DisplayName("CP-RF18-04: el señuelo responde como éxito sin crear nada y el límite por IP responde 429")
    void honeypotSilentlySucceedsAndRateLimitBlocks() throws Exception {
        mockMvc.perform(post("/api/v1/public/signup")
                        .header("X-Forwarded-For", "203.0.113.7")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody("clinica-honeypot-04", "bot-honeypot-04@example.test",
                                "https://spam.example")))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.email").value("bot-honeypot-04@example.test"));

        Integer created = db.queryForObject(
                "select count(*) from clinicas where slug = ?", Integer.class, "clinica-honeypot-04");
        assertThat(created).isZero();
        assertThat(transport.count()).isZero();

        mockMvc.perform(post("/api/v1/public/signup")
                        .header("X-Forwarded-For", "203.0.113.7")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody("clinica-limite-04", "admin-limite-04@example.test", "")))
                .andExpect(status().isAccepted());

        mockMvc.perform(post("/api/v1/public/signup")
                        .header("X-Forwarded-For", "203.0.113.7")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody("clinica-extra-04", "admin-extra-04@example.test", "")))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(jsonPath("$.detail").value("Demasiados intentos. Intenta de nuevo más tarde."));
    }

    @Test
    @DisplayName("CP-RF18-04: los primeros pasos solo los ve el administrador y reflejan los datos de la clínica")
    void onboardingChecklistIsAdminOnlyAndReadsClinicData() throws Exception {
        long clinicId = TenantTestSupport.createClinic(db, "clinica-pasos-04", "Clínica Pasos", true);
        String adminEmail = TenantTestSupport.uniqueEmail("admin-pasos");
        TenantTestSupport.createUser(db, clinicId, "Admin Pasos", adminEmail,
                passwordHasher.hash(PASSWORD), "ADMIN");
        String auxiliarEmail = TenantTestSupport.uniqueEmail("auxiliar-pasos");
        TenantTestSupport.createUser(db, clinicId, "Auxiliar Pasos", auxiliarEmail,
                passwordHasher.hash(PASSWORD), "AUXILIAR");

        mockMvc.perform(get("/api/v1/onboarding/checklist")
                        .header("X-Clinic-Slug", "clinica-pasos-04"))
                .andExpect(status().is4xxClientError());

        String auxiliarToken = TenantTestSupport.login(mockMvc, "clinica-pasos-04", auxiliarEmail, PASSWORD);
        mockMvc.perform(get("/api/v1/onboarding/checklist")
                        .header("X-Clinic-Slug", "clinica-pasos-04")
                        .header("Authorization", TenantTestSupport.bearer(auxiliarToken)))
                .andExpect(status().isForbidden());

        String adminToken = TenantTestSupport.login(mockMvc, "clinica-pasos-04", adminEmail, PASSWORD);
        mockMvc.perform(get("/api/v1/onboarding/checklist")
                        .header("X-Clinic-Slug", "clinica-pasos-04")
                        .header("Authorization", TenantTestSupport.bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[0].key").value("schedule"))
                .andExpect(jsonPath("$[0].done").value(false))
                .andExpect(jsonPath("$[1].key").value("procedures"))
                .andExpect(jsonPath("$[1].done").value(false))
                .andExpect(jsonPath("$[2].key").value("dentists"))
                .andExpect(jsonPath("$[2].done").value(false))
                .andExpect(jsonPath("$[3].key").value("whatsapp"))
                .andExpect(jsonPath("$[3].done").value(false));

        TenantTestSupport.createProcedure(db, clinicId, "Limpieza", 30);
        TenantTestSupport.createDentist(db, clinicId, "Dra. Pasos");
        db.update("""
                insert into credenciales_whatsapp
                    (id_clinica, phone_number_id, numero_negocio, token_cifrado, activo)
                values (?, 'pn-pasos', '3000000000', 'cifrado', true)
                """, clinicId);
        db.update("""
                update horarios_clinica set hora_inicio = '09:00'
                 where id_clinica = ? and dia_semana = 1 and nombre_turno = 'Mañana'
                """, clinicId);

        mockMvc.perform(get("/api/v1/onboarding/checklist")
                        .header("X-Clinic-Slug", "clinica-pasos-04")
                        .header("Authorization", TenantTestSupport.bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].done").value(true))
                .andExpect(jsonPath("$[1].done").value(true))
                .andExpect(jsonPath("$[2].done").value(true))
                .andExpect(jsonPath("$[3].done").value(true));
    }
}
