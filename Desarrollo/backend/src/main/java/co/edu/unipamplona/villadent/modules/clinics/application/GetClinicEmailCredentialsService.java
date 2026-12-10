package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.CredentialDecryptionException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicEmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.EmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicEmailCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Decrypts the SMTP mailbox of a clinic once and keeps it in memory until the
 * configuration changes. Senders ask for it on every send, so the cache keeps the cost
 * of the cipher and the query out of the delivery path.
 *
 * <p>A row marked inactive is treated as absent: it is filtered out before decryption,
 * so a mailbox the platform turned off is never decrypted, never cached and never
 * reaches a sender.
 *
 * <p>Cache entries expire after {@link #CACHE_TTL}: invalidating on save only reaches
 * the instance that served the save, so with more than one replica a rotated
 * application password would otherwise stay stale in the others until a restart. The
 * TTL bounds that window; it does not remove the need to invalidate.
 */
public class GetClinicEmailCredentialsService implements GetClinicEmailCredentialsUseCase {

    /** How long a cached credential may be served before it is read again. */
    static final Duration CACHE_TTL = Duration.ofSeconds(60);

    private final ClinicRepository clinics;
    private final CredentialCipher cipher;
    private final Clock clock;
    private final Map<Long, CachedCredentials> cache = new ConcurrentHashMap<>();

    public GetClinicEmailCredentialsService(ClinicRepository clinics, CredentialCipher cipher, Clock clock) {
        this.clinics = clinics;
        this.cipher = cipher;
        this.clock = clock;
    }

    @Override
    public Optional<ClinicEmailCredentials> forClinic(Long clinicId) {
        if (clinicId == null) {
            return Optional.empty();
        }
        CachedCredentials cached = cache.get(clinicId);
        if (cached != null && cached.isFresh(clock.instant())) {
            return Optional.of(cached.credentials());
        }
        cache.remove(clinicId);
        return clinics.findEmailCredentials(clinicId)
                .filter(EmailCredentials::active)
                .flatMap(credentials -> decryptSafely(clinicId, credentials))
                .map(credentials -> {
                    cache.put(clinicId, new CachedCredentials(credentials, clock.instant().plus(CACHE_TTL)));
                    return credentials;
                });
    }

    @Override
    public void invalidate(Long clinicId) {
        if (clinicId != null) {
            cache.remove(clinicId);
        }
    }

    private record CachedCredentials(ClinicEmailCredentials credentials, Instant expiresAt) {

        boolean isFresh(Instant now) {
            return now.isBefore(expiresAt);
        }
    }

    /**
     * A ciphertext that cannot be authenticated (it belongs to another clinic, was
     * tampered with, or no configured key can read it) is reported as "not
     * configured" instead of failing the request: the clinic has to register its
     * mailbox again, and the failure never leaks the secret of another clinic.
     */
    private Optional<ClinicEmailCredentials> decryptSafely(long clinicId, EmailCredentials stored) {
        try {
            return Optional.of(decrypt(clinicId, stored));
        } catch (CredentialDecryptionException failure) {
            return Optional.empty();
        }
    }

    private ClinicEmailCredentials decrypt(Long clinicId, EmailCredentials stored) {
        return new ClinicEmailCredentials(
                clinicId,
                stored.host(),
                stored.port(),
                stored.user(),
                cipher.decrypt(clinicId, stored.encryptedSecret()),
                stored.sender(),
                stored.senderName(),
                stored.active());
    }
}
