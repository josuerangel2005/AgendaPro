package co.edu.unipamplona.villadent.modules.clinics.application;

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

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

public final class CompleteWhatsAppEmbeddedSignupService implements CompleteWhatsAppEmbeddedSignupUseCase {

    private static final String UNAVAILABLE = "WHATSAPP_SIGNUP_UNAVAILABLE";
    private static final String UNAVAILABLE_DETAIL = "La conexión automática con WhatsApp no está disponible.";
    private static final String RATE_LIMITED = "WHATSAPP_SIGNUP_RATE_LIMITED";
    private static final String RATE_LIMITED_DETAIL = "Demasiados intentos de conexión. Espera un momento e intenta de nuevo.";
    private static final String INTENT_INVALID = "EMBEDDED_SIGNUP_INTENT_INVALID";
    private static final String INTENT_INVALID_DETAIL = "No pudimos validar la conexión con Meta. Intenta de nuevo.";
    private static final String INTENT_EXPIRED = "EMBEDDED_SIGNUP_INTENT_EXPIRED";
    private static final String INTENT_EXPIRED_DETAIL = "La conexión con Meta expiró. Intenta de nuevo.";
    private static final String INTENT_USED = "EMBEDDED_SIGNUP_INTENT_USED";
    private static final String INTENT_USED_DETAIL = "Esta conexión ya se completó. Actualiza la página para ver el estado.";
    private static final String PIN_INVALID = "WHATSAPP_PIN_INVALID";
    private static final String PIN_INVALID_DETAIL = "No pudimos verificar el número de WhatsApp. Revisa el PIN de 6 dígitos e intenta de nuevo.";
    private static final String META_UNAVAILABLE = "WHATSAPP_META_UNAVAILABLE";
    private static final String META_UNAVAILABLE_DETAIL = "No pudimos comunicarnos con Meta. Intenta de nuevo en unos minutos.";
    private static final String PHONE_IN_USE = "WHATSAPP_PHONE_IN_USE";
    private static final String PHONE_IN_USE_DETAIL = "Ese número de WhatsApp ya está registrado en otra clínica.";
    private static final String WABA_IN_USE = "WHATSAPP_WABA_IN_USE";
    private static final String WABA_IN_USE_DETAIL = "Esa cuenta de WhatsApp ya está conectada a otra clínica.";
    private static final int COMPLETIONS_PER_HOUR = 10;
    private static final Pattern PIN_PATTERN = Pattern.compile("\\d{6}");

    private final MetaSignupConfig config;
    private final WhatsAppSignupRepository repository;
    private final WhatsAppEmbeddedSignupClient client;
    private final CredentialCipher cipher;
    private final WhatsAppSignupRateLimiter completionRateLimiter;
    private final Clock clock;

    public CompleteWhatsAppEmbeddedSignupService(
            MetaSignupConfig config,
            WhatsAppSignupRepository repository,
            WhatsAppEmbeddedSignupClient client,
            CredentialCipher cipher,
            WhatsAppSignupRateLimiter completionRateLimiter,
            Clock clock) {
        this.config = config;
        this.repository = repository;
        this.client = client;
        this.cipher = cipher;
        this.completionRateLimiter = completionRateLimiter;
        this.clock = clock;
    }

    @Override
    public WhatsAppConnectionStatus complete(long clinicId, long userId, Command command) {
        if (!config.configured()) {
            throw new WhatsAppSignupException(UNAVAILABLE, UNAVAILABLE_DETAIL, 503);
        }
        if (!completionRateLimiter.allowCompletion(clinicId, userId)) {
            throw new WhatsAppSignupException(RATE_LIMITED, RATE_LIMITED_DETAIL, 429);
        }

        Instant now = clock.instant();
        WhatsAppSignupIntent intent = loadIntent(command.intentId());
        if (intent.usedAt() != null) {
            throw new WhatsAppSignupException(INTENT_USED, INTENT_USED_DETAIL, 409);
        }
        if (!intent.expiresAt().isAfter(now)) {
            throw new WhatsAppSignupException(INTENT_EXPIRED, INTENT_EXPIRED_DETAIL, 410);
        }
        if (intent.clinicId() != clinicId || intent.userId() != userId) {
            throw new WhatsAppSignupException(INTENT_INVALID, INTENT_INVALID_DETAIL, 400);
        }
        String state = requireState(command.state());
        if (!MessageDigest.isEqual(intent.stateHash(), sha256(state))) {
            throw new WhatsAppSignupException(INTENT_INVALID, INTENT_INVALID_DETAIL, 400);
        }
        String pin = command.pin();
        if (pin == null || !PIN_PATTERN.matcher(pin).matches()) {
            throw new WhatsAppSignupException(PIN_INVALID, PIN_INVALID_DETAIL, 422);
        }
        String phoneNumberId = requireText(command.phoneNumberId());
        String wabaId = requireText(command.wabaId());

        String accessToken = exchange(command.code());
        try {
            client.subscribeApp(accessToken, wabaId, config);
            client.registerPhone(accessToken, phoneNumberId, pin, config);
        } catch (MetaSignupException exception) {
            if (exception.pinInvalid()) {
                throw new WhatsAppSignupException(PIN_INVALID, PIN_INVALID_DETAIL, 422);
            }
            throw new WhatsAppSignupException(META_UNAVAILABLE, META_UNAVAILABLE_DETAIL, 502, exception);
        }

        if (repository.phoneNumberInUse(phoneNumberId, clinicId)) {
            throw new WhatsAppSignupException(PHONE_IN_USE, PHONE_IN_USE_DETAIL, 409);
        }
        if (repository.wabaInUse(wabaId, clinicId)) {
            throw new WhatsAppSignupException(WABA_IN_USE, WABA_IN_USE_DETAIL, 409);
        }

        WhatsAppSignupConnection previous = repository.findConnection(clinicId).orElse(null);
        String reminder = previous == null ? null : previous.reminderTemplate();
        String confirmation = previous == null ? null : previous.confirmationTemplate();
        String verification = previous == null ? null : previous.verificationTemplate();
        String language = previous == null || previous.templateLanguage() == null
                ? "es" : previous.templateLanguage();
        String connectionState = reminder != null && confirmation != null && verification != null
                ? "conectado" : "conectado_sin_plantillas";

        WhatsAppSignupConnection connection = new WhatsAppSignupConnection(
                clinicId,
                phoneNumberId,
                blankToNull(command.businessId()),
                wabaId,
                cipher.encrypt(clinicId, accessToken),
                cipher.encrypt(clinicId, pin),
                "embedded",
                connectionState,
                reminder,
                confirmation,
                verification,
                language,
                now,
                null,
                null,
                now);

        repository.completeIntent(UUID.fromString(command.intentId()), now, connection, userId);
        return WhatsAppConnectionStatus.from(connection);
    }

    private WhatsAppSignupIntent loadIntent(String rawIntentId) {
        if (rawIntentId == null || rawIntentId.isBlank()) {
            throw new WhatsAppSignupException(INTENT_INVALID, INTENT_INVALID_DETAIL, 400);
        }
        UUID intentId;
        try {
            intentId = UUID.fromString(rawIntentId);
        } catch (IllegalArgumentException exception) {
            throw new WhatsAppSignupException(INTENT_INVALID, INTENT_INVALID_DETAIL, 400);
        }
        Optional<WhatsAppSignupIntent> intent = repository.findIntent(intentId);
        if (intent.isEmpty()) {
            throw new WhatsAppSignupException(INTENT_INVALID, INTENT_INVALID_DETAIL, 400);
        }
        return intent.get();
    }

    private String exchange(String code) {
        try {
            return client.exchangeCode(requireText(code), config);
        } catch (MetaSignupException exception) {
            throw new WhatsAppSignupException(META_UNAVAILABLE, META_UNAVAILABLE_DETAIL, 502, exception);
        }
    }

    private static String requireState(String state) {
        if (state == null || state.isBlank()) {
            throw new WhatsAppSignupException(INTENT_INVALID, INTENT_INVALID_DETAIL, 400);
        }
        return state;
    }

    private static String requireText(String value) {
        if (value == null || value.isBlank()) {
            throw new WhatsAppSignupException(INTENT_INVALID, INTENT_INVALID_DETAIL, 400);
        }
        return value;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static byte[] sha256(String value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is not available.", exception);
        }
    }
}
