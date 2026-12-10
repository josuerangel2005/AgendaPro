package co.edu.unipamplona.villadent.modules.users.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidMfaCodeException;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.ActivateMfaUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.DeactivateMfaUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.EnrollMfaUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.MfaStore;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.RecoveryCodeFactory;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.TotpAuthenticator;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.shared.error.ConflictException;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;

/**
 * The second factor of the signed-in account: configure it, activate it with a proven
 * code and remove it.
 *
 * <p>Three invariants of the data model live here: the shared secret is stored
 * <b>encrypted</b> with the credential key (the column never holds it in clear text), the
 * ten recovery codes are stored only as their SHA-256 hash and are shown once in the
 * answer of the enrollment, and a step of the authenticator app is accepted once (the
 * claim is a conditional update in {@link MfaStore}).
 */
public class MfaEnrollmentService implements EnrollMfaUseCase, ActivateMfaUseCase, DeactivateMfaUseCase {

    public static final String MFA_ALREADY_ACTIVE = "MFA_ALREADY_ACTIVE";
    public static final String MFA_ALREADY_ACTIVE_DETAIL =
            "El segundo factor ya está activo. Desactívalo antes de configurarlo de nuevo.";
    public static final String MFA_NOT_ENROLLED = "MFA_NOT_ENROLLED";
    public static final String MFA_NOT_ENROLLED_DETAIL =
            "Primero debes iniciar la configuración del segundo factor.";
    public static final String MFA_NOT_ACTIVE = "MFA_NOT_ACTIVE";
    public static final String MFA_NOT_ACTIVE_DETAIL = "El segundo factor no está activo.";
    private static final String USER_NOT_FOUND = "No se encontró el usuario.";

    private final UserRepository users;
    private final MfaStore store;
    private final TotpAuthenticator totp;
    private final RecoveryCodeFactory recoveryCodes;
    private final CredentialCipher cipher;
    private final Clock clock;

    public MfaEnrollmentService(
            UserRepository users,
            MfaStore store,
            TotpAuthenticator totp,
            RecoveryCodeFactory recoveryCodes,
            CredentialCipher cipher,
            Clock clock) {
        this.users = users;
        this.store = store;
        this.totp = totp;
        this.recoveryCodes = recoveryCodes;
        this.cipher = cipher;
        this.clock = clock;
    }

    /**
     * Configures the factor without activating it: the secret is stored encrypted and
     * the ten recovery codes are issued. Repeating the call replaces both, so a screen
     * abandoned halfway never leaves two valid sets of codes.
     */
    @Override
    @Transactional
    public Enrollment enroll(Long clinicId, Long userId) {
        User user = load(clinicId, userId);
        if (user.isMfaActive()) {
            throw new ConflictException(MFA_ALREADY_ACTIVE, MFA_ALREADY_ACTIVE_DETAIL);
        }
        Instant now = clock.instant();
        String secret = totp.newSecret();
        store.stageSecret(clinicId, user.id(), cipher.encrypt(CredentialCipher.bindingId(clinicId), secret));
        List<String> codes = recoveryCodes.newCodes();
        store.saveRecoveryCodes(
                clinicId, user.id(), codes.stream().map(recoveryCodes::hash).toList(), now);
        return new Enrollment(secret, totp.otpauthUrl(secret, user.email()), codes);
    }

    @Override
    @Transactional
    public void activate(Long clinicId, Long userId, String code) {
        User user = load(clinicId, userId);
        if (user.isMfaActive()) {
            throw new ConflictException(MFA_ALREADY_ACTIVE, MFA_ALREADY_ACTIVE_DETAIL);
        }
        if (!user.hasMfaSecret()) {
            throw new ConflictException(MFA_NOT_ENROLLED, MFA_NOT_ENROLLED_DETAIL);
        }
        Instant now = clock.instant();
        if (!matchesTotp(user, code, now)) {
            // Nothing is activated: a factor that was never proven would lock its owner
            // out on the next login.
            throw InvalidMfaCodeException.confirmation();
        }
        store.activate(clinicId, user.id(), now);
    }

    @Override
    @Transactional
    public void deactivate(Long clinicId, Long userId, String code) {
        User user = load(clinicId, userId);
        if (!user.isMfaActive()) {
            throw new ConflictException(MFA_NOT_ACTIVE, MFA_NOT_ACTIVE_DETAIL);
        }
        Instant now = clock.instant();
        boolean accepted = matchesTotp(user, code, now)
                || store.consumeRecoveryCode(clinicId, user.id(), recoveryCodes.hash(code), now);
        if (!accepted) {
            throw InvalidMfaCodeException.confirmation();
        }
        store.reset(clinicId, user.id());
    }

    /**
     * A code of the app, inside an authenticated session.
     *
     * <p>It does not claim the step and it does not consider the last claimed one: the
     * replay guard exists for the login, where a code opens a session. Here the session
     * already exists and the code only confirms the action, so the same code that just
     * opened the session must still work in the next sentence of the screen.
     */
    private boolean matchesTotp(User user, String code, Instant now) {
        if (!user.hasMfaSecret()) {
            return false;
        }
        return totp.match(
                cipher.decrypt(CredentialCipher.bindingId(user.clinicId()), user.mfaSecretCiphertext()),
                code, now, Long.MIN_VALUE).isPresent();
    }

    private User load(Long clinicId, Long userId) {
        return users.findByClinicAndId(clinicId, userId)
                .orElseThrow(() -> new NotFoundException(USER_NOT_FOUND));
    }
}
