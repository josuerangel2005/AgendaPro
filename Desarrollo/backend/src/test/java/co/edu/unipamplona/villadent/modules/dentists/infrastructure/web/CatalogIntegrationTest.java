package co.edu.unipamplona.villadent.modules.dentists.infrastructure.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.Appointment;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AppointmentOrigin;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AppointmentStatus;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import co.edu.unipamplona.villadent.modules.patients.domain.model.Patient;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.PatientRepository;
import co.edu.unipamplona.villadent.modules.procedures.domain.model.Procedure;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivens.ProcedureRepository;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import com.jayway.jsonpath.JsonPath;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class CatalogIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository users;

    @Autowired
    private PasswordHasher passwordHasher;

    @Autowired
    private PatientRepository patients;

    @Autowired
    private ProcedureRepository procedures;

    @Autowired
    private AppointmentRepository appointments;

    private String uniqueEmail(String prefix) {
        return prefix + "-" + UUID.randomUUID() + "@villadent.co";
    }

    private String tokenFor(Role role) throws Exception {
        String email = uniqueEmail(role.name().toLowerCase());
        users.save(User.create("Usuario de prueba", email, passwordHasher.hash("clave-segura"), role));
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"clave-segura"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andReturn();
        return JsonPath.read(result.getResponse().getContentAsString(), "$.token");
    }

    @Test
    @DisplayName("The auxiliar manages dentists and their weekly schedules")
    void managesDentistsAndSchedules() throws Exception {
        String token = tokenFor(Role.AUXILIAR);
        MvcResult created = mockMvc.perform(post("/api/v1/dentists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Dra. Laura Villamizar","specialty":"Odontología general"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Laura Villamizar"))
                .andExpect(jsonPath("$.active").value(true))
                .andReturn();
        Number dentistId = JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        mockMvc.perform(post("/api/v1/dentists/{id}/schedules", dentistId.longValue())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"dayOfWeek":2,"start":"09:00","end":"11:00"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.dayOfWeek").value(2));

        // The new dentist already inherited the clinic's hours (11 windows), so the added one
        // makes 12: adding a schedule still works and never replaces the inherited ones.
        mockMvc.perform(get("/api/v1/dentists/{id}/schedules", dentistId.longValue())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenFor(Role.ODONTOLOGO)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(12))
                .andExpect(jsonPath("$[?(@.dayOfWeek == 2 && @.start == '09:00:00')]").isNotEmpty());
    }

    @Test
    @DisplayName("The auxiliar manages procedures and dentists can only read them")
    void managesProcedures() throws Exception {
        String auxiliarToken = tokenFor(Role.AUXILIAR);
        String name = "Limpieza " + UUID.randomUUID();
        MvcResult dentistCreated = mockMvc.perform(post("/api/v1/dentists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + auxiliarToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Dra. Laura Villamizar","specialty":"Odontología general"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        Number dentistId = JsonPath.read(dentistCreated.getResponse().getContentAsString(), "$.id");

        mockMvc.perform(post("/api/v1/procedures")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + auxiliarToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"%s","durationMinutes":30,"priceCop":30000,"dentistIds":[%d]}
                                """.formatted(name, dentistId.longValue())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.durationMinutes").value(30));

        mockMvc.perform(post("/api/v1/procedures")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + auxiliarToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"%s","durationMinutes":30,"priceCop":30000,"dentistIds":[%d]}
                                """.formatted(name, dentistId.longValue())))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/api/v1/procedures")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + auxiliarToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Otro procedimiento","durationMinutes":20,"priceCop":20000}
                                """))
                .andExpect(status().isBadRequest());

        String dentistToken = tokenFor(Role.ODONTOLOGO);
        mockMvc.perform(get("/api/v1/procedures")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + dentistToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/procedures")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + dentistToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"No permitido","durationMinutes":30,"priceCop":30000}
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    void rejectsDeactivatingADentistWithFutureAppointments() throws Exception {
        String token = tokenFor(Role.AUXILIAR);
        MvcResult created = mockMvc.perform(post("/api/v1/dentists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Dra. Camila Ortiz","specialty":"Cirugía oral"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        Number dentistId = JsonPath.read(created.getResponse().getContentAsString(), "$.id");
        Patient patient = patients.save(Patient.create(
                "Paciente Ficticio",
                "3" + ThreadLocalRandom.current().nextInt(100_000_000, 1_000_000_000)));
        Procedure procedure = procedures.save(Procedure.create("Exodoncia " + UUID.randomUUID(), 60));
        LocalDate date = LocalDate.now(Clock.system(ZoneId.of("America/Bogota"))).plusDays(2);
        appointments.save(new Appointment(
                null,
                "VD-" + ThreadLocalRandom.current().nextInt(1_000_000_000),
                patient.id(),
                dentistId.longValue(),
                procedure.id(),
                date,
                LocalTime.of(10, 0),
                60,
                AppointmentStatus.PENDIENTE,
                AppointmentOrigin.MANUAL,
                UUID.randomUUID().toString().replace("-", "")));

        mockMvc.perform(patch("/api/v1/dentists/{id}/desactivar", dentistId.longValue())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DENTIST_HAS_FUTURE_APPOINTMENTS"));
    }

    @Test
    void deactivatingADentistKeepsTheRecord() throws Exception {
        String token = tokenFor(Role.AUXILIAR);
        MvcResult created = mockMvc.perform(post("/api/v1/dentists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Dr. Andrés Peña","specialty":"Ortodoncia"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        Number id = JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        mockMvc.perform(patch("/api/v1/dentists/{id}/desactivar", id.longValue())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        mockMvc.perform(get("/api/v1/dentists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").isNotEmpty());
    }
}
