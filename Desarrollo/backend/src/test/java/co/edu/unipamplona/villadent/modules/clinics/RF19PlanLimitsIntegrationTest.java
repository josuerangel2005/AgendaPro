package co.edu.unipamplona.villadent.modules.clinics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadLocalRandom;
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

@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class RF19PlanLimitsIntegrationTest {

    private static final ZoneId BOGOTA = ZoneId.of("America/Bogota");
    private static final String PASSWORD = "clave-segura";
    private static final String DENTIST_MESSAGE =
            "Tu plan permite 1 odontólogo activo. Pasa a Pro para agregar más.";
    private static final String APPOINTMENT_MESSAGE =
            "Esta clínica no puede recibir más citas este mes.";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate db;

    @Autowired
    private PasswordHasher passwordHasher;

    private String adminToken;

    @BeforeEach
    void setUp() throws Exception {
        db.update("update clinicas set plan = 'GRATIS', plan_vence_en = null where id_clinica = 1");
        db.update("delete from autorizaciones_datos_personales where id_clinica = 1");
        db.update("delete from recordatorios where id_clinica = 1");
        db.update("delete from citas where id_clinica = 1");
        String email = "rf19-limits-" + UUID.randomUUID() + "@agendapro.co";
        TenantTestSupport.createUser(
                db, 1L, "Admin RF19", email, passwordHasher.hash(PASSWORD), Role.ADMIN.name());
        adminToken = TenantTestSupport.login(mockMvc, "villadent", email, PASSWORD);
    }

    @AfterEach
    void tearDown() {
        db.update("update clinicas set plan = 'PRO', plan_vence_en = null where id_clinica = 1");
    }

    @Test
    @DisplayName("CP-RF19-02: Gratis blocks a second active dentist on create and on reactivate")
    void dentistLimit() throws Exception {
        TenantTestSupport.createDentist(db, 1L, "Dra. Única");

        mockMvc.perform(post("/api/v1/dentists")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Dr. Segundo","specialty":"Odontología general","schedules":[]}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PLAN_DENTIST_LIMIT"))
                .andExpect(jsonPath("$.detail").value(DENTIST_MESSAGE));

        long second = TenantTestSupport.createDentist(db, 1L, "Dr. Inactivo");
        db.update("update odontologos set activo = false where id_odontologo = ?", second);

        mockMvc.perform(patch("/api/v1/dentists/" + second + "/activar")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(adminToken)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PLAN_DENTIST_LIMIT"))
                .andExpect(jsonPath("$.detail").value(DENTIST_MESSAGE));
    }

    @Test
    @DisplayName("CP-RF19-02: Gratis stops booking at fifty appointments this month")
    void appointmentLimit() throws Exception {
        BookingFixture fixture = bookingFixture();
        seedAppointments(50);

        mockMvc.perform(post("/api/v1/appointments")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingJson("Paciente Límite", uniquePhone(), fixture)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PLAN_APPOINTMENT_LIMIT"))
                .andExpect(jsonPath("$.detail").value(APPOINTMENT_MESSAGE));
    }

    @Test
    @DisplayName("CP-RF19-02: two concurrent bookings at 49 never exceed fifty")
    void concurrentBookingsDoNotExceedTheLimit() throws Exception {
        LocalDate date = nextWorkingDayInCurrentMonth().orElse(null);
        assumeTrue(date != null, "No working day left in the current month");
        BookingFixture fixture = bookingFixture();
        seedAppointments(49);

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        Future<Integer> first = pool.submit(() -> {
            start.await();
            return bookStatus("Paciente A", uniquePhone(), fixture, date, LocalTime.of(8, 0));
        });
        Future<Integer> second = pool.submit(() -> {
            start.await();
            return bookStatus("Paciente B", uniquePhone(), fixture, date, LocalTime.of(9, 0));
        });
        start.countDown();
        List<Integer> statuses = List.of(first.get(), second.get());
        pool.shutdown();

        assertThat(statuses).containsExactlyInAnyOrder(201, 409);
        LocalDate today = LocalDate.now(BOGOTA);
        assertThat(db.queryForObject("""
                select count(*) from citas
                 where id_clinica = 1 and estado <> 'CANCELADA'
                   and fecha between ? and ?
                """, Long.class,
                java.sql.Date.valueOf(today.withDayOfMonth(1)),
                java.sql.Date.valueOf(today.withDayOfMonth(today.lengthOfMonth()))))
                .isEqualTo(50L);
    }

    @Test
    @DisplayName("CP-RF19-02: the limit counts the month of the booked appointment, not the current month")
    void limitCountsTheMonthOfTheAppointment() throws Exception {
        BookingFixture fixture = bookingFixture();
        LocalDate nextMonth = firstWorkingDay(LocalDate.now(BOGOTA).plusMonths(1).withDayOfMonth(1));
        seedAppointments(50, nextMonth.withDayOfMonth(1));

        assertThat(bookStatus("Paciente Enero", uniquePhone(), fixture, nextMonth, LocalTime.of(10, 0)))
                .isEqualTo(409);

        db.update("delete from citas where id_clinica = 1");
        seedAppointments(50);

        assertThat(bookStatus("Paciente Siguiente", uniquePhone(), fixture, nextMonth, LocalTime.of(10, 0)))
                .isEqualTo(201);
    }

    private static LocalDate firstWorkingDay(LocalDate from) {
        LocalDate candidate = from;
        while (candidate.getDayOfWeek() == DayOfWeek.SATURDAY
                || candidate.getDayOfWeek() == DayOfWeek.SUNDAY) {
            candidate = candidate.plusDays(1);
        }
        return candidate;
    }

    private record BookingFixture(long dentistId, long procedureId) {
    }

    private BookingFixture bookingFixture() {
        long dentist = TenantTestSupport.createDentist(db, 1L, "Dra. Reserva");
        TenantTestSupport.createDentistSchedule(db, 1L, dentist);
        long procedure = TenantTestSupport.createProcedure(db, 1L, "Limpieza " + UUID.randomUUID(), 30);
        TenantTestSupport.linkProcedure(db, 1L, procedure, dentist);
        return new BookingFixture(dentist, procedure);
    }

    /** Seeded on a different dentist, so they never collide with the booking slot. */
    private void seedAppointments(int count) {
        seedAppointments(count, LocalDate.now(BOGOTA).withDayOfMonth(1));
    }

    private void seedAppointments(int count, LocalDate first) {
        long dentist = TenantTestSupport.createDentist(db, 1L, "Dr. Histórico");
        long procedure = TenantTestSupport.createProcedure(db, 1L, "Control " + UUID.randomUUID(), 30);
        long patient = TenantTestSupport.createPatient(db, 1L, "Paciente Histórico", uniquePhone());
        for (int i = 0; i < count; i++) {
            LocalDate day = first.plusDays(i / 2);
            LocalTime time = i % 2 == 0 ? LocalTime.of(8, 0) : LocalTime.of(9, 0);
            TenantTestSupport.createAppointment(
                    db, 1L, patient, dentist, procedure, day, time, "RF19-" + UUID.randomUUID().toString().substring(0, 8) + "-" + i, "PENDIENTE");
        }
    }

    private int bookStatus(
            String patient, String phone, BookingFixture fixture, LocalDate date, LocalTime time)
            throws Exception {
        return mockMvc.perform(post("/api/v1/appointments")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingJson(patient, phone, fixture, date, time)))
                .andReturn().getResponse().getStatus();
    }

    private String bookingJson(String patient, String phone, BookingFixture fixture) {
        return bookingJson(patient, phone, fixture, nextWorkingDayInCurrentMonth()
                .orElse(LocalDate.now(BOGOTA).plusDays(1)), LocalTime.of(10, 0));
    }

    private String bookingJson(
            String patient, String phone, BookingFixture fixture, LocalDate date, LocalTime time) {
        return """
                {"patientName":"%s","patientPhone":"%s","dentistId":%d,"procedureId":%d,
                 "date":"%s","time":"%s"}
                """.formatted(patient, phone, fixture.dentistId(), fixture.procedureId(), date, time);
    }

    private Optional<LocalDate> nextWorkingDayInCurrentMonth() {
        LocalDate today = LocalDate.now(BOGOTA);
        LocalDate candidate = today.plusDays(1);
        while (candidate.getMonth() == today.getMonth()) {
            if (candidate.getDayOfWeek() != DayOfWeek.SATURDAY
                    && candidate.getDayOfWeek() != DayOfWeek.SUNDAY) {
                return Optional.of(candidate);
            }
            candidate = candidate.plusDays(1);
        }
        return Optional.empty();
    }

    private static String uniquePhone() {
        return "3" + ThreadLocalRandom.current().nextInt(100_000_000, 1_000_000_000);
    }
}
