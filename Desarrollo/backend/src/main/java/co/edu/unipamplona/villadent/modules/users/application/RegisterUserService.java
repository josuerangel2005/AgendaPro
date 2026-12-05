package co.edu.unipamplona.villadent.modules.users.application;

import co.edu.unipamplona.villadent.modules.users.domain.error.EmailAlreadyExistsException;
import co.edu.unipamplona.villadent.modules.users.domain.error.PlatformRoleNotAssignableException;
import co.edu.unipamplona.villadent.modules.users.domain.model.EmailVerificationPolicy;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.RegisterUserUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.SendEmailVerificationUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.UserSummary;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import java.time.Instant;
import java.util.Optional;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates a staff account. It is the single place where the email verification rule is
 * applied: the {@link EmailVerificationPolicy} decides, the factory states the answer, and
 * a pending account gets its confirmation link.
 */
public class RegisterUserService implements RegisterUserUseCase {

    private final UserRepository users;
    private final PasswordHasher passwordHasher;
    private final EmailVerificationPolicy verificationPolicy;
    private final SendEmailVerificationUseCase verificationLink;

    public RegisterUserService(
            UserRepository users,
            PasswordHasher passwordHasher,
            EmailVerificationPolicy verificationPolicy,
            SendEmailVerificationUseCase verificationLink) {
        this.users = users;
        this.passwordHasher = passwordHasher;
        this.verificationPolicy = verificationPolicy;
        this.verificationLink = verificationLink;
    }

    @Override
    @Transactional
    public UserSummary register(RegisterUserCommand command) {
        // Platform accounts are provisioned only by the bootstrap (and later by
        // platform-only endpoints); a clinic endpoint must never grant them.
        // Enforced here, not only in the request DTO, so every caller is covered.
        if (command.roles() == null || command.roles().contains(Role.PLATAFORMA)) {
            throw new PlatformRoleNotAssignableException();
        }
        String email = User.normalizeEmail(command.email());
        if (users.existsByClinicAndEmail(email)) {
            throw new EmailAlreadyExistsException();
        }
        String passwordHash = passwordHasher.hash(command.password());
        Optional<Instant> verifiedAt = verificationPolicy.emailVerifiedAtForNewAccount();
        User user = verifiedAt
                .map(moment -> User.createVerified(
                        command.name(), email, passwordHash, command.roles(), null, moment))
                .orElseGet(() -> User.createPending(
                        command.name(), email, passwordHash, command.roles(), null));
        User saved = users.save(user);
        if (verifiedAt.isEmpty()) {
            verificationLink.sendTo(saved);
        }
        return toSummary(saved);
    }

    static UserSummary toSummary(User user) {
        return new UserSummary(
                user.id(), user.name(), user.email(), user.roles(), user.isActive(),
                user.isEmailVerified());
    }
}
