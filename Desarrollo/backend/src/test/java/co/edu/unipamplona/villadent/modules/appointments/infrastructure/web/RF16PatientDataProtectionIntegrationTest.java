package co.edu.unipamplona.villadent.modules.appointments.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.Appointment;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AppointmentOrigin;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AppointmentStatus;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.AppointmentResult;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.BookAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.BookAppointmentUseCase.BookAppointmentCommand;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.dentists.domain.model.Dentist;
import co.edu.unipamplona.villadent.modules.dentists.domain.model.Schedule;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.DentistRepository;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.ScheduleRepository;
import co.edu.unipamplona.villadent.modules.procedures.domain.model.Procedure;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivens.ProcedureRepository;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ManageTokenGenerator;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ReminderRepository;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.ClinicScheduleFixture;
import co.edu.unipamplona.villadent.support.PublicBookingTestSupport;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import co.edu.unipamplona.villadent.support.VerificationTestConfiguration;
import com.jayway.jsonpath.JsonPath;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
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

@Import({
        TestcontainersConfiguration.class,
        VerificationTestConfiguration.class
})
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.reminders.scheduler.enabled=false"
})
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class RF16PatientDataProtectionIntegrationTest {

    private static final String PASSWORD = "clave-segura";
    private static final String CONSENT_MESSAGE =
            "Debes autorizar el tratamiento de tus datos para agendar la cita.";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate db;

    @Autowired
    private BookAppointmentUseCase bookAppointment;

    @Autowired
    private AppointmentRepository appointments;

    @Autowired
    private DentistRepository dentists;

    @Autowired
    private ScheduleRepository schedules;

    @Autowired
    private ProcedureRepository procedures;

    @Autowired
    private ClinicRepository clinics;

    @Autowired
    private CredentialCipher cipher;

    @Autowired
    private ManageTokenGenerator tokenGenerator;

    @Autowired
    private ReminderRepository reminders;

    @Autowired
    private PasswordHasher passwordHasher;

    private Dentist dentist;

    private Procedure procedure;

    @BeforeEach
    void setUp() {
        clinics.saveWhatsAppCredentials(TenantContext.DEFAULT_CLINIC_ID, new WhatsAppCredentials(
                "demo-phone-number-id", "573000000000", cipher.encrypt(TenantContext.DEFAULT_CLINIC_ID, "token"),
                "recordatorio_cita", "verificacion_demo", "confirmacion_cita", "es", true));
        dentist = dentists.save(Dentist.create(
                "Dra. Camila Ortiz " + UUID.randomUUID(), "Ortodoncia", null));
        int day = nextWorkingDay().getDayOfWeek().getValue();
        schedules.save(Schedule.create(dentist.id(), day, LocalTime.of(8, 0), LocalTime.of(12, 0),
                ClinicScheduleFixture.villadent()));
        schedules.save(Schedule.create(dentist.id(), day, LocalTime.of(14, 0), LocalTime.of(18, 0),
                ClinicScheduleFixture.villadent()));
        procedure = procedures.save(Procedure.create("Limpieza " + UUID.randomUUID(), 30));
    }

    private String uniquePhone() {
        return "3" + ThreadLocalRandom.current().nextInt(100_000_000, 1_000_000_000);
    }

    private String publicBookingJson(
            String patientName,
            String phone,
            LocalDate date,
            LocalTime time,
            String verificationToken,
            String consentField) {
        return """
                {
                  "patientName": "%s",
                  "patientPhone": "%s",
                  "dentistId": %d,
                  "procedureId": %d,
                  "date": "%s",
                  "time": "%s",
                  "verificationToken": "%s"%s
                }
                """.formatted(patientName, phone, dentist.id(), procedure.id(), date, time,
                verificationToken, consentField);
    }

    private String consent(boolean granted) {
        return ",\n  \"dataConsent\": " + granted;
    }

    private AppointmentResult bookManually(String patientName, String phone, LocalDate date, LocalTime time) {
        return bookAppointment.book(new BookAppointmentCommand(
                patientName, phone, dentist.id(), procedure.id(), date, time,
                AppointmentOrigin.MANUAL, null));
    }

    private String tokenFor(String role) throws Exception {
        String email = TenantTestSupport.uniqueEmail("rf16-" + role.toLowerCase());
        TenantTestSupport.createUser(db, TenantContext.DEFAULT_CLINIC_ID, "Usuario de prueba",
                email, passwordHasher.hash(PASSWORD), role);
        return TenantTestSupport.login(mockMvc, "villadent", email, PASSWORD);
    }

    private static String policyVersion(String policy) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256")
                .digest(policy.getBytes(StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(digest).substring(0, 12);
    }

    private LocalDate nextWorkingDay() {
        LocalDate date = LocalDate.now().plusDays(7);
        while (date.getDayOfWeek() == DayOfWeek.SATURDAY || date.getDayOfWeek() == DayOfWeek.SUNDAY) {
            date = date.plusDays(1);
        }
        return date;
    }

    private LocalDate pastWorkingDay() {
        LocalDate date = LocalDate.now().minusDays(7);
        while (date.getDayOfWeek() == DayOfWeek.SATURDAY || date.getDayOfWeek() == DayOfWeek.SUNDAY) {
            date = date.minusDays(1);
        }
        return date;
    }

    @Test
    @DisplayName("CP-RF16-01: the public booking without the data authorization is rejected")
    void publicBookingWithoutConsentIsRejected() throws Exception {
        String phone = uniquePhone();
        String verificationToken = PublicBookingTestSupport.obtainToken(mockMvc, phone);

        for (String consentField : new String[] {"", consent(false)}) {
            mockMvc.perform(post("/api/v1/public/appointments")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(publicBookingJson("Ana María Rueda", phone, nextWorkingDay(),
                                    LocalTime.of(9, 0), verificationToken, consentField)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("DATA_CONSENT_REQUIRED"))
                    .andExpect(jsonPath("$.detail").value(CONSENT_MESSAGE));
        }

        Integer appointments = db.queryForObject(
                "SELECT count(*) FROM citas WHERE id_odontologo = ?", Integer.class, dentist.id());
        assertThat(appointments).isZero();
    }

    @Test
    @DisplayName("CP-RF16-02: an accepted public booking stores the authorization and the policy version")
    void storesTheAuthorizationOfThePublicBooking() throws Exception {
        String policy = "Política de privacidad de Villadent.";
        db.update("UPDATE configuracion_clinica SET politica_privacidad = ? WHERE id_clinica = ?",
                policy, TenantContext.DEFAULT_CLINIC_ID);
        String phone = uniquePhone();
        String verificationToken = PublicBookingTestSupport.obtainToken(mockMvc, phone);

        MvcResult result = mockMvc.perform(post("/api/v1/public/appointments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(publicBookingJson("Ana María Rueda", phone, nextWorkingDay(),
                                LocalTime.of(9, 0), verificationToken, consent(true))))
                .andExpect(status().isCreated())
                .andReturn();
        Long appointmentId = ((Number) JsonPath.read(
                result.getResponse().getContentAsString(), "$.id")).longValue();

        Map<String, Object> authorization = db.queryForMap("""
                SELECT id_clinica, id_paciente, id_cita, whatsapp, version_politica, otorgado_en
                  FROM autorizaciones_datos_personales WHERE id_cita = ?
                """, appointmentId);
        assertThat(((Number) authorization.get("id_clinica")).longValue())
                .isEqualTo(TenantContext.DEFAULT_CLINIC_ID);
        assertThat(((Number) authorization.get("id_cita")).longValue()).isEqualTo(appointmentId);
        assertThat(((Number) authorization.get("id_paciente")).longValue()).isPositive();
        assertThat(authorization.get("whatsapp")).isEqualTo(true);
        assertThat(authorization.get("version_politica")).isEqualTo(policyVersion(policy));
        assertThat(authorization.get("otorgado_en")).isNotNull();
    }

    @Test
    @DisplayName("CP-RF16-04: the manage link deletes the patient data and cancels the future appointments")
    void deletesThePatientDataFromTheManageLink() throws Exception {
        String phone = uniquePhone();
        AppointmentResult anchor = bookManually("Ana María Rueda", phone, nextWorkingDay(), LocalTime.of(9, 0));
        String rawToken = "token-" + UUID.randomUUID();
        Appointment anchorRow = appointments.findById(anchor.id()).orElseThrow();
        appointments.save(anchorRow.withTokenHash(tokenGenerator.hash(rawToken)));
        Appointment second = appointments.save(Appointment.book(
                "VDS-" + UUID.randomUUID().toString().substring(0, 8),
                anchor.patientId(), dentist.id(), procedure.id(),
                nextWorkingDay(), LocalTime.of(10, 0), 30, AppointmentOrigin.MANUAL));
        Appointment past = appointments.save(Appointment.book(
                "VDP-" + UUID.randomUUID().toString().substring(0, 8),
                anchor.patientId(), dentist.id(), procedure.id(),
                pastWorkingDay(), LocalTime.of(9, 0), 30, AppointmentOrigin.MANUAL));

        long appointmentsBefore = appointments.count();
        assertThat(reminders.findProgrammedByAppointmentId(anchor.id())).isNotEmpty();

        mockMvc.perform(post("/api/v1/public/appointments/manage/{token}/delete-data", rawToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(true));

        assertThat(appointments.findById(anchor.id()).orElseThrow().status())
                .isEqualTo(AppointmentStatus.CANCELADA);
        assertThat(appointments.findById(second.id()).orElseThrow().status())
                .isEqualTo(AppointmentStatus.CANCELADA);
        assertThat(appointments.findById(past.id()).orElseThrow().status())
                .isEqualTo(AppointmentStatus.PENDIENTE);
        assertThat(appointments.count()).isEqualTo(appointmentsBefore);
        assertThat(reminders.findProgrammedByAppointmentId(anchor.id())).isEmpty();

        Map<String, Object> patient = db.queryForMap(
                "SELECT nombre_completo, telefono FROM pacientes WHERE id_paciente = ?",
                anchor.patientId());
        assertThat(patient.get("nombre_completo")).isEqualTo("Paciente anonimizado");
        assertThat((String) patient.get("telefono")).matches("^3\\d{9}$").isNotEqualTo(phone);

        mockMvc.perform(get("/api/v1/public/appointments/manage/{token}", rawToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("No se encontró la cita."));
        mockMvc.perform(post("/api/v1/public/appointments/manage/{token}/delete-data", rawToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("No se encontró la cita."));
    }

    private String manageToken(AppointmentResult booked, String confirmation) {
        String token = UUID.randomUUID().toString();
        Appointment row = appointments.findById(booked.id()).orElseThrow();
        appointments.save(row.withTokenHash(tokenGenerator.hash(token))
                .withConfirmationTokenHash(tokenGenerator.hash(confirmation)));
        return token;
    }

    private void deleteData(String token) throws Exception {
        mockMvc.perform(post("/api/v1/public/appointments/manage/{token}/delete-data", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(true));
    }

    @Test
    @DisplayName("CP-RF16-04: deletion invalidates the separate confirmation link")
    void invalidatesConfirmationLink() throws Exception {
        AppointmentResult booked = bookManually("Ana María Rueda", uniquePhone(), nextWorkingDay(), LocalTime.of(9, 0));
        String confirmation = UUID.randomUUID().toString();
        String token = manageToken(booked, confirmation);
        String url = "/api/v1/public/appointments/manage/{token}";
        mockMvc.perform(get(url, confirmation)).andExpect(status().isOk());
        deleteData(token);
        mockMvc.perform(get(url, confirmation)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("No se encontró la cita."));
    }

    @Test
    @DisplayName("CP-RF16-04: two anonymized patients keep distinct placeholder phones")
    void assignsDistinctPhones() throws Exception {
        AppointmentResult first = bookManually("Ana María Rueda", uniquePhone(), nextWorkingDay(), LocalTime.of(9, 0));
        AppointmentResult second = bookManually("Pedro Rueda", uniquePhone(), nextWorkingDay(), LocalTime.of(10, 0));
        for (AppointmentResult booked : List.of(first, second)) {
            deleteData(manageToken(booked, UUID.randomUUID().toString()));
        }
        assertThat(db.queryForList("""
                SELECT telefono FROM pacientes WHERE id_paciente IN (?, ?) AND nombre_completo = 'Paciente anonimizado'
                """, String.class, first.patientId(), second.patientId())).hasSize(2).doesNotHaveDuplicates()
                .doesNotContain(first.patientPhone(), second.patientPhone());
    }

    private void assertVerificationCounts(long clinic, String phone, int expected) {
        for (String table : List.of("codigos_verificacion", "tokens_verificacion")) {
            assertThat(db.queryForObject("SELECT count(*) FROM " + table + " WHERE id_clinica = ? AND telefono = ?",
                    Integer.class, clinic, phone)).as(table).isEqualTo(expected);
        }
    }

    @Test
    @DisplayName("CP-RF16-04: deletion clears verification phones and reminder diagnostics only for this patient")
    void clearsResidualPatientData() throws Exception {
        String phone = uniquePhone();
        long clinicB = TenantTestSupport.createClinic(db, TenantTestSupport.CLINIC_B_SLUG, "Clínica B", true);
        TenantTestSupport.verificationToken(mockMvc, db, TenantTestSupport.CLINIC_B_SLUG, phone);
        PublicBookingTestSupport.obtainToken(mockMvc, phone);
        AppointmentResult booked = bookManually("Ana María Rueda", phone, nextWorkingDay(), LocalTime.of(9, 0));
        assertThat(db.update("UPDATE recordatorios SET ultimo_error = ? WHERE id_cita = ?",
                "Delivery failed: Ana María Rueda " + phone, booked.id())).isPositive();
        assertVerificationCounts(TenantContext.DEFAULT_CLINIC_ID, phone, 1);
        assertVerificationCounts(clinicB, phone, 1);
        deleteData(manageToken(booked, UUID.randomUUID().toString()));
        assertVerificationCounts(TenantContext.DEFAULT_CLINIC_ID, phone, 0);
        assertVerificationCounts(clinicB, phone, 1);
        assertThat(db.queryForObject("SELECT count(*) FROM recordatorios WHERE id_cita = ? AND ultimo_error IS NOT NULL",
                Integer.class, booked.id())).isZero();
    }

    @Test
    @DisplayName("CP-RF16-05: only an administrator exports the data of a patient")
    void onlyTheAdministratorExportsPatientData() throws Exception {
        AppointmentResult booked = bookManually(
                "Paciente Exportable", uniquePhone(), nextWorkingDay(), LocalTime.of(11, 0));
        String url = "/api/v1/patients/%d/export".formatted(booked.patientId());

        mockMvc.perform(get(url)).andExpect(status().isUnauthorized());

        mockMvc.perform(get(url).header(HttpHeaders.AUTHORIZATION,
                        TenantTestSupport.bearer(tokenFor("AUXILIAR"))))
                .andExpect(status().isForbidden());
        mockMvc.perform(get(url).header(HttpHeaders.AUTHORIZATION,
                        TenantTestSupport.bearer(tokenFor("ODONTOLOGO"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(get(url).header(HttpHeaders.AUTHORIZATION,
                        TenantTestSupport.bearer(tokenFor("ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.patient.id").value(booked.patientId()))
                .andExpect(jsonPath("$.patient.fullName").value("Paciente Exportable"))
                .andExpect(jsonPath("$.patient.phone").value(booked.patientPhone()))
                .andExpect(jsonPath("$.patient.active").value(true))
                .andExpect(jsonPath("$.appointments[0].id").value(booked.id()))
                .andExpect(jsonPath("$.authorizations").isArray());
    }

    @Test
    @DisplayName("CP-RF16-05: the export and the authorizations never cross clinics")
    void exportIsTenantIsolated() throws Exception {
        long clinicB = TenantTestSupport.createClinic(
                db, TenantTestSupport.CLINIC_B_SLUG, "Clínica B", true);
        long dentistB = TenantTestSupport.createDentist(db, clinicB, "Dentista B " + UUID.randomUUID());
        TenantTestSupport.createDentistSchedule(db, clinicB, dentistB);
        long procedureB = TenantTestSupport.createProcedure(
                db, clinicB, "Limpieza B " + UUID.randomUUID(), 30);
        TenantTestSupport.linkProcedure(db, clinicB, procedureB, dentistB);
        String phone = TenantTestSupport.uniquePhone();
        String verificationToken = TenantTestSupport.verificationToken(
                mockMvc, db, TenantTestSupport.CLINIC_B_SLUG, phone);

        mockMvc.perform(post("/api/v1/public/appointments")
                        .header("X-Clinic-Slug", TenantTestSupport.CLINIC_B_SLUG)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "patientName": "Paciente B",
                                  "patientPhone": "%s",
                                  "dentistId": %d,
                                  "procedureId": %d,
                                  "date": "%s",
                                  "time": "09:00",
                                  "verificationToken": "%s",
                                  "dataConsent": true
                                }
                                """.formatted(phone, dentistB, procedureB, nextWorkingDay(), verificationToken)))
                .andExpect(status().isCreated());

        Long patientB = db.queryForObject(
                "SELECT id_paciente FROM pacientes WHERE id_clinica = ? AND telefono = ?",
                Long.class, clinicB, phone);
        Integer authorizations = db.queryForObject("""
                SELECT count(*) FROM autorizaciones_datos_personales
                 WHERE id_clinica = ? AND id_paciente = ?
                """, Integer.class, clinicB, patientB);
        assertThat(authorizations).isEqualTo(1);

        String emailB = TenantTestSupport.uniqueEmail("rf16-admin-b");
        TenantTestSupport.createUser(db, clinicB, "Admin B", emailB,
                passwordHasher.hash(PASSWORD), "ADMIN");
        String adminB = TenantTestSupport.login(
                mockMvc, TenantTestSupport.CLINIC_B_SLUG, emailB, PASSWORD);

        mockMvc.perform(get("/api/v1/patients/{id}/export", patientB)
                        .header("X-Clinic-Slug", TenantTestSupport.CLINIC_B_SLUG)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(adminB)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authorizations.length()").value(1));

        mockMvc.perform(get("/api/v1/patients/{id}/export", patientB)
                        .header(HttpHeaders.AUTHORIZATION,
                                TenantTestSupport.bearer(tokenFor("ADMIN"))))
                .andExpect(status().isNotFound());
    }
}
