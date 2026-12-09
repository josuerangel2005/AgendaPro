package co.edu.unipamplona.villadent.modules.users.application;

import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidCurrentPasswordException;
import co.edu.unipamplona.villadent.modules.users.domain.error.PasswordChangeCodeRateLimitedException;
import co.edu.unipamplona.villadent.modules.users.domain.model.PasswordChangeCode;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.RequestPasswordChangeCodeUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordChangeCodeRepository;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordChangeCodeSender;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import org.springframework.transaction.annotation.Transactional;

/**
 * Issues the six-digit code of the email-code flow.
 *
 * <p>The current password is asked for, so a borrowed session alone cannot take the
 * account away from its owner. At most five codes leave for one account per hour, a new
 * code invalidates the previous one, and only the BCrypt hash is stored.
 *
 * <p>The mail leaves inside the transaction, not after the commit: a mailbox failure has
 * to roll the new code back, so no code is left stored without ever reaching the account.
 */
public class RequestPasswordChangeCodeService implements RequestPasswordChangeCodeUseCase {

    private static final String USER_NOT_FOUND = "No se encontró el usuario.";
    private static final Duration WINDOW = Duration.ofHours(1);
    private static final int CODES_PER_WINDOW = 5;
    private static final int CODE_BOUND = 1_000_000;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final PasswordHasher passwordHasher;
    private final PasswordChangeCodeRepository codes;
    private final PasswordChangeCodeSender sender;
    private final Clock clock;

    public RequestPasswordChangeCodeService(
            UserRepository users,
            PasswordHasher passwordHasher,
            PasswordChangeCodeRepository codes,
            PasswordChangeCodeSender sender,
            Clock clock) {
        this.users = users;
        this.passwordHasher = passwordHasher;
        this.codes = codes;
        this.sender = sender;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void request(Long clinicId, Long userId, String currentPassword) {
        User user = users.findByClinicAndId(clinicId, userId)
                .orElseThrow(() -> new NotFoundException(USER_NOT_FOUND));
        if (currentPassword == null || currentPassword.isBlank()
                || !passwordHasher.matches(currentPassword, user.passwordHash())) {
            throw new InvalidCurrentPasswordException();
        }
        Instant now = clock.instant();
        if (codes.countCreatedSince(clinicId, userId, now.minus(WINDOW)) >= CODES_PER_WINDOW) {
            throw new PasswordChangeCodeRateLimitedException();
        }
        codes.invalidateActive(clinicId, userId, now);
        String rawCode = newCode();
        codes.save(clinicId, PasswordChangeCode.issue(passwordHasher.hash(rawCode), userId, now));
        sender.sendCode(user, rawCode);
    }

    /** A uniform six-digit code, from 000000 to 999999. */
    static String newCode() {
        return String.format(Locale.ROOT, "%06d", RANDOM.nextInt(CODE_BOUND));
    }
}
