package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.SignupRules;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ResendClinicSignupUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicSignupRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicSignupSender;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.AfterCommitExecutor;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.EmailVerificationSecrets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.springframework.transaction.annotation.Transactional;

/**
 * Issues a fresh confirmation link for a signup that is still waiting.
 *
 * <p>It answers the same when the address has no pending signup, so the call never reveals
 * which clinics are waiting. At most three mails leave for one account per hour, and a new
 * link invalidates the previous ones.
 */
public class ResendClinicSignupService implements ResendClinicSignupUseCase {

    private static final Duration WINDOW = Duration.ofHours(1);
    private static final int MAILS_PER_WINDOW = 3;

    private final ClinicSignupRepository signups;
    private final EmailVerificationSecrets secrets;
    private final ClinicSignupSender sender;
    private final AfterCommitExecutor afterCommit;
    private final Clock clock;

    public ResendClinicSignupService(
            ClinicSignupRepository signups,
            EmailVerificationSecrets secrets,
            ClinicSignupSender sender,
            AfterCommitExecutor afterCommit,
            Clock clock) {
        this.signups = signups;
        this.secrets = secrets;
        this.sender = sender;
        this.afterCommit = afterCommit;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void resend(String email) {
        String normalized = SignupRules.normalizeEmail(email);
        if (normalized.isBlank()) {
            return;
        }
        ClinicSignupRepository.PendingSignup pending = signups.findPendingByEmail(normalized)
                .orElse(null);
        if (pending == null) {
            return;
        }
        Instant now = clock.instant();
        if (signups.countCreatedSince(
                pending.clinicId(), pending.userId(), now.minus(WINDOW)) >= MAILS_PER_WINDOW) {
            return;
        }
        signups.invalidateActive(pending.clinicId(), pending.userId(), now);
        String rawToken = secrets.newToken();
        signups.saveToken(
                pending.clinicId(), pending.userId(), secrets.hash(rawToken),
                now.plus(SignupClinicService.VALIDITY), now);
        afterCommit.execute(() -> sender.sendConfirmation(
                pending.clinicId(), pending.email(), pending.name(), pending.clinicName(),
                pending.slug(), rawToken));
    }
}
