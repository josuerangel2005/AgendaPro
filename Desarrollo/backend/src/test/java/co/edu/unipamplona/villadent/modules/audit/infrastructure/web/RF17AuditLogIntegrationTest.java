package co.edu.unipamplona.villadent.modules.audit.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.CancelReminderUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MvcResult;

@Import({TestcontainersConfiguration.class, RF17AuditLogIntegrationTest.AuditReminderConfig.class})
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.platform.reserved-hosts=rpi-edge-node.taile6a422.ts.net"
})
@AutoConfigureMockMvc
@ActiveProfiles("e2e")
@ExtendWith(ClinicOneTenantExtension.class)
class RF17AuditLogIntegrationTest {

    private static final java.time.ZoneId CLINIC_ZONE = java.time.ZoneId.of("America/Bogota");

    private static final String PASSWORD = "clave-segura";
    private static final AtomicReference<Long> FAILING_APPOINTMENT = new AtomicReference<>();

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JdbcTemplate db;
    @Autowired
    private UserRepository users;
    @Autowired
    private PasswordHasher passwordHasher;
    @Autowired
    @Qualifier("dataSource")
    private DataSource applicationDataSource;

    private String platformToken;

    @BeforeEach
    void setUp() throws Exception {
        FAILING_APPOINTMENT.set(null);
        platformToken = platformLogin();
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class AuditReminderConfig {

        @Bean
        @Primary
        CancelReminderUseCase auditCancelReminder() {
            return appointmentId -> {
                if (appointmentId.equals(FAILING_APPOINTMENT.get())) {
                    throw new IllegalStateException("reminder failure");
                }
            };
        }
    }

    @Test
    @DisplayName("CP-RF17-01: cada acción de la clínica registra una entrada con sus campos")
    void staffActionsWriteOneEntryEach() throws Exception {
        Scenario scenario = scenario("rf17-a");
        LocalDate date = nextWeekday();

        mockMvc.perform(get("/api/v1/patients")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/patients/{id}/export", scenario.patientId())
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk());

        MvcResult booked = mockMvc.perform(post("/api/v1/appointments")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookBody(scenario, date, "09:00")))
                .andExpect(status().isCreated())
                .andReturn();
        long appointmentId = readId(booked);

        mockMvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointmentId)
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"date\":\"" + date + "\",\"time\":\"10:00\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/v1/appointments/{id}/status", appointmentId)
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"CONFIRMADA\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/v1/appointments/{id}/status", appointmentId)
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"CANCELADA\"}"))
                .andExpect(status().isOk());

        assertThat(entries(scenario.clinicId(), "ver_paciente")).isEqualTo(1);
        assertThat(entries(scenario.clinicId(), "exportar_datos_paciente")).isEqualTo(1);
        assertThat(entries(scenario.clinicId(), "crear_cita")).isEqualTo(1);
        assertThat(entries(scenario.clinicId(), "reprogramar_cita")).isEqualTo(1);
        assertThat(entries(scenario.clinicId(), "cambiar_estado_cita")).isEqualTo(1);
        assertThat(entries(scenario.clinicId(), "cancelar_cita")).isEqualTo(1);

        Map<String, Object> created = db.queryForMap("""
                select ocurrido_en, tipo_actor, id_usuario, nombre_usuario, roles, accion,
                       tipo_objetivo, id_objetivo, ip
                  from auditoria_clinica
                 where id_clinica = ? and accion = 'crear_cita'
                """, scenario.clinicId());
        assertThat(created.get("tipo_actor")).isEqualTo("STAFF");
        assertThat(((Number) created.get("id_usuario")).longValue()).isEqualTo(scenario.adminId());
        assertThat(created.get("nombre_usuario")).isEqualTo("Administradora RF17");
        assertThat(created.get("roles").toString()).contains("ADMIN");
        assertThat(created.get("tipo_objetivo")).isEqualTo("CITA");
        assertThat(created.get("id_objetivo")).isEqualTo(String.valueOf(appointmentId));
        assertThat(created.get("ip")).isNotNull();
        assertThat(created.get("ocurrido_en")).isNotNull();
        assertThat(entries(scenario.clinicId(), "eliminar_datos_paciente")).isZero();
    }

    @Test
    @DisplayName("CP-RF17-01: si la acción falla, la entrada de auditoría se revierte")
    void rolledBackActionLeavesNoEntry() throws Exception {
        Scenario scenario = scenario("rf17-b");
        LocalDate date = nextWeekday();

        MvcResult booked = mockMvc.perform(post("/api/v1/appointments")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookBody(scenario, date, "11:00")))
                .andExpect(status().isCreated())
                .andReturn();
        long appointmentId = readId(booked);
        assertThat(entries(scenario.clinicId(), "crear_cita")).isEqualTo(1);

        FAILING_APPOINTMENT.set(appointmentId);
        assertThatThrownBy(() -> mockMvc.perform(patch("/api/v1/appointments/{id}/status", appointmentId)
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"CANCELADA\"}")))
                .hasRootCauseMessage("reminder failure");

        assertThat(entries(scenario.clinicId(), "cancelar_cita")).isZero();
        assertThat(db.queryForObject(
                "select estado from citas where id_cita = ?", String.class, appointmentId))
                .isEqualTo("PENDIENTE");
    }

    @Test
    @DisplayName("CP-RF17-02: la aplicación no modifica ni elimina la auditoría y la purga sí")
    void auditRowsAreImmutableForTheApplication() throws Exception {
        Scenario scenario = scenario("rf17-c");
        LocalDate date = nextWeekday();
        mockMvc.perform(post("/api/v1/appointments")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookBody(scenario, date, "09:00")))
                .andExpect(status().isCreated());

        Long auditId = db.queryForObject(
                "select id_auditoria from auditoria_clinica where id_clinica = ?", Long.class,
                scenario.clinicId());
        JdbcTemplate application = new JdbcTemplate(applicationDataSource);

        assertThatThrownBy(() -> application.update(
                "update auditoria_clinica set accion = 'x' where id_auditoria = ?", auditId))
                .isInstanceOf(DataAccessException.class);
        assertThatThrownBy(() -> application.update(
                "delete from auditoria_clinica where id_auditoria = ?", auditId))
                .isInstanceOf(DataAccessException.class);

        long clinicId = scenario.clinicId();
        mockMvc.perform(patch("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk());
        mockMvc.perform(delete("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"confirmSlug\":\"" + scenario.slug() + "\"}"))
                .andExpect(status().isNoContent());

        assertThat(db.queryForObject(
                "select count(*) from auditoria_clinica where id_clinica = ?", Long.class, clinicId))
                .isZero();
        List<Map<String, Object>> deletions = db.queryForList("""
                select tipo_actor, accion, tipo_objetivo, id_objetivo,
                       id_clinica_objetivo, slug_clinica_objetivo
                  from auditoria_plataforma
                 where accion = 'eliminar_clinica' and id_clinica_objetivo = ?
                """, clinicId);
        assertThat(deletions).hasSize(1);
        assertThat(deletions.get(0).get("tipo_actor")).isEqualTo("STAFF");
        assertThat(deletions.get(0).get("slug_clinica_objetivo")).isEqualTo(scenario.slug());
    }

    @Test
    @DisplayName("CP-RF17-03: solo ADMIN lee la auditoría de su clínica y PLATAFORMA la global")
    void onlyAuthorizedRolesReadTheAuditLog() throws Exception {
        Scenario scenario = scenario("rf17-d");
        mockMvc.perform(get("/api/v1/patients")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/audit")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.totalPages").value(1))
                .andExpect(jsonPath("$.items[0].action").value("ver_paciente"))
                .andExpect(jsonPath("$.items[0].actorType").value("STAFF"))
                .andExpect(jsonPath("$.items[0].targetType").value("PACIENTE"));

        mockMvc.perform(get("/api/v1/audit")
                        .header(HttpHeaders.AUTHORIZATION, scenario.auxiliarBearer()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/audit")
                        .header(HttpHeaders.AUTHORIZATION, scenario.dentistBearer()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/audit"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/platform/audit")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/platform/audit")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("CP-RF17-03: la bitácora de una clínica no muestra entradas de otra")
    void auditLogIsTenantIsolated() throws Exception {
        Scenario first = scenario("rf17-e");
        Scenario second = scenario("rf17-f");

        mockMvc.perform(get("/api/v1/patients")
                        .header(HttpHeaders.AUTHORIZATION, second.adminBearer()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/audit")
                        .header(HttpHeaders.AUTHORIZATION, first.adminBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0))
                .andExpect(jsonPath("$.items.length()").value(0));

        mockMvc.perform(get("/api/v1/audit")
                        .header(HttpHeaders.AUTHORIZATION, second.adminBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    @DisplayName("CP-RF17-05: la auditoría no guarda nombres ni teléfonos de pacientes")
    void auditEntriesNeverContainPatientPersonalData() throws Exception {
        Scenario scenario = scenario("rf17-g");
        String patientName = "Paciente Confidencial";
        String patientPhone = TenantTestSupport.uniquePhone();
        long patientId = TenantTestSupport.createPatient(db, scenario.clinicId(), patientName, patientPhone);
        LocalDate date = nextWeekday();

        mockMvc.perform(get("/api/v1/patients")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/patients/{id}/export", patientId)
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/appointments")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"patientName":"%s","patientPhone":"%s","dentistId":%d,
                                 "procedureId":%d,"date":"%s","time":"14:00"}
                                """.formatted(patientName, patientPhone, scenario.dentistId(),
                                scenario.procedureId(), date)))
                .andExpect(status().isCreated());

        String json = mockMvc.perform(get("/api/v1/audit")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(json).doesNotContain(patientName).doesNotContain(patientPhone);

        String csv = mockMvc.perform(get("/api/v1/audit/export.csv")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(csv).doesNotContain(patientName).doesNotContain(patientPhone);
    }

    @Test
    @DisplayName("CP-RF17-03: el CSV respeta filtros, encabezados y nombre de archivo")
    void csvExportUsesFiltersAndHeaders() throws Exception {
        Scenario scenario = scenario("rf17-h");
        mockMvc.perform(get("/api/v1/patients")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk());

        // The audit filter reads dates in the clinic zone; the CI runner is in UTC.
        LocalDate today = LocalDate.now(CLINIC_ZONE);
        MvcResult result = mockMvc.perform(get("/api/v1/audit/export.csv")
                        .param("from", today.toString())
                        .param("to", today.toString())
                        .param("action", "ver_paciente")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE,
                        org.hamcrest.Matchers.containsString("text/csv")))
                .andReturn();

        String disposition = result.getResponse().getHeader(HttpHeaders.CONTENT_DISPOSITION);
        assertThat(disposition).contains("auditoria-" + scenario.slug() + "-" + today + "-" + today + ".csv");

        String csv = result.getResponse().getContentAsString(StandardCharsets.UTF_8);
        List<String> lines = csv.lines().toList();
        assertThat(lines.get(0)).isEqualTo(
                "Fecha y hora,Actor,Usuario,Roles,Acción,Objetivo,Identificador,IP");
        assertThat(lines).hasSize(2);
        assertThat(lines.get(1)).contains("Ver paciente").contains("PACIENTE");

        String empty = mockMvc.perform(get("/api/v1/audit/export.csv")
                        .param("from", today.minusDays(10).toString())
                        .param("to", today.minusDays(9).toString())
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(empty.lines().count()).isEqualTo(1);
    }

    @Test
    @DisplayName("CP-RF17-01: el enlace del paciente audita confirmar, reprogramar, cancelar y eliminar")
    void patientManageLinkActionsAreAudited() throws Exception {
        Scenario scenario = scenario("rf17-k");
        LocalDate date = nextWeekday().plusWeeks(1);
        // The appointment is later moved one day ahead, so that day must also be a weekday.
        while (date.getDayOfWeek().getValue() > 4) {
            date = date.plusDays(1);
        }
        MvcResult booked = mockMvc.perform(post("/api/v1/appointments")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookBody(scenario, date, "09:00")))
                .andExpect(status().isCreated())
                .andReturn();
        long appointmentId = readId(booked);

        String body = mockMvc.perform(post("/api/v1/e2e/appointments/{id}/manage-link", appointmentId)
                        .header("X-Clinic-Slug", scenario.slug()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        String token = com.jayway.jsonpath.JsonPath.read(body, "$.token");

        mockMvc.perform(post("/api/v1/public/appointments/manage/{token}/confirm", token))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/public/appointments/manage/{token}/reschedule", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"date\":\"" + date.plusDays(1) + "\",\"time\":\"10:00\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/public/appointments/manage/{token}/cancel", token))
                .andExpect(status().isOk());

        MvcResult secondBooked = mockMvc.perform(post("/api/v1/appointments")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookBody(scenario, date, "14:00")))
                .andExpect(status().isCreated())
                .andReturn();
        long secondAppointmentId = readId(secondBooked);
        String secondBody = mockMvc.perform(post("/api/v1/e2e/appointments/{id}/manage-link", secondAppointmentId)
                        .header("X-Clinic-Slug", scenario.slug()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        String secondToken = com.jayway.jsonpath.JsonPath.read(secondBody, "$.token");
        mockMvc.perform(post("/api/v1/public/appointments/manage/{token}/delete-data", secondToken))
                .andExpect(status().isOk());

        List<Map<String, Object>> rows = db.queryForList("""
                select accion, tipo_actor, id_usuario, tipo_objetivo, id_objetivo
                  from auditoria_clinica
                 where id_clinica = ? and tipo_actor = 'PACIENTE' and accion <> 'crear_cita'
                 order by id_auditoria
                """, scenario.clinicId());
        assertThat(rows).hasSize(4);
        assertThat(rows).extracting(row -> row.get("accion"))
                .containsExactly("confirmar_cita", "reprogramar_cita", "cancelar_cita",
                        "eliminar_datos_paciente");
        assertThat(rows).allSatisfy(row -> assertThat(row.get("id_usuario")).isNull());
        assertThat(rows.get(3).get("tipo_objetivo")).isEqualTo("PACIENTE");
        assertThat(rows.get(3).get("id_objetivo")).isEqualTo(String.valueOf(scenario.patientId()));
    }

    @Test
    @DisplayName("CP-RF17-03: catálogos de acciones y usuarios alimentan los filtros")
    void catalogsListActionsAndClinicUsers() throws Exception {
        Scenario scenario = scenario("rf17-i");

        mockMvc.perform(get("/api/v1/audit/actions")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(8))
                .andExpect(jsonPath("$[0].code").value("ver_paciente"))
                .andExpect(jsonPath("$[0].label").value("Ver paciente"));

        mockMvc.perform(get("/api/v1/audit/users")
                        .header(HttpHeaders.AUTHORIZATION, scenario.adminBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.name == 'Administradora RF17')]").isNotEmpty());
    }

    @Test
    @DisplayName("CP-RF17-01: la plataforma audita suspender, reactivar, exportar y eliminar")
    void platformActionsAreAudited() throws Exception {
        Scenario scenario = scenario("rf17-j");
        long clinicId = scenario.clinicId();

        mockMvc.perform(patch("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":true}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/platform/clinics/{id}/export", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk());
        mockMvc.perform(delete("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"confirmSlug\":\"" + scenario.slug() + "\"}"))
                .andExpect(status().isNoContent());

        List<String> actions = db.queryForList("""
                select accion from auditoria_plataforma
                 where id_clinica_objetivo = ? order by id_auditoria
                """, String.class, clinicId);
        assertThat(actions).contains("suspender_clinica", "reactivar_clinica",
                "exportar_clinica", "eliminar_clinica");

        mockMvc.perform(get("/api/v1/platform/audit")
                        .param("action", "eliminar_clinica")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].targetClinicId").value(clinicId))
                .andExpect(jsonPath("$.items[0].targetClinicSlug").value(scenario.slug()))
                .andExpect(jsonPath("$.items[0].actorType").value("STAFF"));
    }

    private LocalDate nextWeekday() {
        LocalDate date = LocalDate.now(CLINIC_ZONE).plusDays(1);
        while (date.getDayOfWeek().getValue() > 5) {
            date = date.plusDays(1);
        }
        return date;
    }

    private long entries(long clinicId, String action) {
        Long count = db.queryForObject("""
                select count(*) from auditoria_clinica where id_clinica = ? and accion = ?
                """, Long.class, clinicId, action);
        return count == null ? 0 : count;
    }

    private long readId(MvcResult result) throws Exception {
        return ((Number) com.jayway.jsonpath.JsonPath.read(
                result.getResponse().getContentAsString(StandardCharsets.UTF_8), "$.id")).longValue();
    }

    private String bookBody(Scenario scenario, LocalDate date, String time) {
        return """
                {"patientName":"Paciente Auditable","patientPhone":"%s","dentistId":%d,
                 "procedureId":%d,"date":"%s","time":"%s"}
                """.formatted(scenario.patientPhone(), scenario.dentistId(),
                scenario.procedureId(), date, time);
    }

    private Scenario scenario(String prefix) throws Exception {
        String slug = prefix + "-" + UUID.randomUUID().toString().substring(0, 8);
        long clinicId = TenantTestSupport.createClinic(db, slug, "Clínica " + prefix, true);
        String adminEmail = TenantTestSupport.uniqueEmail(prefix + "-admin");
        long adminId = TenantTestSupport.createUser(db, clinicId, "Administradora RF17",
                adminEmail, passwordHasher.hash(PASSWORD), "ADMIN");
        String auxiliarEmail = TenantTestSupport.uniqueEmail(prefix + "-aux");
        TenantTestSupport.createUser(db, clinicId, "Auxiliar RF17",
                auxiliarEmail, passwordHasher.hash(PASSWORD), "AUXILIAR");
        String dentistEmail = TenantTestSupport.uniqueEmail(prefix + "-dent");
        TenantTestSupport.createUser(db, clinicId, "Odontóloga RF17",
                dentistEmail, passwordHasher.hash(PASSWORD), "ODONTOLOGO");
        long dentistId = TenantTestSupport.createDentist(db, clinicId, "Odontóloga RF17");
        TenantTestSupport.createDentistSchedule(db, clinicId, dentistId);
        long procedureId = TenantTestSupport.createProcedure(db, clinicId, "Limpieza RF17", 30);
        TenantTestSupport.linkProcedure(db, clinicId, procedureId, dentistId);
        String patientPhone = TenantTestSupport.uniquePhone();
        long patientId = TenantTestSupport.createPatient(db, clinicId, "Paciente Auditable", patientPhone);
        return new Scenario(
                slug,
                clinicId,
                adminId,
                TenantTestSupport.login(mockMvc, slug, adminEmail, PASSWORD),
                TenantTestSupport.login(mockMvc, slug, auxiliarEmail, PASSWORD),
                TenantTestSupport.login(mockMvc, slug, dentistEmail, PASSWORD),
                dentistId,
                procedureId,
                patientId,
                patientPhone);
    }

    private record Scenario(
            String slug,
            long clinicId,
            long adminId,
            String adminToken,
            String auxiliarToken,
            String dentistToken,
            long dentistId,
            long procedureId,
            long patientId,
            String patientPhone) {

        String adminBearer() {
            return "Bearer " + adminToken;
        }

        String auxiliarBearer() {
            return "Bearer " + auxiliarToken;
        }

        String dentistBearer() {
            return "Bearer " + dentistToken;
        }
    }

    private String platformLogin() throws Exception {
        String email = TenantTestSupport.uniqueEmail("plataforma-rf17");
        users.save(User.create("Administrador de plataforma", email,
                passwordHasher.hash(PASSWORD), Role.PLATAFORMA));
        return TenantTestSupport.login(mockMvc, null, email, PASSWORD);
    }
}
