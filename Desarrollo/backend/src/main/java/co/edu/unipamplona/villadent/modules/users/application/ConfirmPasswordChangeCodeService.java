package co.edu.unipamplona.villadent.modules.users.application;

import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidPasswordChangeCodeException;
import co.edu.unipamplona.villadent.modules.users.domain.model.PasswordChangeCode;
import co.edu.unipamplona.villadent.modules.users.domain.model.PasswordPolicy;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.ConfirmPasswordChangeCodeUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.IssuedToken;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordChangeCodeRepository;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordUpdate;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.TokenGenerator;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import java.time.Clock;
import java.time.Instant;
import org.springframework.transaction.annotation.Transactional;

/**
 * Consumes the six-digit code and stores the new password.
 *
 * <p>A wrong code must leave its failed attempt stored even though the request is
 * rejected, so the transaction does not roll back on {@link InvalidPasswordChangeCodeException}
 * and the database can kill the code after the fifth failure. A rejected password, on
 * the other hand, changes nothing and the code remains usable.
 */
public class ConfirmPasswordChangeCodeService implements ConfirmPasswordChangeCodeUseCase {

    private static final String USER_NOT_FOUND = "No se encontró el usuario.";

    private final UserRepository users;
    private final PasswordHasher passwordHasher;
    private final PasswordUpdate passwords;
    private final PasswordChangeCodeRepository codes;
    private final TokenGenerator tokens;
    private final Clock clock;

    public ConfirmPasswordChangeCodeService(
            UserRepository users,
            PasswordHasher passwordHasher,
            PasswordUpdate passwords,
            PasswordChangeCodeRepository codes,
            TokenGenerator tokens,
            Clock clock) {
        this.users = users;
        this.passwordHasher = passwordHasher;
        this.passwords = passwords;
        this.codes = codes;
        this.tokens = tokens;
        this.clock = clock;
    }

    @Override
    @Transactional(noRollbackFor = InvalidPasswordChangeCodeException.class)
    public IssuedToken confirm(Long clinicId, Long userId, String code, String newPassword) {
        User user = users.findByClinicAndId(clinicId, userId)
                .orElseThrow(() -> new NotFoundException(USER_NOT_FOUND));
        Instant now = clock.instant();
        PasswordChangeCode active = codes.findActive(clinicId, userId, now)
                .orElseThrow(InvalidPasswordChangeCodeException::new);
        if (code == null || code.isBlank()
                || !passwordHasher.matches(code, active.codeHash())) {
            codes.registerFailedAttempt(clinicId, active.id(), now);
            throw new InvalidPasswordChangeCodeException();
        }
        PasswordPolicy.require(newPassword);
        String hash = passwordHasher.hash(newPassword);
        int version = passwords.replace(clinicId, userId, hash, user.sessionVersion())
                .orElseThrow(InvalidPasswordChangeCodeException::new);
        codes.markUsed(clinicId, active.id(), now);
        codes.invalidateActive(clinicId, userId, now);
        return tokens.issue(user.changePassword(hash, version));
    }
}
