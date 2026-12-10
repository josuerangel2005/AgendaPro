package co.edu.unipamplona.villadent.modules.clinics.application;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.WhatsAppSignupException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.MetaSignupConfig;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.MetaSignupException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppConnectionStatus;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppSignupConnection;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppSignupIntent;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.CompleteWhatsAppEmbeddedSignupUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.WhatsAppEmbeddedSignupClient;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.WhatsAppSignupRateLimiter;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.WhatsAppSignupRepository;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class CompleteWhatsAppEmbeddedSignupServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-02T10:00:00Z");
    private static final String STATE = "state-123456";
    private static final String PIN = "123456";
    private static final String ACCESS_TOKEN = "EAAB-access-token";

    private WhatsAppSignupRepository repository;
    private WhatsAppEmbeddedSignupClient client;
    private CredentialCipher cipher;
    private WhatsAppSignupRateLimiter rateLimiter;
    private CompleteWhatsAppEmbeddedSignupService service;
    private WhatsAppSignupIntent intent;

    @BeforeEach
    void setUp() throws Exception {
        repository = mock(WhatsAppSignupRepository.class);
        client = mock(WhatsAppEmbeddedSignupClient.class);
        cipher = mock(CredentialCipher.class);
        rateLimiter = mock(WhatsAppSignupRateLimiter.class);
        MetaSignupConfig config = new MetaSignupConfig(
                "app-id", "app-secret", "config-id", "v23.0", "https://graph.facebook.com");
        service = new CompleteWhatsAppEmbeddedSignupService(
                config, repository, client, cipher, rateLimiter, Clock.fixed(NOW, ZoneOffset.UTC));

        byte[] hash = MessageDigest.getInstance("SHA-256").digest(STATE.getBytes(UTF_8));
        intent = new WhatsAppSignupIntent(UUID.randomUUID(), 7L, 9L, hash,
                NOW.minusSeconds(60), NOW.plusSeconds(600), null);
        when(rateLimiter.allowCompletion(7L, 9L)).thenReturn(true);
        when(repository.findIntent(intent.id())).thenReturn(Optional.of(intent));
        when(repository.findConnection(7L)).thenReturn(Optional.empty());
        when(client.exchangeCode(eq("code-123"), any())).thenReturn(ACCESS_TOKEN);
        when(cipher.encrypt(anyLong(), anyString())).thenAnswer(call ->
                ("enc:" + new StringBuilder(call.getArgument(1)).reverse()).getBytes(UTF_8));
    }

    @Test
    @DisplayName("CP-RF14-27: un phone_number_id de otra clínica responde WHATSAPP_PHONE_IN_USE")
    void anotherClinicPhoneNumberIsRejected() {
        when(repository.phoneNumberInUse("phone-1", 7L)).thenReturn(true);

        assertThatThrownBy(() -> service.complete(7L, 9L, command()))
                .isInstanceOfSatisfying(WhatsAppSignupException.class, error -> {
                    assertThat(error.getErrorCode()).isEqualTo("WHATSAPP_PHONE_IN_USE");
                    assertThat(error.getDetail())
                            .isEqualTo("Ese número de WhatsApp ya está registrado en otra clínica.");
                    assertThat(error.getStatus()).isEqualTo(409);
                });
    }

    @Test
    @DisplayName("CP-RF14-28: un waba_id de otra clínica responde WHATSAPP_WABA_IN_USE")
    void anotherClinicWabaIsRejected() {
        when(repository.phoneNumberInUse("phone-1", 7L)).thenReturn(false);
        when(repository.wabaInUse("waba-1", 7L)).thenReturn(true);

        assertThatThrownBy(() -> service.complete(7L, 9L, command()))
                .isInstanceOfSatisfying(WhatsAppSignupException.class, error -> {
                    assertThat(error.getErrorCode()).isEqualTo("WHATSAPP_WABA_IN_USE");
                    assertThat(error.getDetail())
                            .isEqualTo("Esa cuenta de WhatsApp ya está conectada a otra clínica.");
                    assertThat(error.getStatus()).isEqualTo(409);
                });
    }

    @Test
    @DisplayName("CP-RF14-29: un PIN inválido de Meta responde WHATSAPP_PIN_INVALID")
    void invalidPinFromMetaIsRejected() {
        when(repository.phoneNumberInUse("phone-1", 7L)).thenReturn(false);
        when(repository.wabaInUse("waba-1", 7L)).thenReturn(false);
        doThrow(new MetaSignupException("PIN inválido", true))
                .when(client).registerPhone(anyString(), anyString(), anyString(), any());

        assertThatThrownBy(() -> service.complete(7L, 9L, command()))
                .isInstanceOfSatisfying(WhatsAppSignupException.class, error -> {
                    assertThat(error.getErrorCode()).isEqualTo("WHATSAPP_PIN_INVALID");
                    assertThat(error.getDetail()).isEqualTo(
                            "No pudimos verificar el número de WhatsApp. Revisa el PIN de 6 dígitos e intenta de nuevo.");
                    assertThat(error.getStatus()).isEqualTo(422);
                });
    }

    @Test
    @DisplayName("CP-RF14-34: el PIN y el token se guardan cifrados y no viajan en el estado")
    void pinAndTokenAreEncryptedAndNotExposed() {
        when(repository.phoneNumberInUse("phone-1", 7L)).thenReturn(false);
        when(repository.wabaInUse("waba-1", 7L)).thenReturn(false);

        WhatsAppConnectionStatus status = service.complete(7L, 9L, command());

        ArgumentCaptor<WhatsAppSignupConnection> connection =
                ArgumentCaptor.forClass(WhatsAppSignupConnection.class);
        verify(repository).completeIntent(eq(intent.id()), any(), connection.capture(), eq(9L));

        assertThat(new String(connection.getValue().encryptedPin(), UTF_8))
                .isNotEqualTo(PIN).doesNotContain(PIN);
        assertThat(new String(connection.getValue().encryptedToken(), UTF_8))
                .isNotEqualTo(ACCESS_TOKEN).doesNotContain(ACCESS_TOKEN);
        assertThat(status.toString()).doesNotContain(PIN).doesNotContain(ACCESS_TOKEN);
    }

    private CompleteWhatsAppEmbeddedSignupUseCase.Command command() {
        return new CompleteWhatsAppEmbeddedSignupUseCase.Command(
                intent.id().toString(), STATE, "code-123", "waba-1", "phone-1", null, PIN);
    }
}
