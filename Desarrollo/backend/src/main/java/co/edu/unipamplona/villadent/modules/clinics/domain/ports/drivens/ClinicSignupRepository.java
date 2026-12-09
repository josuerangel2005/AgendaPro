package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

import java.time.Instant;
import java.util.Optional;

/**
 * The persistence of the public clinic signup. Everything runs through the platform pool:
 * the clinic is still inactive and the request has no tenant yet.
 */
public interface ClinicSignupRepository {

    boolean slugTaken(String slug);

    boolean emailTaken(String email);

    /** The signup that is still waiting for its confirmation, found by its address. */
    Optional<PendingSignup> findPendingByEmail(String email);

    /** The account of one clinic with that address, used right after provisioning it. */
    Optional<Long> adminUserId(long clinicId, String email);

    void saveToken(
            long clinicId, long userId, String tokenHash, Instant expiresAt, Instant createdAt);

    /** Marks the token used when it exists, is unused and is not expired. */
    Optional<Reference> consume(String tokenHash, Instant now);

    void invalidateActive(long clinicId, long userId, Instant now);

    long countCreatedSince(long clinicId, long userId, Instant since);

    /**
     * Confirms the administrator and activates the clinic in one transaction. Returns the
     * slug only when both rows changed, so a second click changes nothing.
     */
    Optional<String> confirm(long clinicId, long userId, Instant now);

    record Reference(long clinicId, long userId) {
    }

    record PendingSignup(
            long clinicId,
            long userId,
            String name,
            String email,
            String slug,
            String clinicName) {
    }
}
