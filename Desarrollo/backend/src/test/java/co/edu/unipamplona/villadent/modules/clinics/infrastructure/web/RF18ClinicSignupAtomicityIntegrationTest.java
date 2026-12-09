package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.application.ConfirmClinicSignupService;
import co.edu.unipamplona.villadent.modules.clinics.application.SignupClinicService;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ProvisionClinicUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SignupClinicUseCase.SignupCommand;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicSignupRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicSignupSender;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformTransaction;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.transaction.PlatformTransactionAdapter;
import co.edu.unipamplona.villadent.modules.users.EmailVerificationTestConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.AfterCommitExecutor;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.EmailVerificationSecrets;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * CP-RF18-01 / CP-RF18-02: the signup writes the clinic, the administrator and the
 * confirmation link as a single unit of work, and the confirmation spends the link and
 * activates the clinic in the same unit, so a partial failure leaves no orphan rows and
 * does not burn the token.
 */
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.reminders.scheduler.enabled=false",
        "app.email.platform.user=plataforma@agendapro.test",
        "app.email.platform.password=secreto-de-aplicacion",
        "app.email.platform.sender=no-reply@agendapro.co",
        "app.email.platform.sender-name=AgendaPro"
})
@Import({TestcontainersConfiguration.class, EmailVerificationTestConfiguration.class})
class RF18ClinicSignupAtomicityIntegrationTest {

    private static final String PASSWORD = "clave-segura";

    @Autowired
    private ProvisionClinicUseCase provision;

    @Autowired
    private ClinicSignupRepository realSignups;

    @Autowired
    private EmailVerificationSecrets secrets;

    @Autowired
    private Clock clock;

    @Autowired
    private JdbcTemplate db;

    @Autowired
    @Qualifier("platformDataSource")
    private DataSource platformDataSource;

    private PlatformTransaction transactions;

    private final ClinicSignupSender noopSender =
            (clinicId, recipientEmail, adminName, clinicName, slug, rawToken) -> {
            };

    private final AfterCommitExecutor afterCommit = Runnable::run;

    @BeforeEach
    void setUp() {
        transactions = new PlatformTransactionAdapter(
                new TransactionTemplate(new DataSourceTransactionManager(platformDataSource)));
    }

    @Test
    @DisplayName("CP-RF18-01: si falla el guardado del token no queda ni la clínica ni el administrador")
    void failingTokenSaveLeavesNoClinicOrUser() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String slug = "clinic-" + suffix;
        String email = "admin-" + suffix + "@agendapro.test";

        ClinicSignupRepository failing = new DelegatingRepository(realSignups) {
            @Override
            public void saveToken(
                    long clinicId, long userId, String tokenHash, Instant expiresAt, Instant createdAt) {
                throw new IllegalStateException("saveToken deliberately fails");
            }
        };

        SignupClinicService service = new SignupClinicService(
                provision, failing, secrets, noopSender, afterCommit, clock, transactions);

        assertThatThrownBy(() -> service.signup(
                        new SignupCommand("Clínica Atómica", slug, "Ana Admin", email, PASSWORD, null)))
                .isInstanceOf(IllegalStateException.class);

        assertThat(count("select count(*) from clinicas where slug = ?", slug)).isZero();
        assertThat(count("select count(*) from usuarios where lower(correo) = lower(?)", email))
                .isZero();
    }

    @Test
    @DisplayName("CP-RF18-02: si falla la activación el enlace sigue sirviendo")
    void failingActivationDoesNotSpendTheToken() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String slug = "clinic-" + suffix;
        String email = "admin-" + suffix + "@agendapro.test";

        RecordingSecrets recorder = new RecordingSecrets(secrets);
        SignupClinicService signupService = new SignupClinicService(
                provision, realSignups, recorder, noopSender, afterCommit, clock, transactions);
        signupService.signup(
                new SignupCommand("Clínica Atómica", slug, "Ana Admin", email, PASSWORD, null));

        String rawToken = recorder.lastToken();
        assertThat(rawToken).isNotBlank();
        String tokenHash = secrets.hash(rawToken);

        ClinicSignupRepository failing = new DelegatingRepository(realSignups) {
            @Override
            public Optional<String> confirm(long clinicId, long userId, Instant now) {
                throw new IllegalStateException("confirm deliberately fails");
            }
        };

        ConfirmClinicSignupService failingConfirm =
                new ConfirmClinicSignupService(failing, recorder, clock, transactions);
        assertThatThrownBy(() -> failingConfirm.confirm(rawToken))
                .isInstanceOf(IllegalStateException.class);

        assertThat(count(
                        "select count(*) from tokens_registro_clinica"
                                + " where hash_token = ? and usado_en is null",
                        tokenHash))
                .isEqualTo(1);

        ConfirmClinicSignupService retry =
                new ConfirmClinicSignupService(realSignups, recorder, clock, transactions);
        assertThat(retry.confirm(rawToken)).isEqualTo(slug);

        assertThat(count("select count(*) from clinicas where slug = ? and activa = true"
                + " and confirmada_en is not null", slug)).isEqualTo(1);
        assertThat(count("select count(*) from usuarios where lower(correo) = lower(?)"
                + " and correo_verificado_en is not null", email)).isEqualTo(1);
    }

    private long count(String sql, Object arg) {
        Long value = db.queryForObject(sql, Long.class, arg);
        return value == null ? 0L : value;
    }

    /** Delegates every call to the real adapter, so a test can override a single step. */
    private static class DelegatingRepository implements ClinicSignupRepository {

        private final ClinicSignupRepository delegate;

        DelegatingRepository(ClinicSignupRepository delegate) {
            this.delegate = delegate;
        }

        @Override
        public boolean slugTaken(String slug) {
            return delegate.slugTaken(slug);
        }

        @Override
        public boolean emailTaken(String email) {
            return delegate.emailTaken(email);
        }

        @Override
        public Optional<PendingSignup> findPendingByEmail(String email) {
            return delegate.findPendingByEmail(email);
        }

        @Override
        public Optional<Long> adminUserId(long clinicId, String email) {
            return delegate.adminUserId(clinicId, email);
        }

        @Override
        public void saveToken(
                long clinicId, long userId, String tokenHash, Instant expiresAt, Instant createdAt) {
            delegate.saveToken(clinicId, userId, tokenHash, expiresAt, createdAt);
        }

        @Override
        public Optional<Reference> consume(String tokenHash, Instant now) {
            return delegate.consume(tokenHash, now);
        }

        @Override
        public void invalidateActive(long clinicId, long userId, Instant now) {
            delegate.invalidateActive(clinicId, userId, now);
        }

        @Override
        public long countCreatedSince(long clinicId, long userId, Instant since) {
            return delegate.countCreatedSince(clinicId, userId, since);
        }

        @Override
        public Optional<String> confirm(long clinicId, long userId, Instant now) {
            return delegate.confirm(clinicId, userId, now);
        }
    }

    /** Delegates to the real secrets and remembers the last raw token it handed out. */
    private static class RecordingSecrets implements EmailVerificationSecrets {

        private final EmailVerificationSecrets delegate;
        private String lastToken;

        RecordingSecrets(EmailVerificationSecrets delegate) {
            this.delegate = delegate;
        }

        @Override
        public String newToken() {
            lastToken = delegate.newToken();
            return lastToken;
        }

        @Override
        public String hash(String token) {
            return delegate.hash(token);
        }

        String lastToken() {
            return lastToken;
        }
    }
}
