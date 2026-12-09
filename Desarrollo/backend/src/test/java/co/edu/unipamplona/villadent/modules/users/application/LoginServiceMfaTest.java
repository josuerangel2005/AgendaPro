package co.edu.unipamplona.villadent.modules.users.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidCredentialsException;
import co.edu.unipamplona.villadent.modules.users.domain.model.MfaPolicy;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.LoginUseCase.LoginCommand;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.IssuedToken;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.MfaChallengeTokens;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.TokenGenerator;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

/**
 * The login rule of the second factor: an active factor is always asked for, and a role
 * whose factor is mandatory is only asked for while {@code app.mfa.enforced} is on.
 * With the switch off and no factor, the login answers exactly like before.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class LoginServiceMfaTest {

    private static final String EMAIL = "ana@villadent.co";
    private static final long CLINIC_ID = 1L;

    @Mock
    private UserRepository users;

    @Mock
    private PasswordHasher passwordHasher;

    @Mock
    private TokenGenerator tokenGenerator;

    @Mock
    private MfaChallengeTokens challenges;

    @Mock
    private PlatformClinicRepository clinics;

    private LoginService service(boolean enforced) {
        return new LoginService(
                users, passwordHasher, tokenGenerator, new MfaPolicy(enforced), challenges, clinics);
    }

    private User account(Role role, boolean mfaActive) {
        return new User(1L, "Ana", EMAIL, "hash", role, true, CLINIC_ID, Instant.EPOCH,
                mfaActive ? new byte[] {1, 2, 3} : null,
                mfaActive ? Instant.EPOCH : null,
                null);
    }

    private void passwordIsRight(User user) {
        when(users.findByClinicAndEmail(CLINIC_ID, EMAIL)).thenReturn(Optional.of(user));
        when(passwordHasher.matches("secret", "hash")).thenReturn(true);
    }

    private void sessionIsIssued(User user) {
        when(tokenGenerator.issue(user)).thenReturn(new IssuedToken("jwt", Instant.EPOCH, 28800));
    }

    private void challengeIsIssued(User user) {
        when(challenges.issue(user)).thenReturn("challenge-jwt");
    }

    private void assertChallenge(User user) {
        var result = service(true).login(new LoginCommand(EMAIL, "secret", CLINIC_ID));

        assertThat(result.isChallenge()).isTrue();
        assertThat(result.challenge()).isEqualTo("challenge-jwt");
        assertThat(result.token()).as("no session token is issued before the second step").isNull();
        assertThat(result.expiresInSeconds()).isZero();
        assertThat(result.user()).isNull();
        verify(tokenGenerator, never()).issue(any());
    }

    @Test
    @DisplayName("Un factor activo siempre pide el desafío, aunque el interruptor esté apagado")
    void anActiveFactorAlwaysAsksForTheChallenge() {
        User user = account(Role.ODONTOLOGO, true);
        passwordIsRight(user);
        challengeIsIssued(user);

        var result = service(false).login(new LoginCommand(EMAIL, "secret", CLINIC_ID));

        assertThat(result.challenge()).isEqualTo("challenge-jwt");
        assertThat(result.token()).isNull();
        verify(tokenGenerator, never()).issue(any());
    }

    @Test
    @DisplayName("Con el interruptor encendido, un auxiliar sin factor recibe el desafío")
    void anAuxiliarWithoutFactorIsAskedWhenEnforced() {
        User user = account(Role.AUXILIAR, false);
        passwordIsRight(user);
        challengeIsIssued(user);

        assertChallenge(user);
    }

    @Test
    @DisplayName("Con el interruptor encendido, el administrador de plataforma sin factor recibe el desafío")
    void aPlatformAccountWithoutFactorIsAskedWhenEnforced() {
        User user = new User(9L, "Plataforma", EMAIL, "hash", Role.PLATAFORMA, true, null, Instant.EPOCH);
        passwordIsRight(user);
        challengeIsIssued(user);

        assertChallenge(user);
    }

    @Test
    @DisplayName("Con el interruptor encendido, un odontólogo sin factor entra normal: el factor es opcional para él")
    void anOdontologoWithoutFactorSignsInWhenEnforced() {
        User user = account(Role.ODONTOLOGO, false);
        passwordIsRight(user);
        sessionIsIssued(user);

        var result = service(true).login(new LoginCommand(EMAIL, "secret", CLINIC_ID));

        assertThat(result.token()).isEqualTo("jwt");
        assertThat(result.isChallenge()).isFalse();
        verify(challenges, never()).issue(any());
    }

    @Test
    @DisplayName("Con el interruptor apagado y sin factor, todos los roles entran como hoy")
    void withTheSwitchOffNobodyIsAskedForAFactorTheyDoNotHave() {
        for (Role role : Role.values()) {
            User user = new User(1L, "Ana", EMAIL, "hash", role, true, CLINIC_ID, Instant.EPOCH);
            passwordIsRight(user);
            sessionIsIssued(user);

            var result = service(false).login(new LoginCommand(EMAIL, "secret", CLINIC_ID));

            assertThat(result.token()).as("role %s", role).isEqualTo("jwt");
            assertThat(result.isChallenge()).as("role %s", role).isFalse();
        }
        verify(challenges, never()).issue(any());
    }

    @Test
    @DisplayName("Una contraseña equivocada nunca llega al segundo factor ni revela el estado del factor")
    void aWrongPasswordNeverReachesTheSecondStep() {
        User user = account(Role.AUXILIAR, true);
        when(users.findByClinicAndEmail(CLINIC_ID, EMAIL)).thenReturn(Optional.of(user));
        when(passwordHasher.matches("wrong", "hash")).thenReturn(false);

        for (boolean enforced : new boolean[] {false, true}) {
            org.assertj.core.api.Assertions.assertThatThrownBy(
                            () -> service(enforced).login(new LoginCommand(EMAIL, "wrong", CLINIC_ID)))
                    .isInstanceOf(InvalidCredentialsException.class);
        }
        verify(challenges, never()).issue(any());
        verify(tokenGenerator, never()).issue(any());
    }
}
