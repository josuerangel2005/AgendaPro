package co.edu.unipamplona.villadent.modules.users.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidCredentialsException;
import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidMfaChallengeException;
import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidMfaCodeException;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.LoginUseCase.LoginResult;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.VerifyMfaLoginUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.IssuedToken;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.MfaChallengeTokens;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.MfaStore;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.RecoveryCodeFactory;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.TokenGenerator;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.TotpAuthenticator;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.OptionalLong;
import org.springframework.transaction.annotation.Transactional;

/**
 * Second step of the login: the challenge of the password step plus the code of the
 * authenticator app — or one of the ten recovery codes, for a phone that is lost.
 *
 * <p>The step of the code is claimed in the database before the session is issued, so a
 * code observed by a third party is worth nothing even if it arrives twice inside its
 * thirty second window. A recovery code is consumed the same way.
 */
public class MfaChallengeService implements VerifyMfaLoginUseCase {

    private final UserRepository users;
    private final MfaChallengeTokens challenges;
    private final MfaStore store;
    private final TotpAuthenticator totp;
    private final RecoveryCodeFactory recoveryCodes;
    private final CredentialCipher cipher;
    private final TokenGenerator tokenGenerator;
    private final Clock clock;

    public MfaChallengeService(
            UserRepository users,
            MfaChallengeTokens challenges,
            MfaStore store,
            TotpAuthenticator totp,
            RecoveryCodeFactory recoveryCodes,
            CredentialCipher cipher,
            TokenGenerator tokenGenerator,
            Clock clock) {
        this.users = users;
        this.challenges = challenges;
        this.store = store;
        this.totp = totp;
        this.recoveryCodes = recoveryCodes;
        this.cipher = cipher;
        this.tokenGenerator = tokenGenerator;
        this.clock = clock;
    }

    @Override
    @Transactional
    public LoginResult verify(String challenge, String code) {
        MfaChallengeTokens.MfaChallengeIdentity identity = challenges.read(challenge);
        User user = users.findByClinicAndId(identity.clinicId(), identity.userId())
                .orElseThrow(InvalidMfaChallengeException::new);
        if (!user.isActive()) {
            throw new InvalidCredentialsException();
        }
        // The factor could have been removed between the password step and this one.
        if (!user.isMfaActive()) {
            throw new InvalidMfaCodeException();
        }
        Instant now = clock.instant();
        boolean accepted = acceptsTotp(user, code, now) || acceptsRecoveryCode(user, code, now);
        if (!accepted) {
            throw new InvalidMfaCodeException();
        }
        IssuedToken token = tokenGenerator.issue(user);
        users.recordSuccessfulLogin(user.clinicId(), user.id(), now);
        return new LoginResult(token.token(), token.expiresInSeconds(), user, null);
    }

    private boolean acceptsTotp(User user, String code, Instant now) {
        long lastStep = user.mfaLastStep() == null ? Long.MIN_VALUE : user.mfaLastStep();
        OptionalLong step = totp.match(
                cipher.decrypt(CredentialCipher.bindingId(user.clinicId()), user.mfaSecretCiphertext()),
                code, now, lastStep);
        return step.isPresent() && store.claimStep(user.clinicId(), user.id(), step.getAsLong());
    }

    private boolean acceptsRecoveryCode(User user, String code, Instant now) {
        return store.consumeRecoveryCode(user.clinicId(), user.id(), recoveryCodes.hash(code), now);
    }
}
