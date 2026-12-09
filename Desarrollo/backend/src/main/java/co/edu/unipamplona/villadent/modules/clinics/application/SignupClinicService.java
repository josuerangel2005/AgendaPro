package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.SignupEmailInvalidException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SignupEmailTakenException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SignupSlugInvalidException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SignupSlugTakenException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.SignupRules;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ProvisionClinicUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ProvisionClinicUseCase.ProvisionClinicCommand;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ProvisionClinicUseCase.ProvisionClinicResult;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SignupClinicUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicSignupRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicSignupSender;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformTransaction;
import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidUserDataException;
import co.edu.unipamplona.villadent.modules.users.domain.model.PasswordPolicy;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.AfterCommitExecutor;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.EmailVerificationSecrets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Set;

/**
 * Registers a clinic from the public site.
 *
 * <p>It reuses the platform provisioning (clinic, defaults, schedule, first account) and
 * leaves the clinic inactive until the administrator confirms the address: the creation
 * and the confirmation link are one request, and the link is written under the new clinic
 * and sent after the commit.
 *
 * <p>The hidden {@code website} field is a honeypot: a filled one answers exactly like a
 * real signup and creates nothing.
 */
public class SignupClinicService implements SignupClinicUseCase {

    static final Duration VALIDITY = Duration.ofHours(24);

    private static final int CLINIC_NAME_MAX = 150;
    private static final int SHORT_NAME_MAX = 60;
    private static final int ADMIN_NAME_MAX = 255;
    private static final int EMAIL_MAX = 255;
    private static final String DEFAULT_PREFIX = "VD";

    private final ProvisionClinicUseCase provision;
    private final ClinicSignupRepository signups;
    private final EmailVerificationSecrets secrets;
    private final ClinicSignupSender sender;
    private final AfterCommitExecutor afterCommit;
    private final Clock clock;
    private final PlatformTransaction transactions;

    public SignupClinicService(
            ProvisionClinicUseCase provision,
            ClinicSignupRepository signups,
            EmailVerificationSecrets secrets,
            ClinicSignupSender sender,
            AfterCommitExecutor afterCommit,
            Clock clock,
            PlatformTransaction transactions) {
        this.provision = provision;
        this.signups = signups;
        this.secrets = secrets;
        this.sender = sender;
        this.afterCommit = afterCommit;
        this.clock = clock;
        this.transactions = transactions;
    }

    @Override
    public SignupResult signup(SignupCommand command) {
        String email = SignupRules.normalizeEmail(command.email());
        if (command.website() != null && !command.website().isBlank()) {
            // Honeypot: a bot filled the hidden field. Same answer, nothing created.
            return new SignupResult(email);
        }
        String slug = requireAvailableSlug(command.slug());
        requireEmail(email);
        String clinicName = requireText(
                command.clinicName(), "El nombre de la clínica es obligatorio.", CLINIC_NAME_MAX);
        String adminName = requireText(
                command.adminName(), "El nombre del administrador es obligatorio.", ADMIN_NAME_MAX);
        PasswordPolicy.require(command.password());
        if (signups.emailTaken(email)) {
            throw new SignupEmailTakenException();
        }

        // One unit of work on the platform pool: the clinic, its administrator and the
        // confirmation link commit together, so a failed token save leaves no orphan rows.
        transactions.executeWithoutResult(() -> {
            ProvisionClinicResult created = provision.provision(new ProvisionClinicCommand(
                    slug,
                    clinicName,
                    shortNameOf(clinicName),
                    prefixOf(slug),
                    adminName,
                    email,
                    command.password(),
                    null,
                    Set.of(Role.ADMIN),
                    false,
                    true,
                    ClinicPlan.GRATIS));
            Long clinicId = created.clinic().id();
            Long userId = signups.adminUserId(clinicId, email)
                    .orElseThrow(() -> new IllegalStateException(
                            "El administrador recién creado no se encontró."));
            String rawToken = secrets.newToken();
            Instant now = clock.instant();
            signups.saveToken(clinicId, userId, secrets.hash(rawToken), now.plus(VALIDITY), now);
            afterCommit.execute(() -> sender.sendConfirmation(
                    clinicId, email, adminName, clinicName, slug, rawToken));
        });
        return new SignupResult(email);
    }

    private String requireAvailableSlug(String slug) {
        String normalized = SignupRules.normalizeSlug(slug);
        if (!SignupRules.isValidSlug(normalized)) {
            throw new SignupSlugInvalidException();
        }
        if (SignupRules.isReservedSlug(normalized) || signups.slugTaken(normalized)) {
            throw new SignupSlugTakenException();
        }
        return normalized;
    }

    private void requireEmail(String email) {
        if (!SignupRules.isValidEmail(email) || email.length() > EMAIL_MAX) {
            throw new SignupEmailInvalidException();
        }
    }

    private String requireText(String value, String message, int maxLength) {
        if (value == null || value.isBlank()) {
            throw new InvalidUserDataException(message);
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw new InvalidUserDataException(message);
        }
        return trimmed;
    }

    private String shortNameOf(String clinicName) {
        return clinicName.length() > SHORT_NAME_MAX
                ? clinicName.substring(0, SHORT_NAME_MAX)
                : clinicName;
    }

    /**
     * The appointment prefix is not asked in the public form: it is derived from the slug,
     * with the historical default when the slug has no letters.
     */
    private String prefixOf(String slug) {
        String letters = slug.replaceAll("[^a-z0-9]", "").toUpperCase(Locale.ROOT);
        if (letters.isEmpty()) {
            return DEFAULT_PREFIX;
        }
        return letters.length() == 1 ? letters + "D" : letters.substring(0, 2);
    }
}
