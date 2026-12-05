package co.edu.unipamplona.villadent.modules.users.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.EmailVerificationSecrets;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.shared.email.CapturingJavaMailSenderFactory;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import com.jayway.jsonpath.JsonPath;
import jakarta.mail.internet.MimeMessage;
import java.time.Clock;
import java.util.UUID;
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
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

/**
 * S5: the state of the email lives in the account and the anti-lockout rule is decided
 * once, when the account is created. The mail path runs end to end against a fake
 * transport, so the link the account receives is the one this suite consumes.
 */
@Import({TestcontainersConfiguration.class, EmailVerificationTestConfiguration.class})
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.reminders.scheduler.enabled=false"
})
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class EmailVerificationIntegrationTest {

    private static final String PASSWORD = "clave-segura";
    private static final String CONFIRMATION_URL = "http://localhost:4200/verificar-correo?token=";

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
    private EmailVerificationSecrets secrets;

    @Autowired
    private CapturingJavaMailSenderFactory transport;

    @Autowired
    private Clock clock;

    @AfterEach
    void removeMailbox() {
        ClinicMailboxFixture.remove(db, credentials);
        transport.refuseSends(false);
        transport.clear();
    }

    private void withMailbox() {
        ClinicMailboxFixture.store(clinics, cipher, credentials, true);
    }

    private void withoutMailbox() {
        ClinicMailboxFixture.remove(db, credentials);
    }

    private String uniqueEmail(String prefix) {
        return prefix + "-" + UUID.randomUUID() + "@villadent.co";
    }

    private String token(User user) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"%s"}
                                """.formatted(user.email(), PASSWORD)))
                .andExpect(status().isOk())
                .andReturn();
        return JsonPath.read(result.getResponse().getContentAsString(), "$.token");
    }

    /** An account that can sign in, so it can create the staff the cases need. */
    private User auxiliar() {
        String email = uniqueEmail("auxiliar");
        return users.save(User.createVerified(
                "Auxiliar de prueba", email, passwordHasher.hash(PASSWORD), Role.AUXILIAR,
                ClinicMailboxFixture.CLINIC_ID, clock.instant()));
    }

    private ResultActions loginAttempt(String email) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"%s","password":"%s"}
                        """.formatted(email, PASSWORD)));
    }

    private ResultActions createStaff(String bearer, String email) throws Exception {
        return mockMvc.perform(post("/api/v1/staff")
                .header(HttpHeaders.AUTHORIZATION, bearer)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"name":"Persona de prueba","email":"%s","password":"%s","role":"AUXILIAR"}
                        """.formatted(email, PASSWORD)));
    }

    private ResultActions confirm(String rawToken) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/verify-email")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"%s\"}".formatted(rawToken)));
    }

    private boolean isVerified(String email) {
        Integer verified = db.queryForObject("""
                SELECT count(*) FROM usuarios
                 WHERE correo = ? AND correo_verificado_en IS NOT NULL
                """, Integer.class, email);
        return verified != null && verified > 0;
    }

    private boolean accountExists(String email) {
        Integer total = db.queryForObject(
                "SELECT count(*) FROM usuarios WHERE correo = ?", Integer.class, email);
        return total != null && total > 0;
    }

    private int storedTokensWithHash(String hash) {
        Integer total = db.queryForObject(
                "SELECT count(*) FROM tokens_verificacion_correo WHERE hash_token = ?",
                Integer.class, hash);
        return total == null ? 0 : total;
    }

    @Test
    @DisplayName("S5: with an active mailbox the account is born pending and receives the link")
    void withAnActiveMailboxTheAccountIsPendingAndGetsTheLink() throws Exception {
        withMailbox();
        String email = uniqueEmail("pendiente");

        createStaff("Bearer " + token(auxiliar()), email).andExpect(status().isCreated());

        assertThat(isVerified(email)).isFalse();
        assertThat(transport.count()).isEqualTo(1);

        MimeMessage message = transport.latestTo(email).orElseThrow();
        assertThat(message.getSubject()).isEqualTo("Verifica tu correo");
        String body = CapturingJavaMailSenderFactory.body(message);
        assertThat(body).contains(CONFIRMATION_URL).contains("24 horas");

        String rawToken = CapturingJavaMailSenderFactory.tokenOf(message);
        assertThat(storedTokensWithHash(rawToken)).as("the token itself is never stored").isZero();
        assertThat(storedTokensWithHash(secrets.hash(rawToken))).isEqualTo(1);
    }

    @Test
    @DisplayName("S5: a pending account answers 403 EMAIL_NOT_VERIFIED and gets no token")
    void aPendingAccountCannotSignIn() throws Exception {
        withMailbox();
        String email = uniqueEmail("bloqueada");
        createStaff("Bearer " + token(auxiliar()), email).andExpect(status().isCreated());

        loginAttempt(email)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"))
                .andExpect(jsonPath("$.detail").value("Debes verificar tu correo antes de ingresar."))
                .andExpect(jsonPath("$.token").doesNotExist());
    }

    @Test
    @DisplayName("S5: the link confirms the account once and then stops working")
    void theLinkConfirmsTheAccountOnce() throws Exception {
        withMailbox();
        String email = uniqueEmail("confirma");
        createStaff("Bearer " + token(auxiliar()), email).andExpect(status().isCreated());
        String rawToken = transport.latestTokenTo(email).orElseThrow();

        mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"%s\"}".formatted(rawToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.verified").value(true));

        assertThat(isVerified(email)).isTrue();
        loginAttempt(email).andExpect(status().isOk()).andExpect(jsonPath("$.token").isNotEmpty());

        mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"%s\"}".formatted(rawToken)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EMAIL_VERIFICATION_TOKEN"))
                .andExpect(jsonPath("$.detail")
                        .value("El enlace de verificación venció o ya se usó. Solicita uno nuevo."));
    }

    @Test
    @DisplayName("S5: an expired link answers 400 and leaves the account pending")
    void anExpiredLinkVerifiesNothing() throws Exception {
        withMailbox();
        User pending = users.save(User.createPending(
                "Persona de prueba", uniqueEmail("caducado"), passwordHasher.hash(PASSWORD),
                Role.AUXILIAR, ClinicMailboxFixture.CLINIC_ID));
        String rawToken = "caducado-" + UUID.randomUUID();
        db.update("""
                INSERT INTO tokens_verificacion_correo
                    (id_clinica, id_usuario, hash_token, expira_en, creado_en)
                VALUES (?, ?, ?, now() - interval '1 minute', now() - interval '25 hours')
                """, ClinicMailboxFixture.CLINIC_ID, pending.id(), secrets.hash(rawToken));

        mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"%s\"}".formatted(rawToken)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EMAIL_VERIFICATION_TOKEN"));

        assertThat(isVerified(pending.email())).isFalse();
    }

    @Test
    @DisplayName("S5: a link of another clinic verifies from a public request with no clinic (the token names its clinic)")
    void aLinkOfAnotherClinicVerifiesFromAPublicRequestWithNoClinic() throws Exception {
        String slug = "clinica-b-" + UUID.randomUUID().toString().substring(0, 8);
        long clinicB = TenantTestSupport.createClinic(db, slug, "Clínica B", true);
        String email = uniqueEmail("auxiliar-b");

        // A pending auxiliary of clinic B, owned by that clinic, plus its confirmation token.
        long userId = db.queryForObject("""
                INSERT INTO usuarios (nombre, correo, password_hash, id_clinica, correo_verificado_en)
                VALUES (?, ?, ?, ?, NULL)
                RETURNING id_usuario
                """, Long.class, "Auxiliar B", email, passwordHasher.hash(PASSWORD), clinicB);
        db.update("""
                INSERT INTO usuario_roles (id_usuario, id_rol)
                SELECT ?, id_rol FROM roles WHERE nombre_rol = 'AUXILIAR'
                """, userId);

        String rawToken = "clinica-b-" + UUID.randomUUID();
        db.update("""
                INSERT INTO tokens_verificacion_correo
                    (id_clinica, id_usuario, hash_token, expira_en, creado_en)
                VALUES (?, ?, ?, now() + interval '1 hour', now())
                """, clinicB, userId, secrets.hash(rawToken));

        // The public confirmation carries no clinic and the Host is not clinic B: only the
        // token row can name the clinic, so the account is found and verified under it.
        mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"%s\"}".formatted(rawToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.verified").value(true));

        assertThat(isVerified(email)).isTrue();
    }

    @Test
    @DisplayName("S5: without an active mailbox the account is born verified and nothing is sent")
    void withoutAnActiveMailboxTheAccountIsBornVerified() throws Exception {
        withoutMailbox();
        String email = uniqueEmail("sin-buzon");

        createStaff("Bearer " + token(auxiliar()), email).andExpect(status().isCreated());

        assertThat(isVerified(email)).isTrue();
        assertThat(transport.count()).as("no mail leaves without a mailbox").isZero();
        loginAttempt(email).andExpect(status().isOk()).andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    @DisplayName("S5: a pending account stays blocked when the clinic loses its mailbox")
    void aPendingAccountStaysBlockedWithoutTheMailbox() throws Exception {
        withMailbox();
        String email = uniqueEmail("buzon-retirado");
        createStaff("Bearer " + token(auxiliar()), email).andExpect(status().isCreated());
        withoutMailbox();

        // Login reads the state of the account, never the mailbox: the rule cannot flip
        // back and forth with the configuration of the clinic.
        loginAttempt(email)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
    }

    @Test
    @DisplayName("S5: a refused delivery leaves the account pending and reports the failure")
    void aRefusedDeliveryLeavesTheAccountPending() throws Exception {
        withMailbox();
        transport.refuseSends(true);
        String email = uniqueEmail("entrega-fallida");

        createStaff("Bearer " + token(auxiliar()), email)
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.code").value("EMAIL_DELIVERY_FAILED"))
                .andExpect(jsonPath("$.detail").value("No se pudo enviar el correo. Intenta de nuevo."));

        assertThat(accountExists(email)).as("the account is not erased by the failed send").isTrue();
        assertThat(isVerified(email)).isFalse();
        assertThat(transport.count()).isZero();
    }

    @Test
    @DisplayName("CP-RF13-14: changing the email restarts the verification and sends a new link")
    void changingTheEmailRestartsTheVerification() throws Exception {
        withMailbox();
        String email = uniqueEmail("cambio");
        String bearer = "Bearer " + token(auxiliar());

        MvcResult created = createStaff(bearer, email)
                .andExpect(status().isCreated())
                .andReturn();
        Integer id = JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        confirm(CapturingJavaMailSenderFactory.tokenOf(transport.latestTo(email).orElseThrow()))
                .andExpect(status().isOk());
        assertThat(isVerified(email)).isTrue();
        int messagesBeforeChange = transport.count();

        String nextEmail = uniqueEmail("cambio-nuevo");
        mockMvc.perform(put("/api/v1/staff/{id}", id)
                        .header(HttpHeaders.AUTHORIZATION, bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Persona de prueba","email":"%s"}
                                """.formatted(nextEmail)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(nextEmail))
                .andExpect(jsonPath("$.emailVerified").value(false));

        assertThat(isVerified(nextEmail)).isFalse();
        assertThat(transport.count()).isEqualTo(messagesBeforeChange + 1);
        assertThat(transport.latestTo(nextEmail)).isPresent();

        // Only the name changes: the verification stays and no mail leaves.
        confirm(CapturingJavaMailSenderFactory.tokenOf(transport.latestTo(nextEmail).orElseThrow()))
                .andExpect(status().isOk());
        int messagesBeforeRename = transport.count();

        mockMvc.perform(put("/api/v1/staff/{id}", id)
                        .header(HttpHeaders.AUTHORIZATION, bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Persona renombrada","email":"%s"}
                                """.formatted(nextEmail)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.emailVerified").value(true));

        assertThat(transport.count()).isEqualTo(messagesBeforeRename);
    }

    @Test
    @DisplayName("S5: changing the email without a mailbox keeps the account verified")
    void changingTheEmailWithoutAMailboxKeepsTheVerification() throws Exception {
        withoutMailbox();
        String bearer = "Bearer " + token(auxiliar());
        String email = uniqueEmail("cambio-sin-buzon");
        MvcResult created = createStaff(bearer, email).andExpect(status().isCreated()).andReturn();
        Integer id = JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        String next = uniqueEmail("cambio-sin-buzon-nuevo");
        mockMvc.perform(put("/api/v1/staff/{id}", id)
                        .header(HttpHeaders.AUTHORIZATION, bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Persona de prueba","email":"%s"}
                                """.formatted(next)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(next))
                .andExpect(jsonPath("$.emailVerified").value(true));

        assertThat(isVerified(next)).isTrue();
        assertThat(transport.count()).as("no mail leaves without a mailbox").isZero();
        loginAttempt(next).andExpect(status().isOk()).andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    @DisplayName("S5: an unknown token answers 400 and a blank one is a validation error")
    void unknownAndBlankTokensAnswerBadRequest() throws Exception {
        mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"%s\"}".formatted(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EMAIL_VERIFICATION_TOKEN"));

        mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.detail").value("El enlace de verificación es obligatorio."));
    }
}
