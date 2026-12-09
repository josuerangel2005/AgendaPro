package co.edu.unipamplona.villadent.modules.users.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.users.domain.model.PasswordChangeCode;
import java.time.Instant;
import java.util.Optional;

/**
 * Stores the email codes that let a signed-in account change its own password. A null
 * {@code clinicId} is the platform account, which lives outside every clinic.
 */
public interface PasswordChangeCodeRepository {

    PasswordChangeCode save(Long clinicId, PasswordChangeCode code);

    /** The newest still-usable code of the account, if any. */
    Optional<PasswordChangeCode> findActive(Long clinicId, Long userId, Instant now);

    /** Counts one wrong confirmation; after the fifth the code is no longer active. */
    void registerFailedAttempt(Long clinicId, Long codeId, Instant now);

    /** Marks one code as used, so a second confirmation cannot spend it again. */
    void markUsed(Long clinicId, Long codeId, Instant now);

    /** Marks every still-usable code of the account as used before a new one is issued. */
    void invalidateActive(Long clinicId, Long userId, Instant now);

    /** How many codes were issued for the account since {@code since}, for the send limit. */
    long countCreatedSince(Long clinicId, Long userId, Instant since);
}
