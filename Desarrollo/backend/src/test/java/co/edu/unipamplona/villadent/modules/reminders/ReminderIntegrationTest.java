package co.edu.unipamplona.villadent.modules.reminders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.Appointment;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AppointmentOrigin;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.BookAppointmentUseCase.BookAppointmentCommand;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.BookAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.GetAgendaUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.RescheduleStaffAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.dentists.domain.model.Dentist;
import co.edu.unipamplona.villadent.modules.dentists.domain.model.Schedule;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.DentistRepository;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.ScheduleRepository;
import co.edu.unipamplona.villadent.modules.procedures.domain.model.Procedure;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivens.ProcedureRepository;
import co.edu.unipamplona.villadent.modules.reminders.domain.model.ReminderKind;
import co.edu.unipamplona.villadent.modules.reminders.domain.model.ReminderStatus;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ReminderRepository;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.ScheduleReminderUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.SendDueRemindersUseCase;
import co.edu.unipamplona.villadent.modules.webhooks.infrastructure.web.WhatsAppWebhookIntegrationTest;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import co.edu.unipamplona.villadent.support.CapturingReminderSender;
import co.edu.unipamplona.villadent.support.ClinicScheduleFixture;
import co.edu.unipamplona.villadent.support.MutableClock;
import co.edu.unipamplona.villadent.support.ReminderTestConfiguration;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.BiConsumer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

@Import({TestcontainersConfiguration.class, ReminderTestConfiguration.class})
@AutoConfigureMockMvc
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.reminders.scheduler.enabled=false",
        "app.whatsapp.app-secret=delivery-test-secret"
})
class ReminderIntegrationTest {

    private static final LocalDate MONDAY = LocalDate.of(2026, 10, 26);

    @Autowired
    private MutableClock clock;

    @Autowired
    private CapturingReminderSender sender;

    @Autowired
    private BookAppointmentUseCase bookAppointment;

    @Autowired
    private ScheduleReminderUseCase scheduleReminder;

    @Autowired
    private SendDueRemindersUseCase sendDueReminders;

    @Autowired
    private RescheduleStaffAppointmentUseCase rescheduleStaffAppointment;

    @Autowired
    private GetAgendaUseCase getAgenda;

    @Autowired
    private AppointmentRepository appointments;

    @Autowired
    private ReminderRepository reminders;

    @Autowired
    private ClinicRepository clinics;

    @Autowired
    private CredentialCipher cipher;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private DentistRepository dentists;

    @Autowired
    private ScheduleRepository schedules;

    @Autowired
    private ProcedureRepository procedures;

    @Autowired
    private MockMvc mockMvc;

    private Dentist dentist;

    private Procedure procedure;

    @BeforeEach
    void setUp() {
        TenantContext.set(TenantContext.DEFAULT_CLINIC_ID);
        clock.set(LocalDateTime.of(2026, 10, 20, 10, 0));
        sender.clear();
        dentist = dentists.save(Dentist.create(
                "Dra. Laura Villamizar " + UUID.randomUUID(), "Odontología general", null));
        int day = MONDAY.getDayOfWeek().getValue();
        schedules.save(Schedule.create(dentist.id(), day, LocalTime.of(8, 0), LocalTime.of(12, 0), ClinicScheduleFixture.villadent()));
        schedules.save(Schedule.create(dentist.id(), day, LocalTime.of(14, 0), LocalTime.of(18, 0), ClinicScheduleFixture.villadent()));
        procedure = procedures.save(Procedure.create("Limpieza " + UUID.randomUUID(), 30));
    }

    @AfterEach
    void clearTenant() {
        TenantContext.clear();
    }

    private Appointment book(LocalDate date, LocalTime time) {
        var result = bookAppointment.book(new BookAppointmentCommand(
                "Ana María Rueda",
                uniquePhone(),
                dentist.id(),
                procedure.id(),
                date,
                time,
                AppointmentOrigin.MANUAL,
                null));
        return appointments.findById(result.id()).orElseThrow();
    }

    private String uniquePhone() {
        return "3" + ThreadLocalRandom.current().nextInt(100_000_000, 1_000_000_000);
    }

    private void saveConfirmationCredentials(long clinicId) {
        clinics.saveWhatsAppCredentials(clinicId, new WhatsAppCredentials(
                "demo-phone-number-id", "573000000000", cipher.encrypt(clinicId, "token"),
                "recordatorio_demo", "verificacion_demo", "confirmacion_demo", "es", true));
    }

    private void deleteCredentials(long clinicId) {
        jdbcTemplate.update("DELETE FROM credenciales_whatsapp WHERE id_clinica = ?", clinicId);
    }

    @Test
    @DisplayName("CP-RF05-01: a morning appointment is reminded the day before at 18:00")
    void morningReminderTheDayBeforeAt1800() {
        Appointment appointment = book(MONDAY, LocalTime.of(9, 0));

        var reminder = reminders.findLatestByAppointmentId(appointment.id()).orElseThrow();

        assertThat(reminder.status()).isEqualTo(ReminderStatus.PROGRAMADO);
        assertThat(reminder.scheduledFor()).isEqualTo(LocalDateTime.of(2026, 10, 25, 18, 0));
        assertThat(reminder.attempts()).isZero();
        assertThat(sender.messages()).isEmpty();
    }

    @Test
    @DisplayName("CP-RF05-02: an afternoon appointment is reminded the same day at 08:00")
    void afternoonReminderTheSameDayAt0800() {
        Appointment appointment = book(MONDAY, LocalTime.of(14, 0));

        var reminder = reminders.findLatestByAppointmentId(appointment.id()).orElseThrow();

        assertThat(reminder.status()).isEqualTo(ReminderStatus.PROGRAMADO);
        assertThat(reminder.scheduledFor()).isEqualTo(LocalDateTime.of(2026, 10, 26, 8, 0));
    }

    @Test
    @DisplayName("CP-RF05-03: a cancelled appointment keeps no programmed reminder")
    void cancelledAppointmentHasNoReminder() {
        Appointment appointment = book(MONDAY, LocalTime.of(9, 0));
        appointments.save(appointment.cancel());

        scheduleReminder.schedule(appointment.id());

        var reminder = reminders.findLatestByAppointmentId(appointment.id()).orElseThrow();
        assertThat(reminder.status()).isEqualTo(ReminderStatus.CANCELADO);
    }

    @Test
    @DisplayName("CP-RF05-04: a failed send is recorded and retried five minutes later")
    void failedSendIsRecordedAndRetried() {
        Appointment appointment = book(MONDAY, LocalTime.of(10, 0));
        clock.set(LocalDateTime.of(2026, 10, 25, 18, 0));
        sender.failWith(new IllegalStateException("WhatsApp no está configurado."));
        sendDueReminders.sendDue();

        var failed = reminders.findLatestByAppointmentId(appointment.id()).orElseThrow();
        assertThat(failed.status()).isEqualTo(ReminderStatus.PROGRAMADO);
        assertThat(failed.attempts()).isEqualTo(1);
        assertThat(failed.lastError()).contains("WhatsApp no está configurado.");
        assertThat(failed.scheduledFor()).isEqualTo(LocalDateTime.of(2026, 10, 25, 18, 5));
        assertThat(getAgenda.agenda(MONDAY, dentist.id()).getFirst().reminderStatus())
                .isEqualTo("PROGRAMADO");
        assertThat(getAgenda.agenda(MONDAY, dentist.id()).getFirst().reminderAttempts()).isEqualTo(1);

        sender.succeed();
        clock.advanceMinutes(5);
        sendDueReminders.sendDue();

        var retried = reminders.findLatestByAppointmentId(appointment.id()).orElseThrow();
        assertThat(retried.status()).isEqualTo(ReminderStatus.ENVIADO);
        assertThat(retried.attempts()).isEqualTo(2);
        assertThat(sender.messages())
                .anyMatch(message -> message.dentistName().equals(dentist.name())
                        && message.time().equals(LocalTime.of(10, 0)));
    }

    @Test
    @DisplayName("CP-RF05-06: a reminder time already past is sent immediately")
    void reminderInThePastIsSentImmediately() {
        long clinicId = TenantContext.DEFAULT_CLINIC_ID;
        saveConfirmationCredentials(clinicId);
        try {
            clock.set(LocalDateTime.of(2026, 10, 26, 9, 0));

            Appointment appointment = book(MONDAY, LocalTime.of(10, 0));

            var confirmation = reminders.findLatestByAppointmentId(appointment.id()).orElseThrow();
            assertThat(confirmation.kind()).isEqualTo(ReminderKind.CONFIRMACION);
            assertThat(confirmation.status()).isEqualTo(ReminderStatus.ENVIADO);
            assertThat(confirmation.attempts()).isEqualTo(1);
            assertThat(reminders.findLatestByAppointmentIdAndKind(
                    appointment.id(), ReminderKind.RECORDATORIO)).isEmpty();
            assertThat(sender.messages()).singleElement().satisfies(message -> {
                assertThat(message.kind()).isEqualTo(ReminderKind.CONFIRMACION);
                assertThat(message.manageUrl()).isNotBlank();
                assertThat(message.manageToken()).isNotBlank();
            });
        } finally {
            deleteCredentials(clinicId);
        }
    }

    @Test
    @DisplayName("CP-RF05-07: booking persists a confirmation and a reminder, and the confirmation carries its own link")
    void bookingPersistsConfirmationAndReminderWithItsOwnLink() {
        long clinicId = TenantContext.DEFAULT_CLINIC_ID;
        saveConfirmationCredentials(clinicId);
        try {
            Appointment appointment = book(MONDAY, LocalTime.of(11, 30));

            var confirmation = reminders.findLatestByAppointmentIdAndKind(
                    appointment.id(), ReminderKind.CONFIRMACION).orElseThrow();
            assertThat(confirmation.status()).isEqualTo(ReminderStatus.ENVIADO);
            assertThat(confirmation.scheduledFor()).isEqualTo(LocalDateTime.of(2026, 10, 20, 10, 0));

            var reminder = reminders.findLatestByAppointmentIdAndKind(
                    appointment.id(), ReminderKind.RECORDATORIO).orElseThrow();
            assertThat(reminder.status()).isEqualTo(ReminderStatus.PROGRAMADO);
            assertThat(reminder.scheduledFor()).isEqualTo(LocalDateTime.of(2026, 10, 25, 18, 0));

            assertThat(jdbcTemplate.queryForList(
                    "SELECT tipo FROM recordatorios WHERE id_cita = ? ORDER BY tipo",
                    String.class, appointment.id()))
                    .containsExactly("CONFIRMACION", "RECORDATORIO");
            assertThat(sender.messages()).singleElement().satisfies(message -> {
                assertThat(message.kind()).isEqualTo(ReminderKind.CONFIRMACION);
                assertThat(message.manageUrl()).isNotBlank();
                assertThat(message.manageToken()).isNotBlank();
            });
        } finally {
            deleteCredentials(clinicId);
        }
    }

    @Test
    @DisplayName("CP-RF05-08: rescheduling cancels the pending reminder and creates a new confirmation and reminder")
    void reschedulingReplacesBothReminders() {
        long clinicId = TenantContext.DEFAULT_CLINIC_ID;
        saveConfirmationCredentials(clinicId);
        try {
            Appointment appointment = book(MONDAY, LocalTime.of(11, 30));

            rescheduleStaffAppointment.reschedule(
                    appointment.id(), MONDAY, LocalTime.of(15, 0), dentist.id());

            var rows = jdbcTemplate.queryForList(
                    "SELECT tipo, estado_envio FROM recordatorios WHERE id_cita = ? ORDER BY id_recordatorio",
                    appointment.id());
            assertThat(rows).hasSize(4);
            assertThat(rows.get(0))
                    .containsEntry("tipo", "CONFIRMACION")
                    .containsEntry("estado_envio", "ENVIADO");
            assertThat(rows.get(1))
                    .containsEntry("tipo", "RECORDATORIO")
                    .containsEntry("estado_envio", "CANCELADO");
            assertThat(rows.get(2))
                    .containsEntry("tipo", "CONFIRMACION")
                    .containsEntry("estado_envio", "ENVIADO");
            assertThat(rows.get(3))
                    .containsEntry("tipo", "RECORDATORIO")
                    .containsEntry("estado_envio", "PROGRAMADO");

            var reminder = reminders.findLatestByAppointmentIdAndKind(
                    appointment.id(), ReminderKind.RECORDATORIO).orElseThrow();
            assertThat(reminder.scheduledFor()).isEqualTo(LocalDateTime.of(2026, 10, 26, 8, 0));
            assertThat(sender.messages()).hasSize(2)
                    .allSatisfy(message -> assertThat(message.kind())
                            .isEqualTo(ReminderKind.CONFIRMACION));
        } finally {
            deleteCredentials(clinicId);
        }
    }

    @Test
    @DisplayName("V24: the partial unique index allows one pending reminder per kind and rejects duplicates")
    void partialUniqueIndexAllowsOnePendingPerKind() {
        Appointment appointment = book(MONDAY, LocalTime.of(9, 0));
        jdbcTemplate.update(
                "UPDATE recordatorios SET estado_envio = 'CANCELADO' WHERE id_cita = ?",
                appointment.id());
        try {
            insertPending(appointment.id(), "CONFIRMACION");
            insertPending(appointment.id(), "RECORDATORIO");

            assertThat(jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM recordatorios WHERE id_cita = ? AND estado_envio = 'PROGRAMADO'",
                    Integer.class, appointment.id())).isEqualTo(2);


            assertThatThrownBy(() -> insertPending(appointment.id(), "CONFIRMACION"))
                    .isInstanceOf(DataIntegrityViolationException.class);
        } finally {
            jdbcTemplate.update("DELETE FROM recordatorios WHERE id_cita = ?", appointment.id());
        }
    }

    @Test
    @DisplayName("CP-RF05-10: keeps the provider id on a sent confirmation")
    void keepsProviderId() {
        withSentConfirmation((id, messageId) ->
                assertThat(field(id, "id_mensaje_whatsapp")).isEqualTo(messageId));
    }

    @Test
    @DisplayName("CP-RF05-10: records delivered time once, ignoring a later read")
    void deliveredThenRead() {
        withSentConfirmation((id, messageId) -> {
            receipt("demo-phone-number-id", messageId, "delivered", 1792508400);
            receipt("demo-phone-number-id", messageId, "read", 1792508410);
            assertThat(field(id, "fecha_entrega")).isEqualTo("1792508400.000000");
            assertThat(reminders.findById(id).orElseThrow().status()).isEqualTo(ReminderStatus.ENVIADO);
        });
    }

    @Test
    @DisplayName("CP-RF05-10: read can be the first delivery receipt")
    void readFirst() {
        withSentConfirmation((id, messageId) -> {
            receipt("demo-phone-number-id", messageId, "read", 1792508410);
            assertThat(field(id, "fecha_entrega")).isEqualTo("1792508410.000000");
        });
    }

    @Test
    @DisplayName("CP-RF05-10: a failed receipt is terminal and is not retried")
    void failedThenDelivered() {
        withSentConfirmation((id, messageId) -> {
            receipt("demo-phone-number-id", messageId, "failed", 1792508400);
            receipt("demo-phone-number-id", messageId, "delivered", 1792508410);
            clock.advanceMinutes(5);
            sendDueReminders.sendDue();
            var reminder = reminders.findById(id).orElseThrow();
            assertThat(reminder.status()).isEqualTo(ReminderStatus.FALLIDO);
            assertThat(reminder.lastError()).isEqualTo("131026: Message undeliverable");
            assertThat(reminder.attempts()).isEqualTo(1);
            assertThat(sender.messages()).hasSize(1);
            assertThat(field(id, "fecha_entrega")).isNull();
        });
    }

    @Test
    @DisplayName("CP-RF05-10: a receipt from another clinic cannot update the confirmation")
    void ignoresOtherClinic() {
        withSentConfirmation((id, messageId) -> {
            long clinicB = TenantTestSupport.createClinic(
                    jdbcTemplate, "delivery-" + UUID.randomUUID(), "Clinic B", true);
            TenantContext.runWith(clinicB, () -> clinics.saveWhatsAppCredentials(clinicB, new WhatsAppCredentials(
                    "delivery-clinic-b", "573000000001", cipher.encrypt(clinicB, "token"),
                    "recordatorio_demo", "verificacion_demo", "confirmacion_demo", "es", true)));
            receipt("delivery-clinic-b", messageId, "failed", 1792508400);
            assertThat(reminders.findById(id).orElseThrow().status()).isEqualTo(ReminderStatus.ENVIADO);
            assertThat(field(id, "fecha_entrega")).isNull();
        });
    }

    @Test
    @DisplayName("CP-RF05-10: sent receipts do not mark delivery")
    void ignoresSent() {
        withSentConfirmation((id, messageId) -> {
            receipt("demo-phone-number-id", messageId, "sent", 1792508400);
            assertThat(reminders.findById(id).orElseThrow().status()).isEqualTo(ReminderStatus.ENVIADO);
            assertThat(field(id, "fecha_entrega")).isNull();
        });
    }

    @Test
    @DisplayName("CP-RF05-10: an unrecognized WhatsApp id does not update the confirmation")
    void ignoresUnknownId() {
        withSentConfirmation((id, messageId) -> {
            receipt("demo-phone-number-id", "wamid.unknown", "failed", 1792508400);
            assertThat(reminders.findById(id).orElseThrow().status()).isEqualTo(ReminderStatus.ENVIADO);
            assertThat(field(id, "fecha_entrega")).isNull();
        });
    }

    @Test
    @DisplayName("CP-RF05-10: cancelled reminders are never changed by a receipt")
    void ignoresCancelled() {
        withSentConfirmation((id, messageId) -> {
            assertThat(field(id, "id_mensaje_whatsapp")).isEqualTo(messageId);
            jdbcTemplate.update("UPDATE recordatorios SET estado_envio = 'CANCELADO' WHERE id_recordatorio = ?", id);
            receipt("demo-phone-number-id", messageId, "failed", 1792508400);
            receipt("demo-phone-number-id", messageId, "read", 1792508410);
            assertThat(reminders.findById(id).orElseThrow().status()).isEqualTo(ReminderStatus.CANCELADO);
            assertThat(field(id, "fecha_entrega")).isNull();
        });
    }

    @Test
    @DisplayName("CP-RF05-10: truncates Meta's failure reason to the existing 500-character limit")
    void truncatesFailureReason() {
        withSentConfirmation((id, messageId) -> {
            receipt("demo-phone-number-id", messageId, "failed", 1792508400, "x".repeat(501));
            var reminder = reminders.findById(id).orElseThrow();
            assertThat(reminder.status()).isEqualTo(ReminderStatus.FALLIDO);
            assertThat(reminder.lastError()).isEqualTo("131026: " + "x".repeat(492));
        });
    }

    @Test
    @DisplayName("CP-RF05-10: the database rejects duplicate WhatsApp ids in a clinic")
    void rejectsDuplicateIdInClinic() {
        withSentConfirmation((id, messageId) ->
                assertThatThrownBy(() -> jdbcTemplate.update("""
                        INSERT INTO recordatorios
                            (id_clinica, id_cita, canal, tipo, programado_para, estado_envio, intentos, id_mensaje_whatsapp)
                        SELECT id_clinica, id_cita, canal, tipo, programado_para, estado_envio, intentos, id_mensaje_whatsapp
                        FROM recordatorios WHERE id_recordatorio = ?
                        """, id)).isInstanceOf(DuplicateKeyException.class)
                        .hasMessageContaining("recordatorios_mensaje_whatsapp_unico"));
    }

    private void withSentConfirmation(BiConsumer<Long, String> verify) {
        long clinicId = TenantContext.DEFAULT_CLINIC_ID;
        saveConfirmationCredentials(clinicId);
        try {
            Appointment appointment = book(MONDAY, LocalTime.of(10, 0));
            var confirmation = reminders.findLatestByAppointmentIdAndKind(
                    appointment.id(), ReminderKind.CONFIRMACION).orElseThrow();
            assertThat(confirmation.status()).isEqualTo(ReminderStatus.ENVIADO);
            verify.accept(confirmation.id(), sender.messageIds().getFirst());
        } finally {
            deleteCredentials(clinicId);
        }
    }

    private String field(Long id, String field) {
        return jdbcTemplate.queryForObject("""
                SELECT CASE WHEN ? = 'fecha_entrega'
                    THEN extract(epoch FROM (to_jsonb(r)->>'fecha_entrega')::timestamptz)::text
                    ELSE jsonb_extract_path_text(to_jsonb(r), ?) END
                FROM recordatorios r WHERE id_recordatorio = ?
                """, String.class, field, field, id);
    }

    private void receipt(String phoneId, String messageId, String state, long timestamp) {
        receipt(phoneId, messageId, state, timestamp, "Message undeliverable");
    }

    private void receipt(String phoneId, String messageId, String state, long timestamp, String title) {
        String body = """
                {"entry":[{"changes":[{"field":"messages","value":{
                  "metadata":{"phone_number_id":"%s"},
                  "statuses":[{"id":"%s","status":"%s","timestamp":"%s","recipient_id":"573000000001",
                    "errors":[{"code":131026,"title":"%s","message":"Ignored"}]}]
                }}]}]}""".formatted(phoneId, messageId, state, timestamp, title);
        try {
            mockMvc.perform(post("/api/v1/public/whatsapp/webhook")
                            .header("X-Hub-Signature-256",
                                    WhatsAppWebhookIntegrationTest.signatureOf("delivery-test-secret", body))
                            .contentType("application/json").content(body))
                    .andExpect(status().isOk());
        } catch (Exception e) {
            throw new AssertionError("Webhook did not acknowledge the receipt", e);
        }
    }

    private void insertPending(Long appointmentId, String kind) {
        jdbcTemplate.update(
                "INSERT INTO recordatorios (id_clinica, id_cita, canal, tipo, programado_para, estado_envio, intentos) "
                        + "VALUES (?, ?, 'WHATSAPP', ?, now(), 'PROGRAMADO', 0)",
                TenantContext.DEFAULT_CLINIC_ID, appointmentId, kind);
    }
}
