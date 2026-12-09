package co.edu.unipamplona.villadent.modules.users.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidCurrentPasswordException;
import co.edu.unipamplona.villadent.modules.users.domain.error.PasswordChangeCodeRateLimitedException;
import co.edu.unipamplona.villadent.modules.users.domain.model.PasswordChangeCode;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordChangeCodeRepository;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordChangeCodeSender;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * CP-RF15-14: the signed-in account asks for a six-digit code by mail, with its current
 * password, at most five times per hour and with only the hash stored.
 */
@ExtendWith(MockitoExtension.class)
class RequestPasswordChangeCodeServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-08T12:00:00Z");
    private static final long CLINIC_ID = 1L;
    private static final long USER_ID = 7L;
    private static final String CURRENT_PASSWORD = "clave-segura";

    /** Deterministic hash: every hash starts with the marker and keeps the raw value. */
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
            USER_ID, "Ana", "ana@villadent.co", "bcrypt:" + CURRENT_PASSWORD,
            Role.AUXILIAR, true, CLINIC_ID, NOW);

    @Mock
    private UserRepository users;

    @Mock
    private PasswordChangeCodeRepository codes;

    @Mock
    private PasswordChangeCodeSender sender;

    private RequestPasswordChangeCodeService service;

    @BeforeEach
    void setUp() {
        service = new RequestPasswordChangeCodeService(
                users, HASHER, codes, sender, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    @DisplayName("CP-RF15-14: rechaza una contraseña actual incorrecta")
    void rejectsAWrongCurrentPassword() {
        when(users.findByClinicAndId(CLINIC_ID, USER_ID)).thenReturn(Optional.of(USER));

        assertThatThrownBy(() -> service.request(CLINIC_ID, USER_ID, "equivocada"))
                .isInstanceOf(InvalidCurrentPasswordException.class);

        verifyNoInteractions(codes, sender);
    }

    @Test
    @DisplayName("CP-RF15-14: limita a cinco códigos por hora")
    void limitsToFiveCodesPerHour() {
        when(users.findByClinicAndId(CLINIC_ID, USER_ID)).thenReturn(Optional.of(USER));
        when(codes.countCreatedSince(eq(CLINIC_ID), eq(USER_ID), any())).thenReturn(5L);

        assertThatThrownBy(() -> service.request(CLINIC_ID, USER_ID, CURRENT_PASSWORD))
                .isInstanceOf(PasswordChangeCodeRateLimitedException.class);

        verify(codes, never()).save(any(), any());
        verifyNoInteractions(sender);
    }

    @Test
    @DisplayName("CP-RF15-14: guarda el hash, invalida el anterior y envía un código de seis dígitos")
    void storesTheHashAndSendsTheCode() {
        when(users.findByClinicAndId(CLINIC_ID, USER_ID)).thenReturn(Optional.of(USER));
        when(codes.countCreatedSince(eq(CLINIC_ID), eq(USER_ID), any())).thenReturn(0L);

        service.request(CLINIC_ID, USER_ID, CURRENT_PASSWORD);

        verify(codes).invalidateActive(CLINIC_ID, USER_ID, NOW);
        ArgumentCaptor<PasswordChangeCode> saved = ArgumentCaptor.forClass(PasswordChangeCode.class);
        verify(codes).save(eq(CLINIC_ID), saved.capture());
        ArgumentCaptor<String> rawCode = ArgumentCaptor.forClass(String.class);
        verify(sender).sendCode(eq(USER), rawCode.capture());

        assertThat(rawCode.getValue()).matches("\\d{6}");
        assertThat(saved.getValue().userId()).isEqualTo(USER_ID);
        assertThat(saved.getValue().codeHash()).isEqualTo("bcrypt:" + rawCode.getValue());
        assertThat(saved.getValue().attempts()).isZero();
        assertThat(saved.getValue().expiresAt()).isEqualTo(NOW.plus(PasswordChangeCode.VALIDITY));
    }
}
