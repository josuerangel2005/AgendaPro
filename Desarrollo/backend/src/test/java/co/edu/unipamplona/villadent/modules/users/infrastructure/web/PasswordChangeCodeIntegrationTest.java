package co.edu.unipamplona.villadent.modules.users.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicEmailCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.users.ClinicMailboxFixture;
import co.edu.unipamplona.villadent.modules.users.EmailVerificationTestConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.shared.email.CapturingJavaMailSenderFactory;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import com.jayway.jsonpath.JsonPath;
import jakarta.mail.internet.MimeMessage;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/**
 * RF15: the signed-in account changes its own password with a six-digit code sent by mail,
 * next to the forced temporary-password flow, which stays untouched.
 */
@Import({TestcontainersConfiguration.class, EmailVerificationTestConfiguration.class})
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.reminders.scheduler.enabled=false"
})
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class PasswordChangeCodeIntegrationTest {

    private static final String PASSWORD = "clave-segura";
    private static final String NEW_PASSWORD = "clave-nueva-2026";
    private static final Pattern CODE = Pattern.compile("\\b(\\d{6})\\b");

    private static final String WRONG_PASSWORD_MESSAGE = "La contraseña actual no es correcta.";
    private static final String INVALID_CODE_MESSAGE =
            "El código no es correcto o venció. Solicita uno nuevo.";
    private static final String RATE_LIMIT_MESSAGE =
            "Espera unos minutos antes de pedir otro código.";
    private static final String POLICY_MESSAGE = "La contraseña debe tener al menos 8 caracteres.";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository users;

    @Autowired
    private PasswordHasher passwordHasher;

    @Autowired
    private JdbcTemplate db;

    @Autowired
    private ClinicRepository clinics;

    @Autowired
    private CredentialCipher cipher;

    @Autowired
    private GetClinicEmailCredentialsUseCase credentials;

    @Autowired
    private CapturingJavaMailSenderFactory transport;

    @Autowired
    private Clock clock;

    @AfterEach
    void cleanUp() {
        ClinicMailboxFixture.remove(db, credentials);
        transport.clear();
    }

    private void withMailbox() {
        ClinicMailboxFixture.store(clinics, cipher, credentials, true);
    }

    private String uniqueEmail(String prefix) {
        return prefix + "-" + UUID.randomUUID() + "@villadent.co";
    }

    private User auxiliar() {
        return users.save(User.createVerified(
                "Auxiliar de prueba", uniqueEmail("auxiliar"), passwordHasher.hash(PASSWORD),
                Role.AUXILIAR, ClinicMailboxFixture.CLINIC_ID, clock.instant()));
    }

    private String loginToken(String email, String password) throws Exception {
        String body = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"%s"}
                                """.formatted(email, password)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.token");
    }

    private void loginFails(String email, String password) throws Exception {
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"%s"}
                                """.formatted(email, password)))
                .andExpect(status().isUnauthorized());
    }

    private ResultActions requestCode(String token, String currentPassword) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/password/code")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"currentPassword":"%s"}
                        """.formatted(currentPassword)));
    }

    private ResultActions confirm(String token, String code, String newPassword) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/password/code/confirm")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"code":"%s","newPassword":"%s"}
                        """.formatted(code, newPassword)));
    }

    private String latestCode(String email) {
        MimeMessage message = transport.latestTo(email).orElseThrow();
        Matcher matcher = CODE.matcher(CapturingJavaMailSenderFactory.body(message));
        assertThat(matcher.find()).as("the mail carries a six-digit code").isTrue();
        return matcher.group(1);
    }

    private static String wrongCode(String code) {
        return code.equals("000000") ? "111111" : "000000";
    }

    private int attemptsOf(User user) {
        Integer attempts = db.queryForObject("""
                SELECT intentos FROM codigos_cambio_password
                 WHERE id_usuario = ?
                 ORDER BY id_codigo DESC
                 LIMIT 1
                """, Integer.class, user.id());
        return attempts == null ? 0 : attempts;
    }

    private Timestamp usedAtOf(User user) {
        return db.queryForObject("""
                SELECT usado_en FROM codigos_cambio_password
                 WHERE id_usuario = ?
                 ORDER BY id_codigo DESC
                 LIMIT 1
                """, Timestamp.class, user.id());
    }

    private ResultActions agenda(String token) throws Exception {
        return mockMvc.perform(get("/api/v1/appointments")
                .param("date", java.time.LocalDate.now(clock).toString())
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    }

    @Test
    @DisplayName("CP-RF15-14: rechaza una contraseña actual incorrecta")
    void rejectsAWrongCurrentPassword() throws Exception {
        User user = auxiliar();
        String token = loginToken(user.email(), PASSWORD);

        requestCode(token, "equivocada").andExpectAll(
                status().isBadRequest(),
                jsonPath("$.code").value("INVALID_CURRENT_PASSWORD"),
                jsonPath("$.detail").value(WRONG_PASSWORD_MESSAGE));
    }

    @Test
    @DisplayName("CP-RF15-14: envía un código de seis dígitos y guarda solo su hash")
    void sendsASixDigitCodeAndStoresOnlyItsHash() throws Exception {
        withMailbox();
        User user = auxiliar();
        String token = loginToken(user.email(), PASSWORD);

        requestCode(token, PASSWORD).andExpect(status().isNoContent());

        assertThat(transport.count()).isEqualTo(1);
        MimeMessage message = transport.latestTo(user.email()).orElseThrow();
        assertThat(message.getSubject()).isEqualTo("Tu código para cambiar tu contraseña");
        String code = latestCode(user.email());
        assertThat(code).matches("\\d{6}");

        String storedHash = db.queryForObject("""
                SELECT hash_codigo FROM codigos_cambio_password
                 WHERE id_usuario = ?
                 ORDER BY id_codigo DESC
                 LIMIT 1
                """, String.class, user.id());
        assertThat(storedHash).as("the code itself is never stored").isNotEqualTo(code);
        assertThat(passwordHasher.matches(code, storedHash)).isTrue();
    }

    @Test
    @DisplayName("CP-RF15-14: limita a cinco códigos por hora")
    void limitsToFiveCodesPerHour() throws Exception {
        withMailbox();
        User user = auxiliar();
        String token = loginToken(user.email(), PASSWORD);

        for (int i = 0; i < 5; i++) {
            requestCode(token, PASSWORD).andExpect(status().isNoContent());
        }
        requestCode(token, PASSWORD).andExpectAll(
                status().isTooManyRequests(),
                jsonPath("$.code").value("PASSWORD_CHANGE_CODE_RATE_LIMITED"),
                jsonPath("$.detail").value(RATE_LIMIT_MESSAGE));
    }

    @Test
    @DisplayName("CP-RF15-15: un código incorrecto persiste el intento fallido")
    void aWrongCodePersistsTheFailedAttempt() throws Exception {
        withMailbox();
        User user = auxiliar();
        String token = loginToken(user.email(), PASSWORD);
        requestCode(token, PASSWORD).andExpect(status().isNoContent());

        confirm(token, wrongCode(latestCode(user.email())), NEW_PASSWORD).andExpectAll(
                status().isBadRequest(),
                jsonPath("$.code").value("INVALID_PASSWORD_CHANGE_CODE"),
                jsonPath("$.detail").value(INVALID_CODE_MESSAGE));

        assertThat(attemptsOf(user)).isEqualTo(1);
    }

    @Test
    @DisplayName("CP-RF15-15: un código válido cambia la contraseña y devuelve un token")
    void aValidCodeChangesThePassword() throws Exception {
        withMailbox();
        User user = auxiliar();
        String old = loginToken(user.email(), PASSWORD);
        requestCode(old, PASSWORD).andExpect(status().isNoContent());
        String code = latestCode(user.email());

        var response = confirm(old, code, NEW_PASSWORD).andExpectAll(
                status().isOk(),
                jsonPath("$.token").isNotEmpty());
        String replacement = JsonPath.read(
                response.andReturn().getResponse().getContentAsString(), "$.token");

        loginFails(user.email(), PASSWORD);
        loginToken(user.email(), NEW_PASSWORD);
        agenda(old).andExpect(status().isUnauthorized());
        agenda(replacement).andExpect(status().isOk());
        assertThat(usedAtOf(user)).isNotNull();
    }

    @Test
    @DisplayName("CP-RF15-15: exige la política de contraseña y no gasta el código")
    void enforcesThePasswordPolicy() throws Exception {
        withMailbox();
        User user = auxiliar();
        String token = loginToken(user.email(), PASSWORD);
        requestCode(token, PASSWORD).andExpect(status().isNoContent());
        String code = latestCode(user.email());

        confirm(token, code, "corta").andExpectAll(
                status().isBadRequest(),
                jsonPath("$.code").value("INVALID_PASSWORD"),
                jsonPath("$.detail").value(POLICY_MESSAGE));
        assertThat(usedAtOf(user)).as("the rejected password spends nothing").isNull();

        confirm(token, code, NEW_PASSWORD).andExpect(status().isOk());
    }

    @Test
    @DisplayName("CP-RF15-14: los dos endpoints exigen una sesión")
    void bothEndpointsRequireASession() throws Exception {
        mockMvc.perform(post("/api/v1/auth/password/code")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"currentPassword":"%s"}
                                """.formatted(PASSWORD)))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/auth/password/code/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"code":"123456","newPassword":"%s"}
                                """.formatted(NEW_PASSWORD)))
                .andExpect(status().isUnauthorized());
    }
}
