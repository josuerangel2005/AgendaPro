package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PurgeExpiredSignupUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * RF18: deletes every public signup that stayed unconfirmed beyond the retention period.
 *
 * <p>The clinic, its administrator, its signup token and every row the signup created are
 * removed in a hard delete, so the slug and the administrator email become available
 * again. A confirmed clinic is never selected, and a clinic confirmed between the
 * selection and its deletion is skipped by the repository guard. Each clinic is removed in
 * its own transaction: a failure is logged with the clinic id (never with personal data)
 * and the rest keep going.
 */
public class PurgeExpiredSignupService implements PurgeExpiredSignupUseCase {

    private static final System.Logger log =
            System.getLogger(PurgeExpiredSignupService.class.getName());

    private final PlatformClinicRepository clinics;
    private final Clock clock;
    private final Duration retention;

    public PurgeExpiredSignupService(
            PlatformClinicRepository clinics, Clock clock, Duration retention) {
        this.clinics = clinics;
        this.clock = clock;
        this.retention = retention;
    }

    @Override
    public int purgeExpired() {
        Instant cutoff = clock.instant().minus(retention);
        List<Long> clinicIds = clinics.findExpiredPendingSignupIds(cutoff);
        int purged = 0;
        for (Long clinicId : clinicIds) {
            try {
                if (clinics.purgePendingSignup(clinicId)) {
                    purged++;
                }
            } catch (RuntimeException exception) {
                log.log(System.Logger.Level.WARNING,
                        "Signup expiry could not delete clinic " + clinicId, exception);
            }
        }
        return purged;
    }
}
