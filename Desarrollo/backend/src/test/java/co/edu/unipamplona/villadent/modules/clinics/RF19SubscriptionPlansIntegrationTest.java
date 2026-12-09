package co.edu.unipamplona.villadent.modules.clinics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.modules.users.EmailVerificationTestConfiguration;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

@Import({TestcontainersConfiguration.class, EmailVerificationTestConfiguration.class})
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.reminders.scheduler.enabled=false",
        "app.email.platform.user=plataforma@agendapro.test",
        "app.email.platform.password=secreto-de-aplicacion",
        "app.email.platform.sender=no-reply@agendapro.co",
        "app.email.platform.sender-name=AgendaPro"})
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class RF19SubscriptionPlansIntegrationTest {

    private static final ZoneId BOGOTA = ZoneId.of("America/Bogota");
    private static final String PASSWORD = "clave-segura";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate db;

    @Autowired
    private PasswordHasher passwordHasher;

    @Autowired
    private UserRepository users;

    private String platformToken;
    private String adminToken;
    private String auxiliarToken;

    @BeforeEach
    void setUp() throws Exception {
        db.update("update clinicas set plan = 'PRO', plan_vence_en = null where id_clinica = 1");
        platformToken = platformLogin();
        adminToken = staffToken(Role.ADMIN, "rf19-admin");
        auxiliarToken = staffToken(Role.AUXILIAR, "rf19-aux");
    }

    @AfterEach
    void tearDown() {
        db.update("update clinicas set plan = 'PRO', plan_vence_en = null where id_clinica = 1");
    }

    private String platformLogin() throws Exception {
        String email = "rf19-plataforma-" + UUID.randomUUID() + "@agendapro.co";
        users.save(User.create(
                "Administrador de plataforma", email, passwordHasher.hash(PASSWORD), Role.PLATAFORMA));
        return TenantTestSupport.login(mockMvc, null, email, PASSWORD);
    }

    private String staffToken(Role role, String prefix) throws Exception {
        String email = prefix + "-" + UUID.randomUUID() + "@agendapro.co";
        TenantTestSupport.createUser(
                db, 1L, "Staff " + role.name(), email, passwordHasher.hash(PASSWORD), role.name());
        return TenantTestSupport.login(mockMvc, "villadent", email, PASSWORD);
    }

    @Test
    @DisplayName("CP-RF19-01: existing clinics stay Pro and a public signup starts on Gratis")
    void existingAndSignupPlans() throws Exception {
        assertThat(db.queryForObject(
                "select plan from clinicas where id_clinica = 1", String.class)).isEqualTo("PRO");
        assertThat(db.queryForObject(
                "select plan_vence_en from clinicas where id_clinica = 1", LocalDate.class)).isNull();

        mockMvc.perform(get("/api/v1/platform/clinics")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(platformToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].plan").value("PRO"))
                .andExpect(jsonPath("$[0].planExpiresOn").value(nullValue()));

        String slug = "rf19-" + UUID.randomUUID().toString().substring(0, 8);
        String email = "rf19-signup-" + UUID.randomUUID() + "@agendapro.co";
        mockMvc.perform(post("/api/v1/public/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"clinicName":"Clínica RF19","slug":"%s","adminName":"Admin RF19",
                                 "email":"%s","password":"%s","website":""}
                                """.formatted(slug, email, PASSWORD)))
                .andExpect(status().isAccepted());

        assertThat(db.queryForObject(
                "select plan from clinicas where slug = ?", String.class, slug)).isEqualTo("GRATIS");
        assertThat(db.queryForObject(
                "select plan_vence_en from clinicas where slug = ?", LocalDate.class, slug)).isNull();
    }

    @Test
    @DisplayName("CP-RF19-03: the platform changes the plan and the change is audited")
    void changePlanIsAudited() throws Exception {
        mockMvc.perform(patch("/api/v1/platform/clinics/1/plan")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(platformToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"plan":"GRATIS","expiresOn":null}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("GRATIS"))
                .andExpect(jsonPath("$.planExpiresOn").value(nullValue()));

        assertThat(db.queryForObject(
                "select plan from clinicas where id_clinica = 1", String.class)).isEqualTo("GRATIS");
        assertThat(db.queryForObject("""
                select count(*) from auditoria_plataforma
                 where accion = 'cambiar_plan' and id_clinica_objetivo = 1
                """, Long.class)).isPositive();

        mockMvc.perform(patch("/api/v1/platform/clinics/1/plan")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"plan":"PRO","expiresOn":null}
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("CP-RF19-04: an expired Pro answers Gratis and the notice shows before expiry")
    void expiringAndExpiredPro() throws Exception {
        LocalDate soon = LocalDate.now(BOGOTA).plusDays(3);
        db.update("update clinicas set plan = 'PRO', plan_vence_en = ? where id_clinica = 1",
                java.sql.Date.valueOf(soon));

        mockMvc.perform(get("/api/v1/plan")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("PRO"))
                .andExpect(jsonPath("$.expiresOn").value(soon.toString()))
                .andExpect(jsonPath("$.expiringSoon").value(true));

        LocalDate past = LocalDate.now(BOGOTA).minusDays(1);
        db.update("update clinicas set plan = 'PRO', plan_vence_en = ? where id_clinica = 1",
                java.sql.Date.valueOf(past));

        mockMvc.perform(get("/api/v1/plan")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("GRATIS"))
                .andExpect(jsonPath("$.expiresOn").value(nullValue()))
                .andExpect(jsonPath("$.expiringSoon").value(false));
    }

    @Test
    @DisplayName("CP-RF19-05: the administrator reads the plan with usage and contact")
    void planEndpoint() throws Exception {
        mockMvc.perform(get("/api/v1/plan")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("PRO"))
                .andExpect(jsonPath("$.usage.appointmentLimit").value(nullValue()))
                .andExpect(jsonPath("$.usage.dentistLimit").value(nullValue()))
                .andExpect(jsonPath("$.usage.appointmentsThisMonth").isNumber())
                .andExpect(jsonPath("$.usage.activeDentists").isNumber())
                .andExpect(jsonPath("$.contactEmail").value("soporte@agendapro.co"));

        mockMvc.perform(get("/api/v1/plan")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(auxiliarToken)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/plan"))
                .andExpect(status().isUnauthorized());
    }
}
