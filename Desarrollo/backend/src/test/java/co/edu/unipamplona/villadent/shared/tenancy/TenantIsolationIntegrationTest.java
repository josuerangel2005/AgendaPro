package co.edu.unipamplona.villadent.shared.tenancy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import co.edu.unipamplona.villadent.support.VerificationTestConfiguration;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

@Import({TestcontainersConfiguration.class, VerificationTestConfiguration.class})
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
class TenantIsolationIntegrationTest {

    private static final String CLINIC_SLUG_HEADER = "X-Clinic-Slug";
    private static final String CLINIC_A_SLUG = "villadent";
    private static final String PASSWORD = "clave-segura";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate db;

    @Autowired
    private PasswordHasher passwordHasher;

    private long clinicB;

    @BeforeEach
    void createClinicB() {
        clinicB = TenantTestSupport.createClinic(db, TenantTestSupport.CLINIC_B_SLUG, "Clínica B", true);
    }

    private LocalDate workingDay() {
        LocalDate date = LocalDate.now().plusDays(7);
        while (date.getDayOfWeek() == DayOfWeek.SATURDAY || date.getDayOfWeek() == DayOfWeek.SUNDAY) {
            date = date.plusDays(1);
        }
        return date;
    }

    private long dentist(long clinicId, String name) {
        long dentistId = TenantTestSupport.createDentist(db, clinicId, name + " " + UUID.randomUUID());
        TenantTestSupport.createDentistSchedule(db, clinicId, dentistId);
        long procedureId = TenantTestSupport.createProcedure(
                db, clinicId, "Limpieza " + UUID.randomUUID(), 30);
        TenantTestSupport.linkProcedure(db, clinicId, procedureId, dentistId);
        return dentistId;
    }

    private long procedureOf(long clinicId, long dentistId) {
        return db.queryForObject("""
                SELECT id_procedimiento FROM procedimiento_odontologos
                 WHERE id_clinica = ? AND id_odontologo = ?
                """, Long.class, clinicId, dentistId);
    }

    private String bookingJson(long dentistId, long procedureId, String phone, String token, LocalDate date)
            throws Exception {
        return """
                {
                  "patientName": "Paciente de prueba",
                  "patientPhone": "%s",
                  "dentistId": %d,
                  "procedureId": %d,
                  "date": "%s",
                  "time": "09:00",
                  "verificationToken": "%s",
                  "dataConsent": true
                }
                """.formatted(phone, dentistId, procedureId, date, token);
    }

    @Test
    @DisplayName("CP-RF14-06: the same phone books in clinics A and B and yields two distinct patients")
    void samePhoneBooksInTwoClinics() throws Exception {
        long dentistA = dentist(1L, "Dentista A");
        long procedureA = procedureOf(1L, dentistA);
        long dentistB = dentist(clinicB, "Dentista B");
        long procedureB = procedureOf(clinicB, dentistB);
        LocalDate date = workingDay();
        String phone = TenantTestSupport.uniquePhone();

        String tokenA = TenantTestSupport.verificationToken(
                mockMvc, db, CLINIC_A_SLUG, phone);
        mockMvc.perform(post("/api/v1/public/appointments")
                        .header(CLINIC_SLUG_HEADER, CLINIC_A_SLUG)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingJson(dentistA, procedureA, phone, tokenA, date)))
                .andExpect(status().isCreated());

        String tokenB = TenantTestSupport.verificationToken(
                mockMvc, db, TenantTestSupport.CLINIC_B_SLUG, phone);
        mockMvc.perform(post("/api/v1/public/appointments")
                        .header(CLINIC_SLUG_HEADER, TenantTestSupport.CLINIC_B_SLUG)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingJson(dentistB, procedureB, phone, tokenB, date)))
                .andExpect(status().isCreated());

        List<Map<String, Object>> patients = db.queryForList(
                "SELECT id_clinica FROM pacientes WHERE telefono = ? ORDER BY id_clinica", phone);
        assertThat(patients).hasSize(2);
        assertThat(patients.stream().map(row -> ((Number) row.get("id_clinica")).longValue()).distinct())
                .containsExactly(1L, clinicB);
    }

    @Test
    @DisplayName("CP-RF14-07: an appointment linking clinic A's patient with clinic B's dentist is rejected")
    void crossClinicAppointmentIsRejected() {
        long dentistB = dentist(clinicB, "Dentista B");
        long procedureA = TenantTestSupport.createProcedure(
                db, 1L, "Limpieza A " + UUID.randomUUID(), 30);
        long patientA = TenantTestSupport.createPatient(
                db, 1L, "Paciente A", TenantTestSupport.uniquePhone());
        // Must fit VARCHAR(20) so the rejection comes from the cross-clinic FK,
        // not from the code column length.
        String code = "CR-" + UUID.randomUUID().toString().substring(0, 8);

        assertThatThrownBy(() -> db.update("""
                INSERT INTO citas (codigo, id_paciente, id_odontologo, id_procedimiento, fecha, hora,
                                   duracion_min, estado, origen, id_clinica)
                VALUES (?, ?, ?, ?, ?, ?, 30, 'PENDIENTE', 'MANUAL', 1)
                """, code, patientA, dentistB, procedureA, workingDay(), LocalTime.of(9, 0)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .satisfies(exception -> assertThat(messagesOf(exception))
                        .anyMatch(message -> message.contains("citas_clinica_odontologo_fk")));
    }

    private static List<String> messagesOf(Throwable throwable) {
        List<String> messages = new java.util.ArrayList<>();
        for (Throwable current = throwable; current != null; current = current.getCause()) {
            if (current.getMessage() != null) {
                messages.add(current.getMessage());
            }
        }
        return messages;
    }

    @Test
    @DisplayName("CP-RF14-03: clinic A's auxiliar lists only clinic A's appointments")
    void auxiliarListsOnlyItsClinic() throws Exception {
        String email = TenantTestSupport.uniqueEmail("auxiliar");
        TenantTestSupport.createUser(
                db, 1L, "Auxiliar A", email, passwordHasher.hash(PASSWORD), "AUXILIAR");
        String token = TenantTestSupport.login(mockMvc, CLINIC_A_SLUG, email, PASSWORD);

        LocalDate date = workingDay();
        long appointmentA = appointment(1L, "A", date);
        appointment(clinicB, "B", date);

        mockMvc.perform(get("/api/v1/appointments")
                        .param("date", date.toString())
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(appointmentA));
    }

    @Test
    @DisplayName("CP-RF14-04: clinic A's auxiliar requesting a clinic B appointment id gets 404")
    void otherClinicAppointmentIsNotFound() throws Exception {
        String email = TenantTestSupport.uniqueEmail("auxiliar");
        TenantTestSupport.createUser(
                db, 1L, "Auxiliar A", email, passwordHasher.hash(PASSWORD), "AUXILIAR");
        String token = TenantTestSupport.login(mockMvc, CLINIC_A_SLUG, email, PASSWORD);
        long appointmentB = appointment(clinicB, "B", workingDay());

        mockMvc.perform(patch("/api/v1/appointments/{id}/status", appointmentB)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"CONFIRMADA\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("CP-RF14-05: clinic A's JWT used with clinic B's slug is rejected with 403")
    void clinicAJwtWithClinicBSlugIsForbidden() throws Exception {
        String email = TenantTestSupport.uniqueEmail("auxiliar");
        TenantTestSupport.createUser(
                db, 1L, "Auxiliar A", email, passwordHasher.hash(PASSWORD), "AUXILIAR");
        String token = TenantTestSupport.login(mockMvc, CLINIC_A_SLUG, email, PASSWORD);

        mockMvc.perform(get("/api/v1/appointments")
                        .param("date", workingDay().toString())
                        .header(CLINIC_SLUG_HEADER, TenantTestSupport.CLINIC_B_SLUG)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("CP-RF14-13: an auxiliar calling the platform clinics API gets 403")
    void auxiliarCannotReachThePlatformApi() throws Exception {
        String email = TenantTestSupport.uniqueEmail("auxiliar");
        TenantTestSupport.createUser(
                db, 1L, "Auxiliar A", email, passwordHasher.hash(PASSWORD), "AUXILIAR");
        String token = TenantTestSupport.login(mockMvc, CLINIC_A_SLUG, email, PASSWORD);

        mockMvc.perform(get("/api/v1/platform/clinics")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token)))
                .andExpect(status().isForbidden());
    }

    private long appointment(long clinicId, String suffix, LocalDate date) {
        long dentistId = dentist(clinicId, "Dentista " + suffix);
        long procedureId = procedureOf(clinicId, dentistId);
        long patientId = TenantTestSupport.createPatient(
                db, clinicId, "Paciente " + suffix, TenantTestSupport.uniquePhone());
        return TenantTestSupport.createAppointment(
                db, clinicId, patientId, dentistId, procedureId, date,
                LocalTime.of(9, 0), suffix + String.format("%06d", java.util.concurrent.ThreadLocalRandom.current().nextInt(1_000_000)), "PENDIENTE");
    }
}
