package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PurgeExpiredSignupUseCase;
import co.edu.unipamplona.villadent.modules.users.EmailVerificationTestConfiguration;
import co.edu.unipamplona.villadent.shared.email.CapturingJavaMailSenderFactory;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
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
class RF18SignupExpiryIntegrationTest {

    private static final String PASSWORD = "clave-segura";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate db;

    @Autowired
    private CapturingJavaMailSenderFactory transport;

    @Autowired
    private PurgeExpiredSignupUseCase purgeExpired;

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

    private long clinicId(String slug) {
        return db.queryForObject(
                "select id_clinica from clinicas where slug = ?", Long.class, slug);
    }

    private void backdateCreatedAt(long clinicId, long days) {
        db.update("update clinicas set creado_en = ? where id_clinica = ?",
                Timestamp.from(Instant.now().minus(days, ChronoUnit.DAYS)), clinicId);
    }

    @Test
    @DisplayName("CP-RF18-06: vencimiento de registros sin confirmar")
    void expiredUnconfirmedSignupIsDeletedAndFreesSlugAndEmail() throws Exception {
        String expiredSlug = "clinica-vencida-06";
        String expiredEmail = "admin-vencida-06@example.test";
        signup("Clínica Vencida", expiredSlug, "Ana Pérez", expiredEmail);
        long expiredId = clinicId(expiredSlug);
        backdateCreatedAt(expiredId, 8);

        String youngSlug = "clinica-joven-06";
        String youngEmail = "admin-joven-06@example.test";
        signup("Clínica Joven", youngSlug, "Luis Gómez", youngEmail);
        long youngId = clinicId(youngSlug);

        String confirmedSlug = "clinica-confirmada-06";
        String confirmedEmail = "admin-confirmada-06@example.test";
        signup("Clínica Confirmada", confirmedSlug, "Marta Ruiz", confirmedEmail);
        long confirmedId = clinicId(confirmedSlug);
        String token = transport.latestTokenTo(confirmedEmail).orElseThrow();
        mockMvc.perform(post("/api/v1/public/signup/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"%s"}
                                """.formatted(token)))
                .andExpect(status().isOk());
        backdateCreatedAt(confirmedId, 8);

        int purged = purgeExpired.purgeExpired();

        assertThat(purged).isEqualTo(1);

        Integer expiredClinics = db.queryForObject(
                "select count(*) from clinicas where id_clinica = ?", Integer.class, expiredId);
        assertThat(expiredClinics).isZero();
        Integer expiredUsers = db.queryForObject(
                "select count(*) from usuarios where id_clinica = ?", Integer.class, expiredId);
        assertThat(expiredUsers).isZero();
        Integer expiredTokens = db.queryForObject(
                "select count(*) from tokens_registro_clinica where id_clinica = ?",
                Integer.class, expiredId);
        assertThat(expiredTokens).isZero();

        signup("Clínica Vencida Otra Vez", expiredSlug, "Ana Pérez", expiredEmail);
        assertThat(db.queryForObject(
                "select count(*) from clinicas where slug = ?", Integer.class, expiredSlug))
                .isEqualTo(1);

        assertThat(db.queryForObject(
                "select count(*) from clinicas where id_clinica = ?", Integer.class, youngId))
                .isEqualTo(1);
        assertThat(db.queryForObject(
                "select count(*) from usuarios where id_clinica = ?", Integer.class, youngId))
                .isEqualTo(1);

        Map<String, Object> confirmed = db.queryForMap(
                "select confirmada_en from clinicas where id_clinica = ?", confirmedId);
        assertThat(confirmed.get("confirmada_en")).isNotNull();
        assertThat(db.queryForObject(
                "select count(*) from usuarios where id_clinica = ?", Integer.class, confirmedId))
                .isEqualTo(1);
    }

    @Test
    @DisplayName("CP-RF18-06: a clinic not created by the public signup is never expired")
    void unconfirmedClinicWithoutSignupIsKept() {
        // The demo seeder inserts its clinic without confirmada_en; only signups expire.
        long clinicId = co.edu.unipamplona.villadent.support.TenantTestSupport.createClinic(
                db, "clinica-sembrada-06", "Clínica Sembrada", true);
        db.update("update clinicas set confirmada_en = null where id_clinica = ?", clinicId);
        backdateCreatedAt(clinicId, 30);

        purgeExpired.purgeExpired();

        assertThat(db.queryForObject(
                "select count(*) from clinicas where id_clinica = ?", Integer.class, clinicId))
                .isEqualTo(1);
    }
}
