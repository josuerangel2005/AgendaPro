package co.edu.unipamplona.villadent.modules.clinics.infrastructure.scheduling;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PurgeExpiredSignupUseCase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * RF18: runs once a day and deletes every public signup that stayed unconfirmed beyond the
 * retention period, freeing its slug and administrator email. The job is enabled by default
 * and disabled only when {@code app.signup.expiry.scheduler.enabled} is {@code false}, which
 * the test profile sets so tests drive the use case directly.
 */
@Component
@ConditionalOnProperty(
        name = "app.signup.expiry.scheduler.enabled",
        havingValue = "true",
        matchIfMissing = true)
public class SignupExpiryScheduler {

    private static final Logger log = LoggerFactory.getLogger(SignupExpiryScheduler.class);

    private final PurgeExpiredSignupUseCase purgeExpiredSignup;

    public SignupExpiryScheduler(PurgeExpiredSignupUseCase purgeExpiredSignup) {
        this.purgeExpiredSignup = purgeExpiredSignup;
    }

    @Scheduled(cron = "${app.signup.expiry.cron:0 0 3 * * *}", zone = "America/Bogota")
    public void run() {
        try {
            int purged = purgeExpiredSignup.purgeExpired();
            if (purged > 0) {
                log.info("Deleted {} expired unconfirmed signups", purged);
            }
        } catch (RuntimeException exception) {
            log.warn("Signup expiry job failed", exception);
        }
    }
}
