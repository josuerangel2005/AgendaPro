package co.edu.unipamplona.villadent.modules.clinics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import com.jayway.jsonpath.JsonPath;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.UUID;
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
import org.springframework.test.web.servlet.MvcResult;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class RNF08ClinicMetricsIntegrationTest {

    private static final String PASSWORD = "clave-segura";
    private static final ZoneId CLINIC_ZONE = ZoneId.of("America/Bogota");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository users;

    @Autowired
    private PasswordHasher passwordHasher;

    @Autowired
    private JdbcTemplate db;

    private String platformToken;
    private long clinicA;
    private long clinicB;
    private String staffEmail;
    private String auxiliarToken;
    private String clinicSlugA;

    @BeforeEach
    void setUp() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        platformToken = platformLogin();
        clinicSlugA = "rnf07-a-" + suffix;
        clinicA = TenantTestSupport.createClinic(db, clinicSlugA, "Clínica Métricas A", true);
        clinicB = TenantTestSupport.createClinic(db, "rnf07-b-" + suffix, "Clínica Métricas B", true);
        staffEmail = TenantTestSupport.uniqueEmail("rnf07-auxiliar");
        TenantTestSupport.createUser(db, clinicA, "Auxiliar Métricas", staffEmail,
                passwordHasher.hash(PASSWORD), "AUXILIAR");
        auxiliarToken = TenantTestSupport.login(mockMvc, clinicSlugA, staffEmail, PASSWORD);
        seedClinicA();
        TenantTestSupport.createPatient(db, clinicB, "Paciente B", TenantTestSupport.uniquePhone());
    }

    private String platformLogin() throws Exception {
        String email = "plataforma-" + UUID.randomUUID() + "@agendapro.co";
        users.save(User.create("Administrador de plataforma", email,
                passwordHasher.hash(PASSWORD), Role.PLATAFORMA));
        return TenantTestSupport.login(mockMvc, null, email, PASSWORD);
    }

    private void seedClinicA() {
        long activeDentist = TenantTestSupport.createDentist(db, clinicA, "Odontólogo activo");
        long inactiveDentist = TenantTestSupport.createDentist(db, clinicA, "Odontólogo inactivo");
        db.update("update odontologos set activo = false where id_odontologo = ?", inactiveDentist);
        long procedureId = TenantTestSupport.createProcedure(db, clinicA, "Limpieza", 30);
        long patientOne = TenantTestSupport.createPatient(db, clinicA, "Paciente Uno", TenantTestSupport.uniquePhone());
        long patientTwo = TenantTestSupport.createPatient(db, clinicA, "Paciente Dos", TenantTestSupport.uniquePhone());
        TenantTestSupport.createPatient(db, clinicA, "Paciente Tres", TenantTestSupport.uniquePhone());

        LocalDate today = LocalDate.now(CLINIC_ZONE);
        LocalDate firstOfMonth = today.withDayOfMonth(1);
        LocalDate previousMonth = firstOfMonth.minusDays(1);

        long pending = TenantTestSupport.createAppointment(db, clinicA, patientOne, activeDentist,
                procedureId, today, LocalTime.of(8, 0), "RNF08-P1", "PENDIENTE");
        long confirmed = TenantTestSupport.createAppointment(db, clinicA, patientTwo, activeDentist,
                procedureId, today, LocalTime.of(9, 0), "RNF08-C1", "CONFIRMADA");
        long cancelled = TenantTestSupport.createAppointment(db, clinicA, patientOne, activeDentist,
                procedureId, today, LocalTime.of(10, 0), "RNF08-X1", "CANCELADA");
        TenantTestSupport.createAppointment(db, clinicA, patientTwo, activeDentist,
                procedureId, previousMonth, LocalTime.of(8, 0), "RNF08-OLD", "PENDIENTE");

        LocalDateTime now = LocalDateTime.now(CLINIC_ZONE);
        reminder(pending, "ENVIADO", now.minusDays(1));
        reminder(confirmed, "ENVIADO", now.minusDays(5));
        reminder(pending, "FALLIDO", null);
        reminder(confirmed, "ENVIADO", now.minusDays(40));
        reminder(cancelled, "PROGRAMADO", null);
    }

    private void reminder(long appointmentId, String state, LocalDateTime sentAt) {
        db.update("""
                insert into recordatorios
                    (id_cita, id_clinica, canal, tipo, programado_para, fecha_envio, estado_envio)
                values (?, ?, 'WHATSAPP', 'RECORDATORIO', now(), ?, ?)
                """, appointmentId, clinicA,
                sentAt == null ? null : java.sql.Timestamp.valueOf(sentAt), state);
    }

    @Test
    @DisplayName("CP-RNF08-01: the platform reads each clinic's metrics without mixing clinics")
    void thePlatformReadsScopedClinicMetrics() throws Exception {
        mockMvc.perform(get("/api/v1/platform/clinics/{id}/metrics", clinicA)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(platformToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.appointmentsThisMonth").value(2))
                .andExpect(jsonPath("$.patients").value(3))
                .andExpect(jsonPath("$.activeDentists").value(1))
                .andExpect(jsonPath("$.remindersSent30d").value(2))
                .andExpect(jsonPath("$.remindersFailed30d").value(1))
                .andExpect(jsonPath("$.lastStaffLoginAt").isNotEmpty());

        mockMvc.perform(get("/api/v1/platform/clinics/{id}/metrics", clinicB)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(platformToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.appointmentsThisMonth").value(0))
                .andExpect(jsonPath("$.patients").value(1))
                .andExpect(jsonPath("$.activeDentists").value(0))
                .andExpect(jsonPath("$.remindersSent30d").value(0))
                .andExpect(jsonPath("$.remindersFailed30d").value(0))
                .andExpect(jsonPath("$.lastStaffLoginAt").isEmpty());
    }

    @Test
    @DisplayName("CP-RNF08-01: the last staff login is recorded only after a successful sign-in")
    void theLastStaffLoginIsRecordedOnlyAfterASuccessfulSignIn() throws Exception {
        String freshSlug = "rnf07-c-" + UUID.randomUUID().toString().substring(0, 8);
        long freshClinic = TenantTestSupport.createClinic(db, freshSlug, "Clínica Métricas C", true);
        String email = TenantTestSupport.uniqueEmail("rnf07-fresh");
        TenantTestSupport.createUser(db, freshClinic, "Auxiliar Nuevo", email,
                passwordHasher.hash(PASSWORD), "AUXILIAR");

        mockMvc.perform(get("/api/v1/platform/clinics/{id}/metrics", freshClinic)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(platformToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lastStaffLoginAt").isEmpty());

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Clinic-Slug", freshSlug)
                        .content("""
                                {"email": "%s", "password": "clave-equivocada"}
                                """.formatted(email)))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/platform/clinics/{id}/metrics", freshClinic)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(platformToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lastStaffLoginAt").isEmpty());

        TenantTestSupport.login(mockMvc, freshSlug, email, PASSWORD);

        MvcResult afterLogin = mockMvc.perform(get("/api/v1/platform/clinics/{id}/metrics", freshClinic)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(platformToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lastStaffLoginAt").isNotEmpty())
                .andReturn();
        String lastLogin = JsonPath.read(afterLogin.getResponse().getContentAsString(), "$.lastStaffLoginAt");
        assertThat(lastLogin).endsWith("Z");
    }

    @Test
    @DisplayName("CP-RNF08-01: only the platform role reads clinic metrics")
    void onlyThePlatformRoleReadsClinicMetrics() throws Exception {
        mockMvc.perform(get("/api/v1/platform/clinics/{id}/metrics", clinicA)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(auxiliarToken)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        mockMvc.perform(get("/api/v1/platform/clinics/{id}/metrics", clinicA))
                .andExpect(status().isUnauthorized());
    }
}
