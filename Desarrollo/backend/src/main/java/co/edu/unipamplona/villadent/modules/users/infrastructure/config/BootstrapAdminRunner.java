package co.edu.unipamplona.villadent.modules.users.infrastructure.config;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import java.time.Clock;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionOperations;

@Component
public class BootstrapAdminRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(BootstrapAdminRunner.class);
    private static final int MINIMUM_PASSWORD_LENGTH = 12;
    private static final long DEFAULT_CLINIC_ID = 1L;

    private final BootstrapAdminSettings settings;
    private final UserRepository users;
    private final PasswordHasher passwordHasher;
    private final TransactionOperations transactions;
    private final Clock clock;

    public BootstrapAdminRunner(
            BootstrapAdminSettings settings,
            UserRepository users,
            PasswordHasher passwordHasher,
            TransactionOperations transactions,
            Clock clock) {
        this.settings = settings;
        this.users = users;
        this.passwordHasher = passwordHasher;
        this.transactions = transactions;
        this.clock = clock;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!settings.enabled()) {
            log.info("Bootstrap admin disabled; no account was created.");
            return;
        }
        // The clinic must be selected before the transaction begins: the row-level
        // security policies reject clinic rows written without a tenant, including
        // on restarts of installations that keep BOOTSTRAP_ADMIN_* configured.
        TenantContext.runWith(DEFAULT_CLINIC_ID, () -> transactions.executeWithoutResult(status -> {
            createClinicAdmin();
            createPlatformAdmin();
        }));
    }

    private void createClinicAdmin() {
        if (isBlank(settings.email()) || isBlank(settings.password())) {
            log.warn("Bootstrap admin skipped: BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD are required.");
            return;
        }
        requireStrongPassword("BOOTSTRAP_ADMIN_PASSWORD", settings.password());
        if (users.existsActiveByRole(Role.AUXILIAR)) {
            log.info("Bootstrap admin skipped: an active AUXILIAR account already exists.");
            return;
        }
        if (users.findByClinicAndEmail(DEFAULT_CLINIC_ID, settings.email()).isPresent()) {
            log.warn("Bootstrap admin skipped: a user with that email already exists; its password was not changed.");
            return;
        }
        // Exempt from the email verification rule: the bootstrap account is the only way
        // into an empty installation, so it is born verified with the moment stated here.
        User admin = User.createVerified(
                settings.name(),
                settings.email(),
                passwordHasher.hash(settings.password()),
                Set.of(Role.AUXILIAR, Role.ADMIN),
                DEFAULT_CLINIC_ID,
                clock.instant());
        users.save(admin);
        log.info("Bootstrap admin created for {}.", admin.email());
    }

    private void createPlatformAdmin() {
        if (isBlank(settings.platformEmail()) || isBlank(settings.platformPassword())) {
            log.info("Platform admin skipped: BOOTSTRAP_PLATFORM_EMAIL and BOOTSTRAP_PLATFORM_PASSWORD are not set.");
            return;
        }
        requireStrongPassword("BOOTSTRAP_PLATFORM_PASSWORD", settings.platformPassword());
        if (users.existsActiveByRole(Role.PLATAFORMA)) {
            log.info("Platform admin skipped: an active PLATAFORMA account already exists.");
            return;
        }
        if (users.findByEmail(settings.platformEmail()).isPresent()) {
            log.warn("Platform admin skipped: a user with that email already exists; its password was not changed.");
            return;
        }
        String name = isBlank(settings.platformName()) ? "Administrador de plataforma" : settings.platformName();
        // A platform account belongs to no clinic, so there is no mailbox that could verify
        // it: it is born verified, like the clinic bootstrap account above.
        User admin = User.createVerified(
                name,
                settings.platformEmail(),
                passwordHasher.hash(settings.platformPassword()),
                Role.PLATAFORMA,
                null,
                clock.instant());
        users.save(admin);
        log.info("Platform admin created for {}.", admin.email());
    }

    private void requireStrongPassword(String variable, String password) {
        if (password.length() < MINIMUM_PASSWORD_LENGTH) {
            throw new IllegalStateException(
                    variable + " must have at least " + MINIMUM_PASSWORD_LENGTH + " characters.");
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
