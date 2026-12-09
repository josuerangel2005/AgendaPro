package co.edu.unipamplona.villadent.modules.reminders.infrastructure.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicWhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicWhatsAppCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.error.ReminderDeliveryException;
import co.edu.unipamplona.villadent.modules.reminders.domain.model.ReminderKind;
import co.edu.unipamplona.villadent.modules.reminders.domain.model.ReminderMessage;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import com.jayway.jsonpath.JsonPath;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.databind.json.JsonMapper;

class WhatsAppReminderSenderTest {

    private static final long CLINIC_ID = 7L;

    private HttpServer server;

    @BeforeEach
    void selectClinic() {
        TenantContext.set(CLINIC_ID);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
        if (server != null) {
            server.stop(0);
        }
    }

    private String startServer(AtomicReference<String> body) throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            body.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            exchange.sendResponseHeaders(200, -1);
            exchange.close();
        });
        server.start();
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    private String startServerWithResponse(int status, String response) throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            exchange.getRequestBody().readAllBytes();
            byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    private ReminderMessage message() {
        return new ReminderMessage(
                ReminderKind.RECORDATORIO,
                "Ana María Rueda", "3001234567", LocalDate.of(2026, 10, 26),
                LocalTime.of(10, 0), "Dra. Laura Villamizar", "Limpieza",
                "https://villadent.example/cita/token-abc", "token-abc");
    }

    /** Tells the sender that clinic {@link #CLINIC_ID} has no credentials row. */
    private static GetClinicWhatsAppCredentialsUseCase withoutCredentials() {
        return new FakeCredentials(Optional.empty());
    }

    /** The credentials of the clinic, as the port returns them on every send. */
    private static FakeCredentials credentials(
            String token, String phoneNumberId, String template, String language) {
        return new FakeCredentials(Optional.of(new ClinicWhatsAppCredentials(
                CLINIC_ID, phoneNumberId, "573001234567", token, template, null, null, language, true)));
    }

    private static FakeCredentials credentialsWithConfirmation(
            String token, String phoneNumberId, String reminderTemplate,
            String confirmationTemplate, String language) {
        return new FakeCredentials(Optional.of(new ClinicWhatsAppCredentials(
                CLINIC_ID, phoneNumberId, "573001234567", token, reminderTemplate, null,
                confirmationTemplate, language, true)));
    }

    /** A sender wired with a no-op reconnection marker; these tests never hit Meta auth errors. */
    private static WhatsAppReminderSender sender(
            String url, GetClinicWhatsAppCredentialsUseCase credentials) {
        return new WhatsAppReminderSender(url, credentials, clinicId -> {
        }, JsonMapper.builder().build());
    }

    @Test
    @DisplayName("CP-RF05-10: extracts the first message id from the successful Meta response")
    void returnsProviderMessageId() throws Exception {
        String url = startServerWithResponse(200, """
                {"messages":[{"id":"wamid.expected"},{"id":"wamid.other"}]}""");
        var sender = sender(url, credentials("token", "123", "reminder", "es"));

        assertThat(sender.send(message())).isEqualTo("wamid.expected");
    }

    @Test
    @DisplayName("CP-RF05-04: a successful response with an unreadable receipt id is not retried")
    void keepsAnAcceptedSendWhenTheBodyIsMalformed() throws Exception {
        String url = startServerWithResponse(200, "{");
        var sender = sender(url, credentials("token", "123", "reminder", "es"));

        assertThat(sender.send(message())).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "null", "{}", "{\"messages\":[]}", "{\"messages\":[null]}",
        "{\"messages\":[{}]}", "{\"messages\":[{\"id\":\" \"}]}"
    })
    @DisplayName("CP-RF05-10: an accepted send without a usable id still succeeds")
    void acceptsResponsesWithoutAUsableId(String response) throws Exception {
        String url = startServerWithResponse(200, response);
        var sender = sender(url, credentials("token", "123", "reminder", "es"));

        assertThat(sender.send(message())).isNull();
    }

    @Test
    void aClinicWithoutCredentialsIsUnconfigured() {
        var sender = sender("http://localhost:1", withoutCredentials());

        assertThatThrownBy(() -> sender.send(message()))
                .isInstanceOf(ReminderDeliveryException.class)
                .hasMessage("WhatsApp no está configurado.");
    }

    @Test
    void aBlankTemplateNameIsUnconfigured() {
        var sender = sender(
                "http://localhost:1", credentials("token", "123", " ", "es"));

        assertThatThrownBy(() -> sender.send(message()))
                .isInstanceOf(ReminderDeliveryException.class)
                .hasMessage("WhatsApp no está configurado.");
    }

    @Test
    void aMissingTemplateLanguageIsUnconfigured() {
        var sender = sender(
                "http://localhost:1", credentials("token", "123", "reminder", null));

        assertThatThrownBy(() -> sender.send(message()))
                .isInstanceOf(ReminderDeliveryException.class)
                .hasMessage("WhatsApp no está configurado.");
    }

    @Test
    void aConfiguredSenderPostsTheTemplate() throws Exception {
        AtomicReference<String> body = new AtomicReference<>();
        String url = startServer(body);
        var sender = sender(url, credentials("token", "123", "reminder", "es"));

        sender.send(message());

        assertThat(body.get()).contains("\"messaging_product\":\"whatsapp\"")
                .contains("\"type\":\"template\"");
    }

    @Test
    @DisplayName("CP-RF05-01: the URL button carries only the manage token, not a whole URL")
    void theUrlButtonCarriesOnlyTheToken() throws Exception {
        AtomicReference<String> body = new AtomicReference<>();
        var sender = sender(
                startServer(body), credentials("token", "123", "reminder", "es"));

        sender.send(message());

        // The approved template holds the fixed prefix (https://.../cita/); WhatsApp appends this suffix.
        List<String> button = JsonPath.read(body.get(), "$.template.components[?(@.type == 'button')].parameters[0].text");
        assertThat(button).containsExactly("token-abc");
        assertThat(body.get()).doesNotContain("/cita/");
    }

    @Test
    @DisplayName("CP-RF06-08: the confirmation template also carries the manage button")
    void theConfirmationCarriesTheManageButton() throws Exception {
        AtomicReference<String> body = new AtomicReference<>();
        var sender = sender(
                startServer(body),
                credentialsWithConfirmation("token", "123", "reminder", "confirmacion", "es"));
        var confirmation = new ReminderMessage(
                ReminderKind.CONFIRMACION,
                "Ana María Rueda", "3001234567", LocalDate.of(2026, 10, 26),
                LocalTime.of(10, 0), "Dra. Laura Villamizar", "Limpieza",
                "https://villadent.example/cita/conf-token", "conf-token");

        sender.send(confirmation);

        assertThat((String) JsonPath.read(body.get(), "$.template.name")).isEqualTo("confirmacion");
        List<String> button = JsonPath.read(
                body.get(), "$.template.components[?(@.type == 'button')].parameters[0].text");
        assertThat(button).containsExactly("conf-token");
        assertThat(body.get()).doesNotContain("/cita/");
    }

    @Test
    @DisplayName("CP-RF05-01: the body shows the date and time as the in-app WhatsApp preview does")
    void theBodyUsesThePreviewFormats() throws Exception {
        AtomicReference<String> body = new AtomicReference<>();
        var sender = sender(
                startServer(body), credentials("token", "123", "reminder", "es"));

        sender.send(message());

        List<String> texts = JsonPath.read(body.get(), "$.template.components[?(@.type == 'body')].parameters[*].text");
        assertThat(texts).containsExactly(
                "Ana María Rueda", "26/10/2026", "10:00 AM", "Dra. Laura Villamizar", "Limpieza");
    }

    @Test
    void afternoonTimesUseTheTwelveHourClock() throws Exception {
        AtomicReference<String> body = new AtomicReference<>();
        var sender = sender(
                startServer(body), credentials("token", "123", "reminder", "es"));

        sender.send(new ReminderMessage(
                ReminderKind.RECORDATORIO,
                "Ana María Rueda", "3001234567", LocalDate.of(2026, 10, 26), LocalTime.of(14, 30),
                "Dra. Laura Villamizar", "Limpieza", "https://villadent.example/cita/t", "t"));

        List<String> texts = JsonPath.read(body.get(), "$.template.components[?(@.type == 'body')].parameters[*].text");
        assertThat(texts).contains("2:30 PM");
    }

    @Test
    @DisplayName("CP-RF05-01: sends the patient phone in international format with the Colombian code")
    void sendsThePhoneWithTheColombianCountryCode() throws Exception {
        AtomicReference<String> body = new AtomicReference<>();
        var sender = sender(
                startServer(body), credentials("token", "123", "reminder", "es"));

        sender.send(message());

        assertThat(body.get()).contains("\"to\":\"573001234567\"");
    }

    @Test
    void keepsAPhoneThatIsAlreadyInInternationalFormat() throws Exception {
        AtomicReference<String> body = new AtomicReference<>();
        var sender = sender(
                startServer(body), credentials("token", "123", "reminder", "es"));

        sender.send(new ReminderMessage(
                ReminderKind.RECORDATORIO,
                "Ana María Rueda", "573001234567", LocalDate.of(2026, 10, 26),
                LocalTime.of(10, 0), "Dra. Laura Villamizar", "Limpieza",
                "https://villadent.example/cita/token-abc", "token-abc"));

        assertThat(body.get()).contains("\"to\":\"573001234567\"");
    }

    @Test
    void nullNamesBecomeEmptyParameters() throws Exception {
        AtomicReference<String> body = new AtomicReference<>();
        String url = startServer(body);
        var sender = sender(url, credentials("token", "123", "reminder", "es"));

        sender.send(new ReminderMessage(
                ReminderKind.RECORDATORIO,
                null, "3001234567", LocalDate.of(2026, 10, 26), LocalTime.of(10, 0),
                null, null, "https://villadent.example/cita/token-abc", "token-abc"));

        assertThat(body.get()).contains("\"text\":\"\"");
    }

    @Test
    @DisplayName("S11: the clinic's credentials are read on every send, never kept by the sender")
    void readsTheCredentialsOnEverySend() throws Exception {
        AtomicReference<String> body = new AtomicReference<>();
        String url = startServer(body);
        FakeCredentials clinicCredentials = credentials("token-old", "111", "recordatorio_old", "es");
        var sender = sender(url, clinicCredentials);

        sender.send(message());
        clinicCredentials.replaceWith(
                new ClinicWhatsAppCredentials(
                        CLINIC_ID, "222", "573001234567", "token-new", "recordatorio_new", null, null, "es_MX", true));
        sender.send(message());

        assertThat(clinicCredentials.reads()).isEqualTo(2);
        assertThat(body.get()).contains("recordatorio_new").contains("\"code\":\"es_MX\"");
    }

    @Test
    void sendingWithoutAClinicFails() {
        var sender = sender(
                "http://localhost:1", credentials("token", "123", "reminder", "es"));

        TenantContext.clear();

        assertThatThrownBy(() -> sender.send(message()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("No hay una clínica en el contexto.");
    }

    @Test
    @DisplayName("CP-RF14-36: an authentication error marks the clinic and the send keeps failing")
    void anAuthenticationErrorMarksTheClinicForReconnection() throws Exception {
        String url = startServerWithResponse(401, """
                {"error":{"message":"Invalid OAuth access token","type":"OAuthException",
                 "code":190,"fbtrace_id":"test"}}""");
        AtomicInteger marked = new AtomicInteger(-1);
        var sender = new WhatsAppReminderSender(url, credentials("token", "123", "reminder", "es"),
                clinicId -> marked.set((int) clinicId), JsonMapper.builder().build());

        assertThatThrownBy(() -> sender.send(message()))
                .isInstanceOf(RestClientResponseException.class);
        assertThat(marked.get()).isEqualTo((int) CLINIC_ID);
    }

    @Test
    void anotherApiErrorDoesNotMarkTheClinicForReconnection() throws Exception {
        String url = startServerWithResponse(400, """
                {"error":{"message":"Invalid parameter","type":"GraphMethodException",
                 "code":100,"fbtrace_id":"test"}}""");
        AtomicInteger marked = new AtomicInteger(-1);
        var sender = new WhatsAppReminderSender(url, credentials("token", "123", "reminder", "es"),
                clinicId -> marked.set((int) clinicId), JsonMapper.builder().build());

        assertThatThrownBy(() -> sender.send(message()))
                .isInstanceOf(RestClientResponseException.class);
        assertThat(marked.get()).isEqualTo(-1);
    }

    /**
     * Stands in for the per-clinic credentials: the test says what the clinic has and
     * can change it between two sends, as a configuration change would.
     */
    private static final class FakeCredentials implements GetClinicWhatsAppCredentialsUseCase {

        private final AtomicInteger reads = new AtomicInteger();
        private volatile Optional<ClinicWhatsAppCredentials> credentials;

        private FakeCredentials(Optional<ClinicWhatsAppCredentials> credentials) {
            this.credentials = credentials;
        }

        @Override
        public Optional<ClinicWhatsAppCredentials> forClinic(Long clinicId) {
            reads.incrementAndGet();
            return credentials;
        }

        @Override
        public void invalidate(Long clinicId) {
            // Nothing to invalidate in the fake.
        }

        void replaceWith(ClinicWhatsAppCredentials next) {
            this.credentials = Optional.of(next);
        }

        int reads() {
            return reads.get();
        }
    }
}
