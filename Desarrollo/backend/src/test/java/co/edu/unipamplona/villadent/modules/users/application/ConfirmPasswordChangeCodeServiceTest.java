package co.edu.unipamplona.villadent.modules.users.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidPasswordChangeCodeException;
import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidPasswordException;
import co.edu.unipamplona.villadent.modules.users.domain.model.PasswordChangeCode;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.IssuedToken;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordChangeCodeRepository;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordUpdate;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.TokenGenerator;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.OptionalInt;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * CP-RF15-15: the mailed code replaces the password. A wrong code leaves its failed
 * attempt stored; a valid one bumps the session version, marks the code used and answers
 * a fresh token; a rejected password spends nothing.
 */
@ExtendWith(MockitoExtension.class)
class ConfirmPasswordChangeCodeServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-08T12:00:00Z");
    private static final long CLINIC_ID = 1L;
    private static final long USER_ID = 7L;
    private static final String RAW_CODE = "123456";
    private static final String NEW_PASSWORD = "clave-nueva-2026";
    private static final int SESSION_VERSION = 3;

    private static final PasswordHasher HASHER = new PasswordHasher() {
        @Override
        public String hash(String rawPassword) {
            return "bcrypt:" + rawPassword;
        }

        @Override
        public boolean matches(String rawPassword, String passwordHash) {
            return passwordHash != null && passwordHash.equals("bcrypt:" + rawPassword);
        }
    };

    private static final User USER = new User(
            USER_ID, "Ana", "ana@villadent.co", "bcrypt:clave-segura", Role.AUXILIAR,
            true, CLINIC_ID, NOW, null, null, null, false, SESSION_VERSION);

    private static final PasswordChangeCode CODE = new PasswordChangeCode(
            99L, USER_ID, "bcrypt:" + RAW_CODE, 0, NOW.plus(PasswordChangeCode.VALIDITY), null, NOW);

    @Mock
    private UserRepository users;

    @Mock
    private PasswordUpdate passwords;

    @Mock
    private PasswordChangeCodeRepository codes;

    @Mock
    private TokenGenerator tokens;

    private ConfirmPasswordChangeCodeService service;

    @BeforeEach
    void setUp() {
        service = new ConfirmPasswordChangeCodeService(
                users, HASHER, passwords, codes, tokens, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    @DisplayName("CP-RF15-15: rechaza cuando no hay un código activo")
    void rejectsWithoutAnActiveCode() {
        when(users.findByClinicAndId(CLINIC_ID, USER_ID)).thenReturn(Optional.of(USER));
        when(codes.findActive(CLINIC_ID, USER_ID, NOW)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.confirm(CLINIC_ID, USER_ID, RAW_CODE, NEW_PASSWORD))
                .isInstanceOf(InvalidPasswordChangeCodeException.class);

        verify(codes, never()).registerFailedAttempt(any(), any(), any());
        verify(passwords, never()).replace(any(), any(), any(), any());
        verify(tokens, never()).issue(any());
    }

    @Test
    @DisplayName("CP-RF15-15: un código incorrecto persiste el intento fallido")
    void aWrongCodePersistsTheFailedAttempt() {
        when(users.findByClinicAndId(CLINIC_ID, USER_ID)).thenReturn(Optional.of(USER));
        when(codes.findActive(CLINIC_ID, USER_ID, NOW)).thenReturn(Optional.of(CODE));

        assertThatThrownBy(() -> service.confirm(CLINIC_ID, USER_ID, "000000", NEW_PASSWORD))
                .isInstanceOf(InvalidPasswordChangeCodeException.class);

        verify(codes).registerFailedAttempt(CLINIC_ID, CODE.id(), NOW);
        verify(passwords, never()).replace(any(), any(), any(), any());
        verify(codes, never()).markUsed(any(), any(), any());
        verify(tokens, never()).issue(any());
    }

    @Test
    @DisplayName("CP-RF15-15: un código válido cambia la contraseña, marca el código y devuelve un token")
    void aValidCodeChangesThePassword() {
        when(users.findByClinicAndId(CLINIC_ID, USER_ID)).thenReturn(Optional.of(USER));
        when(codes.findActive(CLINIC_ID, USER_ID, NOW)).thenReturn(Optional.of(CODE));
        when(passwords.replace(CLINIC_ID, USER_ID, "bcrypt:" + NEW_PASSWORD, SESSION_VERSION))
                .thenReturn(OptionalInt.of(SESSION_VERSION + 1));
        IssuedToken issued = new IssuedToken("jwt-replacement", NOW, 3600L);
        when(tokens.issue(any())).thenReturn(issued);

        IssuedToken result = service.confirm(CLINIC_ID, USER_ID, RAW_CODE, NEW_PASSWORD);

        assertThat(result).isEqualTo(issued);
        verify(codes).markUsed(CLINIC_ID, CODE.id(), NOW);
        verify(codes).invalidateActive(CLINIC_ID, USER_ID, NOW);
        ArgumentCaptor<User> tokenUser = ArgumentCaptor.forClass(User.class);
        verify(tokens).issue(tokenUser.capture());
        assertThat(tokenUser.getValue().passwordHash()).isEqualTo("bcrypt:" + NEW_PASSWORD);
        assertThat(tokenUser.getValue().sessionVersion()).isEqualTo(SESSION_VERSION + 1);
    }

    @Test
    @DisplayName("CP-RF15-15: exige la política de contraseña y no gasta el código")
    void enforcesThePasswordPolicy() {
        when(users.findByClinicAndId(CLINIC_ID, USER_ID)).thenReturn(Optional.of(USER));
        when(codes.findActive(CLINIC_ID, USER_ID, NOW)).thenReturn(Optional.of(CODE));

        assertThatThrownBy(() -> service.confirm(CLINIC_ID, USER_ID, RAW_CODE, "corta"))
                .isInstanceOf(InvalidPasswordException.class);

        verify(passwords, never()).replace(any(), any(), any(), any());
        verify(codes, never()).markUsed(any(), any(), any());
        verify(tokens, never()).issue(any());
    }
}
