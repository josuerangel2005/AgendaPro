package co.edu.unipamplona.villadent.modules.users.application;

import co.edu.unipamplona.villadent.modules.users.domain.error.EmailNotVerifiedException;
import co.edu.unipamplona.villadent.modules.users.domain.error.ClinicSignupPendingException;
import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidCredentialsException;
import co.edu.unipamplona.villadent.modules.users.domain.model.MfaPolicy;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.LoginUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.IssuedToken;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.MfaChallengeTokens;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.TokenGenerator;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import org.springframework.transaction.annotation.Transactional;

/**
 * First step of the login: the password.
 *
 * <p>When the account has an active second factor, or when it is mandatory for its role
 * and the switch is on, the answer is the short challenge instead of the session token.
 * The rule itself lives in {@link MfaPolicy}, so it is one place and it can be read
 * without the login in the way.
 */
public class LoginService implements LoginUseCase {

    private final UserRepository users;
    private final PasswordHasher passwordHasher;
    private final TokenGenerator tokenGenerator;
    private final MfaPolicy mfaPolicy;
    private final MfaChallengeTokens challenges;
    private final co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository
            clinics;

    public LoginService(
            UserRepository users,
            PasswordHasher passwordHasher,
            TokenGenerator tokenGenerator,
            MfaPolicy mfaPolicy,
            MfaChallengeTokens challenges,
            co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository
                    clinics) {
        this.users = users;
        this.passwordHasher = passwordHasher;
        this.tokenGenerator = tokenGenerator;
        this.mfaPolicy = mfaPolicy;
        this.challenges = challenges;
        this.clinics = clinics;
    }

    /**
     * With a clinic, the account is looked up only inside that clinic because the
     * email is unique per clinic. Without one, only platform accounts (no clinic)
     * can log in. On a Host that only fell back to the default clinic (local
     * development), a clinic miss still tries the platform accounts, so the
     * platform admin can sign in there too.
     */
    private java.util.Optional<User> resolveUser(LoginCommand command) {
        if (command.clinicId() != null) {
            java.util.Optional<User> clinicUser =
                    users.findByClinicAndEmail(command.clinicId(), command.email());
            if (clinicUser.isPresent() || command.fallbackClinicId() == null) {
                return clinicUser;
            }
        }
        return users.findByEmail(command.email());
    }

    @Override
    @Transactional
    public LoginResult login(LoginCommand command) {
        User user = resolveUser(command)
                .filter(User::isActive)
                .orElseThrow(InvalidCredentialsException::new);
        if (!passwordHasher.matches(command.password(), user.passwordHash())) {
            throw new InvalidCredentialsException();
        }
        // Only the state of the account is read here, never the mailbox of the clinic:
        // the account is born verified when its clinic cannot deliver a link, so there is
        // no second path that could lock somebody out.
        if (!user.isEmailVerified()) {
            // A clinic registered from the public site is still inactive and has its own
            // confirmation link: the way out is that link, not the staff verification.
            if (user.clinicId() != null && clinics.isPendingSignup(user.clinicId())) {
                throw new ClinicSignupPendingException();
            }
            throw new EmailNotVerifiedException();
        }
        // The second factor stops the episode here: the challenge is not a session, it
        // only says that this account proved its password a moment ago.
        if (mfaPolicy.requiresChallenge(user)) {
            return LoginResult.challenge(challenges.issue(user));
        }
        IssuedToken token = tokenGenerator.issue(user);
        users.recordSuccessfulLogin(user.clinicId(), user.id(), java.time.Instant.now());
        return new LoginResult(token.token(), token.expiresInSeconds(), user, null);
    }
}
