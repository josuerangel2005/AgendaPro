package co.edu.unipamplona.villadent.modules.reminders.infrastructure.whatsapp;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicWhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicWhatsAppCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.MarkWhatsAppReconnectionRequiredUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.error.ReminderDeliveryException;
import co.edu.unipamplona.villadent.modules.reminders.domain.model.ReminderKind;
import co.edu.unipamplona.villadent.modules.reminders.domain.model.ReminderMessage;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ReminderSender;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import co.edu.unipamplona.villadent.shared.whatsapp.InternationalPhoneFormatter;
import co.edu.unipamplona.villadent.shared.whatsapp.MetaAuthenticationErrors;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

/**
 * Sends the reminder through the WhatsApp account of the clinic of the current work.
 *
 * <p>The credentials are asked for on every send and never kept here: a rotated token
 * or a changed template is used by the next send without a restart, and a clinic can
 * never send with the number of another one.
 */
public class WhatsAppReminderSender implements ReminderSender {

    private static final System.Logger LOG = System.getLogger(WhatsAppReminderSender.class.getName());
    private static final String NOT_CONFIGURED = "WhatsApp no está configurado.";

    // Same formats as the in-app WhatsApp preview (frontend formatDate / formatTime): 26/10/2026, 2:30 PM.
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("h:mm a", Locale.US);

    private final RestClient restClient;
    private final ObjectMapper json;
    private final GetClinicWhatsAppCredentialsUseCase clinicCredentials;
    private final MarkWhatsAppReconnectionRequiredUseCase reconnection;

    public WhatsAppReminderSender(
            String apiUrl,
            GetClinicWhatsAppCredentialsUseCase clinicCredentials,
            MarkWhatsAppReconnectionRequiredUseCase reconnection, ObjectMapper json) {
        this.restClient = RestClient.builder().baseUrl(apiUrl).build();
        this.clinicCredentials = clinicCredentials;
        this.reconnection = reconnection;
        this.json = json;
    }

    @Override
    public String send(ReminderMessage message) {
        long clinicId = TenantContext.requireClinicId();
        ClinicWhatsAppCredentials clinic = clinicCredentials
                .forClinic(clinicId)
                .orElseThrow(() -> new ReminderDeliveryException(NOT_CONFIGURED));
        String templateName = message.kind() == ReminderKind.CONFIRMACION
                ? clinic.confirmationTemplate()
                : clinic.reminderTemplate();
        String language = clinic.language();
        if (templateName == null || templateName.isBlank()
                || language == null || language.isBlank()) {
            throw new ReminderDeliveryException(NOT_CONFIGURED);
        }
        List<Map<String, Object>> components = new ArrayList<>();
        components.add(Map.of("type", "body", "parameters", List.of(
                text(message.patientName()),
                text(message.date().format(DATE)),
                text(message.time().format(TIME)),
                text(message.dentistName()),
                text(message.procedureName()))));
        if (message.manageToken() != null) {
            // Each approved template holds its own fixed URL prefix (the host of
            // the clinic); WhatsApp appends this parameter to it, so only the
            // token goes here.
            components.add(Map.of("type", "button", "sub_type", "url", "index", "0",
                    "parameters", List.of(text(message.manageToken()))));
        }
        Map<String, Object> payload = Map.of(
                "messaging_product", "whatsapp",
                "to", InternationalPhoneFormatter.toInternational(message.phone()),
                "type", "template",
                "template", Map.of(
                        "name", templateName,
                        "language", Map.of("code", language),
                        "components", components));
        try {
            byte[] response = restClient.post()
                    .uri("/{phoneNumberId}/messages", clinic.phoneNumberId())
                    .header("Authorization", "Bearer " + clinic.token())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(byte[].class);
            return messageId(response);
        } catch (RestClientResponseException failure) {
            if (MetaAuthenticationErrors.isAuthenticationError(failure)) {
                // The stored token was revoked or expired: the clinic must reconnect.
                reconnection.markRequiresReconnection(clinicId);
            }
            throw failure;
        }
    }

    private String messageId(byte[] body) {
        if (body == null) {
            return null;
        }
        // A successful HTTP send is already accepted. An unreadable correlation
        // ID must not turn it into a new send attempt.
        final SendResponse response;
        try {
            response = json.readValue(body, SendResponse.class);
        } catch (JacksonException malformed) {
            LOG.log(System.Logger.Level.WARNING, "Could not read the message ID from an accepted WhatsApp send.");
            return null;
        }
        if (response == null || response.messages() == null || response.messages().isEmpty()
                || response.messages().getFirst() == null) {
            return null;
        }
        String id = response.messages().getFirst().id();
        return id == null || id.isBlank() || id.length() > 128 ? null : id;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record SendResponse(List<SentMessage> messages) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record SentMessage(String id) {
    }

    private static Map<String, String> text(String value) {
        return Map.of("type", "text", "text", value == null ? "" : value);
    }
}
