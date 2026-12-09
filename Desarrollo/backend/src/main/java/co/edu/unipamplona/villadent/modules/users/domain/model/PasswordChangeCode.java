package co.edu.unipamplona.villadent.modules.users.domain.model;

import java.time.Duration;
import java.time.Instant;
import java.util.Objects;

/**
 * A six-digit single-use code that lets a signed-in account change its own password.
 *
 * <p>Only the BCrypt hash of the code is kept here; the code itself only travels in the
 * mail. The code dies after {@link #VALIDITY} or after {@link #MAX_ATTEMPTS} wrong
 * confirmations, whichever comes first, and a new code marks the previous one as used.
 */
public final class PasswordChangeCode {

    /** A code lives ten minutes: long enough to read the mail, short enough to stay safe. */
    public static final Duration VALIDITY = Duration.ofMinutes(10);

    /** The fifth wrong confirmation kills the code; a new one has to be requested. */
    public static final int MAX_ATTEMPTS = 5;

    private final Long id;
    private final Long userId;
    private final String codeHash;
    private final int attempts;
    private final Instant expiresAt;
    private final Instant usedAt;
    private final Instant createdAt;

    public PasswordChangeCode(
            Long id,
            Long userId,
            String codeHash,
            int attempts,
            Instant expiresAt,
            Instant usedAt,
            Instant createdAt) {
        this.id = id;
        this.userId = Objects.requireNonNull(userId, "userId is required");
        this.codeHash = requireHash(codeHash);
        if (attempts < 0) {
            throw new IllegalArgumentException("Los intentos del código no pueden ser negativos.");
        }
        this.attempts = attempts;
        this.expiresAt = Objects.requireNonNull(expiresAt, "expiresAt is required");
        this.usedAt = usedAt;
        this.createdAt = Objects.requireNonNull(createdAt, "createdAt is required");
    }

    /**
     * A fresh code for the account.
     *
     * @param codeHash BCrypt hash of the six-digit code that goes in the mail
     * @param userId   account that the code lets change its password
     * @param issuedAt moment the code was created, always from the injected clock
     */
    public static PasswordChangeCode issue(String codeHash, Long userId, Instant issuedAt) {
        Objects.requireNonNull(issuedAt, "issuedAt is required");
        return new PasswordChangeCode(
                null, userId, codeHash, 0, issuedAt.plus(VALIDITY), null, issuedAt);
    }

    /** The same code after one more wrong confirmation. */
    public PasswordChangeCode withAttempts(int newAttempts) {
        return new PasswordChangeCode(
                id, userId, codeHash, newAttempts, expiresAt, usedAt, createdAt);
    }

    /** The same code marked as used at {@code now}. */
    public PasswordChangeCode markUsed(Instant now) {
        return new PasswordChangeCode(
                id, userId, codeHash, attempts, expiresAt, Objects.requireNonNull(now), createdAt);
    }

    public boolean isExpired(Instant now) {
        return !expiresAt.isAfter(now);
    }

    public boolean isUsed() {
        return usedAt != null;
    }

    /** Still usable: not used, not expired and under the failure ceiling. */
    public boolean isActive(Instant now) {
        return !isUsed() && !isExpired(now) && attempts < MAX_ATTEMPTS;
    }

    private static String requireHash(String codeHash) {
        if (codeHash == null || codeHash.isBlank()) {
            throw new IllegalArgumentException("El hash del código de cambio de contraseña es obligatorio.");
        }
        return codeHash;
    }

    public Long id() {
        return id;
    }

    public Long userId() {
        return userId;
    }

    public String codeHash() {
        return codeHash;
    }

    public int attempts() {
        return attempts;
    }

    public Instant expiresAt() {
        return expiresAt;
    }

    public Instant usedAt() {
        return usedAt;
    }

    public Instant createdAt() {
        return createdAt;
    }
}
