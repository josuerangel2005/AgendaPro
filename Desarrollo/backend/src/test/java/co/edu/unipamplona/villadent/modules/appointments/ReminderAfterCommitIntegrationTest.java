package co.edu.unipamplona.villadent.modules.appointments;

import static org.assertj.core.api.Assertions.assertThat;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AppointmentOrigin;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.BookAppointmentUseCase.BookAppointmentCommand;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.BookAppointmentUseCase;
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
import co.edu.unipamplona.villadent.modules.reminders.domain.model.ReminderMessage;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ReminderSender;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.ClinicScheduleFixture;
import co.edu.unipamplona.villadent.support.MutableClock;
import co.edu.unipamplona.villadent.support.ReminderTestConfiguration;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicLong;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Proves the reminder of a booking leaves only after the booking transaction
 * committed: the sender opens its own connection, so the appointment row is
 * visible there only once the booking has been committed.
 */
@Import({TestcontainersConfiguration.class, ReminderAfterCommitIntegrationTest.SenderConfiguration.class})
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.reminders.scheduler.enabled=false"
})
@ExtendWith(ClinicOneTenantExtension.class)
class ReminderAfterCommitIntegrationTest {

    private static final LocalDate MONDAY = LocalDate.of(2026, 10, 26);

    @Autowired
    private BookAppointmentUseCase bookAppointment;

    @Autowired
    private MutableClock clock;

    @Autowired
    private CommitCheckingSender sender;

    @Autowired
    private DentistRepository dentists;

    @Autowired
    private ScheduleRepository schedules;

    @Autowired
    private ProcedureRepository procedures;

    @Autowired
    private TransactionTemplate transactions;

    @Autowired
    private ClinicRepository clinics;

    @Autowired
    private CredentialCipher cipher;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private Dentist dentist;

    private Procedure procedure;

    @BeforeEach
    void setUp() {
        TenantContext.set(TenantContext.DEFAULT_CLINIC_ID);
        clock.set(LocalDateTime.of(2026, 10, 26, 9, 0));
        sender.clear();
        clinics.saveWhatsAppCredentials(TenantContext.DEFAULT_CLINIC_ID, new WhatsAppCredentials(
                "demo-phone-number-id", "573000000000", cipher.encrypt(TenantContext.DEFAULT_CLINIC_ID, "token"),
                "recordatorio_demo", "verificacion_demo", "confirmacion_demo", "es", true));
        dentist = dentists.save(Dentist.create(
                "Dra. Camila Ortiz " + UUID.randomUUID(), "Ortodoncia", null));
        int day = MONDAY.getDayOfWeek().getValue();
        schedules.save(Schedule.create(
                dentist.id(), day, LocalTime.of(8, 0), LocalTime.of(12, 0), ClinicScheduleFixture.villadent()));
        schedules.save(Schedule.create(
                dentist.id(), day, LocalTime.of(14, 0), LocalTime.of(18, 0), ClinicScheduleFixture.villadent()));
        procedure = procedures.save(Procedure.create("Limpieza " + UUID.randomUUID(), 30));
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.update(
                "DELETE FROM credenciales_whatsapp WHERE id_clinica = ?",
                TenantContext.DEFAULT_CLINIC_ID);
        TenantContext.clear();
    }

    private void book(LocalTime time) {
        bookAppointment.book(new BookAppointmentCommand(
                "Ana María Rueda",
                "3" + ThreadLocalRandom.current().nextInt(100_000_000, 1_000_000_000),
                dentist.id(),
                procedure.id(),
                MONDAY,
                time,
                AppointmentOrigin.MANUAL,
                null));
    }

    @Test
    @DisplayName("A confirmation due at booking time leaves only after the booking commits")
    void theReminderIsSentOnlyAfterTheBookingCommits() {
        book(LocalTime.of(10, 0));

        assertThat(sender.messages()).hasSize(1);
        assertThat(sender.messages().get(0).kind()).isEqualTo(ReminderKind.CONFIRMACION);
        assertThat(sender.appointmentWasCommitted()).containsExactly(true);
    }

    @Test
    @DisplayName("A rolled back booking sends no reminder")
    void aRolledBackBookingSendsNoReminder() {
        transactions.executeWithoutResult(status -> {
            book(LocalTime.of(10, 0));
            status.setRollbackOnly();
        });

        assertThat(sender.messages()).isEmpty();
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class SenderConfiguration {

        @Bean
        @Primary
        public MutableClock testClock() {
            return new MutableClock(
                    LocalDateTime.of(2026, 10, 26, 9, 0)
                            .atZone(ReminderTestConfiguration.BOGOTA).toInstant(),
                    ZoneId.of("America/Bogota"));
        }

        @Bean
        @Primary
        public CommitCheckingSender commitCheckingSender(DataSource dataSource) {
            return new CommitCheckingSender(dataSource);
        }
    }

    /** Reads through its own connection, so it only sees committed appointments. */
    static final class CommitCheckingSender implements ReminderSender {

        private static final String VISIBLE = """
                select count(*)
                  from citas c
                  join pacientes p on p.id_paciente = c.id_paciente
                 where p.telefono = ? and c.fecha = ? and c.hora = ?
                """;

        private final DataSource dataSource;
        private final List<ReminderMessage> messages = new CopyOnWriteArrayList<>();
        private final List<Boolean> committed = new CopyOnWriteArrayList<>();
        private final AtomicLong sequence = new AtomicLong();

        CommitCheckingSender(DataSource dataSource) {
            this.dataSource = dataSource;
        }

        @Override
        public String send(ReminderMessage message) {
            committed.add(isCommitted(message));
            messages.add(message);
            return "wamid.commit." + sequence.incrementAndGet();
        }

        List<ReminderMessage> messages() {
            return List.copyOf(messages);
        }

        List<Boolean> appointmentWasCommitted() {
            return List.copyOf(committed);
        }

        void clear() {
            messages.clear();
            committed.clear();
        }

        private boolean isCommitted(ReminderMessage message) {
            try (Connection connection = dataSource.getConnection();
                    PreparedStatement statement = connection.prepareStatement(VISIBLE)) {
                statement.setString(1, message.phone());
                statement.setObject(2, message.date());
                statement.setObject(3, message.time());
                try (ResultSet rows = statement.executeQuery()) {
                    rows.next();
                    return rows.getInt(1) > 0;
                }
            } catch (SQLException failure) {
                throw new IllegalStateException("No se pudo verificar la cita", failure);
            }
        }
    }
}
