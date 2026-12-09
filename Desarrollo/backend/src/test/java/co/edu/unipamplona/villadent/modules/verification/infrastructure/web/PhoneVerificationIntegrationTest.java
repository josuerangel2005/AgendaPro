package co.edu.unipamplona.villadent.modules.verification.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.Appointment;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import co.edu.unipamplona.villadent.modules.dentists.domain.model.Dentist;
import co.edu.unipamplona.villadent.modules.dentists.domain.model.Schedule;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.DentistRepository;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.ScheduleRepository;
import co.edu.unipamplona.villadent.modules.procedures.domain.model.Procedure;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivens.ProcedureRepository;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.modules.verification.domain.model.PhoneVerificationCode;
import co.edu.unipamplona.villadent.modules.verification.domain.model.VerificationState;
import co.edu.unipamplona.villadent.modules.verification.domain.ports.drivens.VerificationCodeRepository;
import co.edu.unipamplona.villadent.support.CapturingVerificationReplySender;
import co.edu.unipamplona.villadent.support.PublicBookingTestSupport;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import co.edu.unipamplona.villadent.support.VerificationTestConfiguration;
import com.jayway.jsonpath.JsonPath;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadLocalRandom;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import co.edu.unipamplona.villadent.support.ClinicScheduleFixture;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Import({TestcontainersConfiguration.class, VerificationTestConfiguration.class})
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class PhoneVerificationIntegrationTest {

    private static final ZoneId BOGOTA = ZoneId.of("America/Bogota");
    private static final String CODE_REQUESTS = "/api/v1/public/phone-verifications";
    private static final String WEBHOOK = "/api/v1/public/whatsapp/webhook";
    private static final String PUBLIC_APPOINTMENTS = "/api/v1/public/appointments";
    private static final String STAFF_APPOINTMENTS = "/api/v1/appointments";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private DentistRepository dentists;

    @Autowired
    private ScheduleRepository schedules;

    @Autowired
    private ProcedureRepository procedures;

    @Autowired
    private AppointmentRepository appointments;

    @Autowired
    private UserRepository users;

    @Autowired
    private PasswordHasher passwordHasher;

    @Autowired
    private VerificationCodeRepository verificationCodes;

    @Autowired
    private CapturingVerificationReplySender replySender;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private JdbcTemplate db;

    private String uniquePhone() {
        return "3" + ThreadLocalRandom.current().nextInt(100_000_000, 1_000_000_000);
    }

    private LocalDate nextWorkingDay() {
        LocalDate date = LocalDate.now(Clock.system(BOGOTA)).plusDays(1);
        while (date.getDayOfWeek() == DayOfWeek.SATURDAY || date.getDayOfWeek() == DayOfWeek.SUNDAY) {
            date = date.plusDays(1);
        }
        return date;
    }

    private Dentist dentist(String name) {
        return dentists.save(Dentist.create(name, "Odontología general", null));
    }

    private void clinicHours(Dentist dentist, LocalDate date) {
        int dayOfWeek = date.getDayOfWeek().getValue();
        schedules.save(Schedule.create(dentist.id(), dayOfWeek, LocalTime.of(8, 0), LocalTime.of(12, 0), ClinicScheduleFixture.villadent()));
        schedules.save(Schedule.create(dentist.id(), dayOfWeek, LocalTime.of(14, 0), LocalTime.of(18, 0), ClinicScheduleFixture.villadent()));
    }

    private Procedure procedure(String name) {
        return procedures.save(Procedure.create(name + " " + UUID.randomUUID(), 30));
    }

    private ResultActions requestCode(String phone, String ip) throws Exception {
        return mockMvc.perform(post(CODE_REQUESTS)
                .with(request -> {
                    request.setRemoteAddr(ip);
                    return request;
                })
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"phone\":\"%s\"}".formatted(phone)));
    }

    private ResultActions requestCode(String phone) throws Exception {
        return requestCode(phone, PublicBookingTestSupport.randomIp());
    }

    private ResultActions sendRaw(String body) throws Exception {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        return mockMvc.perform(post(WEBHOOK)
                .contentType(MediaType.APPLICATION_JSON)
                .header("X-Hub-Signature-256", PublicBookingTestSupport.signature(bytes))
                .content(bytes));
    }

    private void sendCode(String phone, String code) throws Exception {
        sendRaw(PublicBookingTestSupport.payload(
                        "57" + phone, "Mi código de verificación Villadent es " + code))
                .andExpect(status().isOk());
    }

    private String decodedWhatsAppText(String whatsappUrl) {
        String rawQuery = URI.create(whatsappUrl).getRawQuery();
        return URLDecoder.decode(rawQuery.substring("text=".length()), StandardCharsets.UTF_8);
    }

    private ResultActions exchange(String verificationId) throws Exception {
        return mockMvc.perform(post(CODE_REQUESTS + "/{verificationId}/token", verificationId));
    }

    private PhoneVerificationCode stored(String phone) {
        return verificationCodes.findLatestByPhone(phone).orElseThrow();
    }

    private String tokenFor(String phone) throws Exception {
        return PublicBookingTestSupport.obtainToken(mockMvc, phone);
    }

    private String bookingJson(
            String patientName,
            String phone,
            Dentist dentist,
            Procedure procedure,
            LocalDate date,
            LocalTime time) {
        return """
                {
                  "patientName": "%s",
                  "patientPhone": "%s",
                  "dentistId": %d,
                  "procedureId": %d,
                  "date": "%s",
                  "time": "%s"
                }
                """.formatted(patientName, phone, dentist.id(), procedure.id(), date, time);
    }

    private String bookingJson(
            String patientName,
            String phone,
            Dentist dentist,
            Procedure procedure,
            LocalDate date,
            LocalTime time,
            String verificationToken) {
        return """
                {
                  "patientName": "%s",
                  "patientPhone": "%s",
                  "dentistId": %d,
                  "procedureId": %d,
                  "date": "%s",
                  "time": "%s",
                  "verificationToken": "%s",
                  "dataConsent": true
                }
                """.formatted(patientName, phone, dentist.id(), procedure.id(), date, time, verificationToken);
    }

    private String publicBookingJsonWithoutToken(
            String patientName,
            String phone,
            Dentist dentist,
            Procedure procedure,
            LocalDate date,
            LocalTime time) {
        return """
                {
                  "patientName": "%s",
                  "patientPhone": "%s",
                  "dentistId": %d,
                  "procedureId": %d,
                  "date": "%s",
                  "time": "%s",
                  "dataConsent": true
                }
                """.formatted(patientName, phone, dentist.id(), procedure.id(), date, time);
    }

    private List<Appointment> occupying(Dentist dentist, LocalDate date) {
        return appointments.findByDentistIdAndDate(dentist.id(), date).stream()
                .filter(Appointment::occupiesSlot)
                .toList();
    }

    private String tokenForStaff() throws Exception {
        String email = "auxiliar-" + UUID.randomUUID() + "@villadent.co";
        users.save(User.create("Usuario de prueba", email, passwordHasher.hash("clave-segura"), Role.AUXILIAR));
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"clave-segura"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andReturn();
        return JsonPath.read(result.getResponse().getContentAsString(), "$.token");
    }

    private List<Integer> concurrentRequests(String phone, String ip, int threads) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();
        try {
            for (int index = 0; index < threads; index++) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    go.await();
                    return requestCode(phone, ip).andReturn().getResponse().getStatus();
                }));
            }
            ready.await();
            go.countDown();
            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> future : futures) {
                statuses.add(future.get());
            }
            return statuses;
        } finally {
            pool.shutdownNow();
        }
    }

    private List<Integer> concurrentMessages(String from, String text, int threads) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch go = new CountDownLatch(1);
        String body = PublicBookingTestSupport.payload(from, text);
        List<Future<Integer>> futures = new ArrayList<>();
        try {
            for (int index = 0; index < threads; index++) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    go.await();
                    return sendRaw(body).andReturn().getResponse().getStatus();
                }));
            }
            ready.await();
            go.countDown();
            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> future : futures) {
                statuses.add(future.get());
            }
            return statuses;
        } finally {
            pool.shutdownNow();
        }
    }

    private List<Integer> concurrentBookings(String body) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();
        try {
            for (int index = 0; index < 2; index++) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    go.await();
                    return mockMvc.perform(post(PUBLIC_APPOINTMENTS)
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(body))
                            .andReturn().getResponse().getStatus();
                }));
            }
            ready.await();
            go.countDown();
            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> future : futures) {
                statuses.add(future.get());
            }
            return statuses;
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    @DisplayName("CP-RF02-04: the patient's message verifies the phone and the token books")
    void correctCodeReturnsTokenAndAllowsPublicBooking() throws Exception {
        LocalDate date = nextWorkingDay();
        Dentist dentist = dentist("Dra. Laura Villamizar");
        clinicHours(dentist, date);
        Procedure procedure = procedure("Limpieza");
        String phone = uniquePhone();

        MvcResult started = requestCode(phone)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.verificationId").isString())
                .andExpect(jsonPath("$.code").isString())
                .andExpect(jsonPath("$.whatsappUrl").isString())
                .andExpect(jsonPath("$.expiresAt").isString())
                .andReturn();
        String body = started.getResponse().getContentAsString();
        String verificationId = JsonPath.read(body, "$.verificationId");
        String code = JsonPath.read(body, "$.code");
        assertThat(JsonPath.<String>read(body, "$.whatsappUrl"))
                .isEqualTo("https://wa.me/" + PublicBookingTestSupport.BUSINESS_NUMBER
                        + "?text=Mi%20c%C3%B3digo%20de%20verificaci%C3%B3n%20de%20Villadent%20es%20" + code);

        sendCode(phone, code);

        MvcResult exchanged = exchange(verificationId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verificationToken").isString())
                .andReturn();
        String token = JsonPath.read(exchanged.getResponse().getContentAsString(), "$.verificationToken");

        mockMvc.perform(post(PUBLIC_APPOINTMENTS)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingJson("Ana María Rueda", phone, dentist, procedure, date,
                                LocalTime.of(9, 0), token)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").isString());

        assertThat(occupying(dentist, date)).hasSize(1);
    }

    @Test
    @DisplayName("CP-RF07-06: verifying a phone that already has an active appointment says so at once")
    void verifiedPhoneWithAnActiveAppointmentIsFlaggedOnExchange() throws Exception {
        LocalDate date = nextWorkingDay();
        Dentist dentist = dentist("Dra. Laura Villamizar");
        clinicHours(dentist, date);
        Procedure procedure = procedure("Limpieza");
        String phone = uniquePhone();

        String first = requestCode(phone).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        sendCode(phone, JsonPath.read(first, "$.code"));
        MvcResult exchanged = exchange(JsonPath.read(first, "$.verificationId"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activeAppointment").value(false))
                .andReturn();
        String token = JsonPath.read(exchanged.getResponse().getContentAsString(), "$.verificationToken");
        mockMvc.perform(post(PUBLIC_APPOINTMENTS)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingJson("Ana María Rueda", phone, dentist, procedure, date,
                                LocalTime.of(9, 0), token)))
                .andExpect(status().isCreated());

        String second = requestCode(phone).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        sendCode(phone, JsonPath.read(second, "$.code"));
        exchange(JsonPath.read(second, "$.verificationId"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verificationToken").isString())
                .andExpect(jsonPath("$.activeAppointment").value(true));
    }

    @Test
    @DisplayName("CP-RF02-13: the verification message names the clinic where the site is")
    void verificationMessageNamesTheClinicShortName() throws Exception {
        TenantTestSupport.createClinic(db, "clinica-demo", "Clínica Demo", "Demo", true);
        String phoneNumberId = TenantTestSupport.whatsAppNumberId(db, "clinica-demo");
        String phone = uniquePhone();

        MvcResult started = mockMvc.perform(post(CODE_REQUESTS)
                        .header("X-Clinic-Slug", "clinica-demo")
                        .header(HttpHeaders.HOST, "localhost")
                        .with(request -> {
                            request.setRemoteAddr(PublicBookingTestSupport.randomIp());
                            return request;
                        })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"%s\"}".formatted(phone)))
                .andExpect(status().isCreated())
                .andReturn();
        String body = started.getResponse().getContentAsString();
        String verificationId = JsonPath.read(body, "$.verificationId");
        String code = JsonPath.read(body, "$.code");
        String text = decodedWhatsAppText(JsonPath.read(body, "$.whatsappUrl"));

        assertThat(text).isEqualTo("Mi código de verificación de Demo es " + code);
        assertThat(text).doesNotContain("Villadent");

        PublicBookingTestSupport.sendMessage(mockMvc, "57" + phone, text, phoneNumberId);

        mockMvc.perform(post(CODE_REQUESTS + "/{verificationId}/token", verificationId)
                        .header("X-Clinic-Slug", "clinica-demo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verificationToken").isString());
    }

    @Test
    @DisplayName("CP-RF02-13: clinic A's verification message keeps naming Villadent")
    void verificationMessageNamesClinicA() throws Exception {
        String phone = uniquePhone();
        MvcResult started = requestCode(phone)
                .andExpect(status().isCreated())
                .andReturn();
        String body = started.getResponse().getContentAsString();
        String code = JsonPath.read(body, "$.code");
        String text = decodedWhatsAppText(JsonPath.read(body, "$.whatsappUrl"));

        assertThat(text).isEqualTo("Mi código de verificación de Villadent es " + code);
        assertThat(text).doesNotContain("Demo");
    }

    @Test
    @DisplayName("CP-RF02-06: a verification replaced by a newer one is rejected as expired")
    void supersededVerificationIsRejectedAsExpired() throws Exception {
        String phone = uniquePhone();
        MvcResult first = requestCode(phone).andExpect(status().isCreated()).andReturn();
        String firstId = JsonPath.read(first.getResponse().getContentAsString(), "$.verificationId");

        requestCode(phone).andExpect(status().isCreated());

        exchange(firstId)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CODE_EXPIRED"))
                .andExpect(jsonPath("$.detail").value("El código venció. Solicita uno nuevo."));
    }

    @Test
    @DisplayName("CP-RF02-05: a wrong code keeps the verification pending and counts one attempt")
    void wrongCodeKeepsTheVerificationPending() throws Exception {
        String phone = uniquePhone();
        MvcResult started = requestCode(phone).andExpect(status().isCreated()).andReturn();
        String body = started.getResponse().getContentAsString();
        String verificationId = JsonPath.read(body, "$.verificationId");
        String code = JsonPath.read(body, "$.code");
        String wrong = "000000".equals(code) ? "111111" : "000000";

        sendCode(phone, wrong);

        assertThat(stored(phone).attempts()).isEqualTo(1);
        assertThat(stored(phone).state()).isEqualTo(VerificationState.PENDING);
        exchange(verificationId)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("VERIFICATION_PENDING"))
                .andExpect(jsonPath("$.detail").value("Aún no recibimos tu mensaje de WhatsApp."));

        sendCode(phone, code);
        exchange(verificationId).andExpect(status().isOk());
    }

    @Test
    @DisplayName("CP-RF02-07: the third wrong code invalidates the verification")
    void thirdWrongCodeInvalidatesTheVerification() throws Exception {
        String phone = uniquePhone();
        MvcResult started = requestCode(phone).andExpect(status().isCreated()).andReturn();
        String body = started.getResponse().getContentAsString();
        String verificationId = JsonPath.read(body, "$.verificationId");
        String code = JsonPath.read(body, "$.code");
        String wrong = "000000".equals(code) ? "111111" : "000000";

        sendCode(phone, wrong);
        sendCode(phone, wrong);
        sendCode(phone, wrong);

        assertThat(stored(phone).invalidated()).isTrue();
        exchange(verificationId)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("TOO_MANY_ATTEMPTS"))
                .andExpect(jsonPath("$.detail")
                        .value("Superaste los intentos permitidos. Solicita un código nuevo."));

        sendCode(phone, code);
        exchange(verificationId)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("TOO_MANY_ATTEMPTS"));
    }

    @Test
    @DisplayName("CP-RF02-07: parallel wrong messages cannot exceed three attempts")
    void parallelWrongMessagesCannotExceedThreeAttempts() throws Exception {
        String phone = uniquePhone();
        MvcResult started = requestCode(phone).andExpect(status().isCreated()).andReturn();
        String body = started.getResponse().getContentAsString();
        String verificationId = JsonPath.read(body, "$.verificationId");
        String code = JsonPath.read(body, "$.code");
        String wrong = "000000".equals(code) ? "111111" : "000000";

        List<Integer> statuses = concurrentMessages(
                "57" + phone, "Mi código de verificación Villadent es " + wrong, 10);

        assertThat(statuses).containsOnly(200);
        assertThat(stored(phone).attempts()).isLessThanOrEqualTo(3);
        assertThat(stored(phone).invalidated()).isTrue();
        exchange(verificationId)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("TOO_MANY_ATTEMPTS"));
    }

    @Test
    @DisplayName("CP-RF02-08: a fourth code for one phone in an hour is rejected")
    void fourthRequestForTheSamePhoneIsRejected() throws Exception {
        String phone = uniquePhone();
        String ip = PublicBookingTestSupport.randomIp();
        requestCode(phone, ip).andExpect(status().isCreated());
        requestCode(phone, ip).andExpect(status().isCreated());
        requestCode(phone, ip).andExpect(status().isCreated());

        requestCode(phone, ip)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_CODE_REQUESTS"))
                .andExpect(jsonPath("$.detail")
                        .value("Has solicitado demasiados códigos. Intenta de nuevo más tarde."));
    }

    @Test
    @DisplayName("CP-RF02-08: an eleventh code from one ip in an hour is rejected")
    void eleventhRequestFromTheSameIpIsRejected() throws Exception {
        String ip = PublicBookingTestSupport.randomIp();
        for (int index = 0; index < 10; index++) {
            requestCode(uniquePhone(), ip).andExpect(status().isCreated());
        }

        requestCode(uniquePhone(), ip)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_CODE_REQUESTS"));
    }

    @Test
    @DisplayName("CP-RF02-08: parallel requests cannot exceed the per-phone limit")
    void parallelRequestsCannotExceedThePerPhoneLimit() throws Exception {
        String phone = uniquePhone();
        List<Integer> statuses = concurrentRequests(phone, PublicBookingTestSupport.randomIp(), 10);

        assertThat(statuses.stream().filter(status -> status == 201).count()).isEqualTo(3);
        assertThat(statuses.stream().filter(status -> status == 429).count()).isEqualTo(7);
        assertThat(verificationCodes.countByPhoneSince(phone, java.time.Instant.EPOCH)).isEqualTo(3);
    }

    @Test
    @DisplayName("CP-RF02-09: booking without a token, with a used token or from another phone fails")
    void bookingRequiresAValidTokenForTheSamePhone() throws Exception {
        LocalDate date = nextWorkingDay();
        Dentist dentist = dentist("Dr. Camilo Ortiz");
        clinicHours(dentist, date);
        Procedure procedure = procedure("Valoración");
        String phone = uniquePhone();
        String otherPhone = uniquePhone();

        mockMvc.perform(post(PUBLIC_APPOINTMENTS)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(publicBookingJsonWithoutToken("Sin Token", phone, dentist, procedure, date, LocalTime.of(9, 0))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PHONE_NOT_VERIFIED"))
                .andExpect(jsonPath("$.detail")
                        .value("Verifica tu número de celular para confirmar la cita."));

        String otherToken = tokenFor(otherPhone);
        mockMvc.perform(post(PUBLIC_APPOINTMENTS)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingJson("Otro Celular", phone, dentist, procedure, date,
                                LocalTime.of(9, 0), otherToken)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PHONE_NOT_VERIFIED"));

        String token = tokenFor(phone);
        mockMvc.perform(post(PUBLIC_APPOINTMENTS)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingJson("Primera Cita", phone, dentist, procedure, date,
                                LocalTime.of(10, 0), token)))
                .andExpect(status().isCreated());
        // The token was already consumed; reusing it from another patient must not create a cita.
        mockMvc.perform(post(PUBLIC_APPOINTMENTS)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingJson("Segunda Cita", otherPhone, dentist, procedure, date,
                                LocalTime.of(11, 0), token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PHONE_NOT_VERIFIED"));

        assertThat(occupying(dentist, date)).hasSize(1);
    }

    @Test
    @DisplayName("CP-RF02-09: staff booking does not need a verification token")
    void staffBookingDoesNotNeedAVerificationToken() throws Exception {
        LocalDate date = nextWorkingDay();
        Dentist dentist = dentist("Dra. Paula Duarte");
        clinicHours(dentist, date);
        Procedure procedure = procedure("Control");
        String token = tokenForStaff();

        mockMvc.perform(post(STAFF_APPOINTMENTS)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingJson("Paciente Presencial", uniquePhone(), dentist, procedure, date,
                                LocalTime.of(9, 0))))
                .andExpect(status().isCreated());

        assertThat(occupying(dentist, date)).hasSize(1);
    }

    @Test
    @DisplayName("CP-RF02-09: two concurrent bookings with one token create one appointment")
    void concurrentBookingsWithOneTokenCreateOneAppointment() throws Exception {
        LocalDate date = nextWorkingDay();
        Dentist dentist = dentist("Dr. Andrés Mora");
        clinicHours(dentist, date);
        Procedure procedure = procedure("Limpieza profunda");
        String phone = uniquePhone();
        String token = tokenFor(phone);

        List<Integer> statuses = concurrentBookings(bookingJson(
                "Carrera Token", phone, dentist, procedure, date, LocalTime.of(9, 0), token));

        assertThat(statuses.stream().filter(status -> status == 201).count()).isEqualTo(1);
        assertThat(statuses).isSubsetOf(201, 400, 409);
        assertThat(occupying(dentist, date)).hasSize(1);
    }

    @Test
    @DisplayName("CP-RF02-11: an unsigned or wrongly signed webhook verifies nothing")
    void unsignedOrWrongSignatureVerifiesNothing() throws Exception {
        String phone = uniquePhone();
        MvcResult started = requestCode(phone).andExpect(status().isCreated()).andReturn();
        String body = started.getResponse().getContentAsString();
        String verificationId = JsonPath.read(body, "$.verificationId");
        String code = JsonPath.read(body, "$.code");
        String payload = PublicBookingTestSupport.payload(
                "57" + phone, "Mi código de verificación Villadent es " + code);

        mockMvc.perform(post(WEBHOOK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload.getBytes(StandardCharsets.UTF_8)))
                .andExpect(status().isUnauthorized());

        byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
        mockMvc.perform(post(WEBHOOK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Hub-Signature-256", "sha256=deadbeef")
                        .content(bytes))
                .andExpect(status().isUnauthorized());

        assertThat(stored(phone).state()).isEqualTo(VerificationState.PENDING);
        exchange(verificationId)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("VERIFICATION_PENDING"));
    }

    @Test
    @DisplayName("CP-RF02-04: the courtesy reply waits until the verification commits")
    void courtesyReplyWaitsForTheCommit() throws Exception {
        String phone = uniquePhone();
        TransactionTemplate transaction = new TransactionTemplate(transactionManager);

        transaction.executeWithoutResult(status -> {
            try {
                MvcResult started = requestCode(phone).andExpect(status().isCreated()).andReturn();
                String code = JsonPath.read(started.getResponse().getContentAsString(), "$.code");
                replySender.clear();

                sendCode(phone, code);

                assertThat(stored(phone).state()).isEqualTo(VerificationState.VERIFIED);
                assertThat(replySender.replies()).isEmpty();
            } catch (Exception exception) {
                throw new IllegalStateException(exception);
            }
        });

        assertThat(replySender.replies()).hasSize(1);
    }

    @Test
    @DisplayName("CP-RF02-11: a correctly signed webhook verifies the phone")
    void correctlySignedWebhookVerifiesThePhone() throws Exception {
        String phone = uniquePhone();
        MvcResult started = requestCode(phone).andExpect(status().isCreated()).andReturn();
        String body = started.getResponse().getContentAsString();
        String verificationId = JsonPath.read(body, "$.verificationId");
        String code = JsonPath.read(body, "$.code");
        byte[] payload = PublicBookingTestSupport.payload(
                "57" + phone, "Mi código de verificación Villadent es " + code)
                .getBytes(StandardCharsets.UTF_8);

        mockMvc.perform(post(WEBHOOK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Hub-Signature-256", PublicBookingTestSupport.signature(payload))
                        .content(payload))
                .andExpect(status().isOk());

        assertThat(stored(phone).state()).isEqualTo(VerificationState.VERIFIED);
        exchange(verificationId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verificationToken").isString());
    }

    @Test
    @DisplayName("CP-RF02-11: an oversized webhook body is rejected before signature validation")
    void oversizedWebhookBodyIsRejected() throws Exception {
        String phone = uniquePhone();
        MvcResult started = requestCode(phone).andExpect(status().isCreated()).andReturn();
        String code = JsonPath.read(started.getResponse().getContentAsString(), "$.code");
        byte[] payload = PublicBookingTestSupport.payload(
                "57" + phone,
                "Mi código de verificación Villadent es " + code + " " + "a".repeat(70_000))
                .getBytes(StandardCharsets.UTF_8);
        assertThat(payload.length).isGreaterThan(64 * 1024);

        mockMvc.perform(post(WEBHOOK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Hub-Signature-256", PublicBookingTestSupport.signature(payload))
                        .content(payload))
                .andExpect(status().isPayloadTooLarge());
    }

    @Test
    @DisplayName("CP-RF02-11: the webhook handshake checks the verify token")
    void webhookHandshakeChecksTheVerifyToken() throws Exception {
        mockMvc.perform(get(WEBHOOK)
                        .param("hub.mode", "subscribe")
                        .param("hub.verify_token", "wrong-token")
                        .param("hub.challenge", "challenge-123"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get(WEBHOOK)
                        .param("hub.mode", "subscribe")
                        .param("hub.verify_token", PublicBookingTestSupport.VERIFY_TOKEN)
                        .param("hub.challenge", "challenge-123"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_PLAIN))
                .andExpect(content().string("challenge-123"));
    }

    @Test
    @DisplayName("CP-RF02-12: a right code sent from another phone verifies nothing")
    void rightCodeFromAnotherPhoneVerifiesNothing() throws Exception {
        String phone = uniquePhone();
        String otherPhone = uniquePhone();
        MvcResult started = requestCode(phone).andExpect(status().isCreated()).andReturn();
        String body = started.getResponse().getContentAsString();
        String verificationId = JsonPath.read(body, "$.verificationId");
        String code = JsonPath.read(body, "$.code");

        sendCode(otherPhone, code);

        assertThat(stored(phone).state()).isEqualTo(VerificationState.PENDING);
        exchange(verificationId)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("VERIFICATION_PENDING"));
    }
}
