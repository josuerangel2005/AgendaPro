package co.edu.unipamplona.villadent.modules.clinics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import org.junit.jupiter.api.BeforeEach;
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

@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class ClinicSettingsHardeningIntegrationTest {

    private static final String PASSWORD = "clave-segura";
    private static final String SLUG = "settings-hardening";
    private static final String ONE_SHIFT =
            "[{\"name\":\"Mañana\",\"start\":\"09:00\",\"end\":\"11:00\"}]";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PasswordHasher passwordHasher;

    @Autowired
    private JdbcTemplate db;

    private long clinicId;
    private String token;

    @BeforeEach
    void setUp() throws Exception {
        clinicId = TenantTestSupport.createClinic(db, SLUG, "Clínica de endurecimiento", true);
        String email = TenantTestSupport.uniqueEmail(SLUG);
        TenantContext.runWith(clinicId, () -> TenantTestSupport.createUser(
                db, clinicId, "Auxiliar de endurecimiento", email,
                passwordHasher.hash(PASSWORD), "AUXILIAR"));
        token = TenantTestSupport.login(mockMvc, SLUG, email, PASSWORD);
    }

    private static String body(
            String phone, String whatsapp, String schedule, String branding, String privacyPolicy) {
        return """
                {
                  "name": "Clínica de endurecimiento",
                  "shortName": "Endurecimiento",
                  "address": "Cra. 1 #2-3",
                  "phone": %s,
                  "whatsapp": %s,
                  "timeZone": "America/Bogota",
                  "countryCode": "57",
                  "schedule": %s,
                  "branding": %s,
                  "privacyPolicy": %s,
                  "reminderTimes": {"dayBefore": "19:00", "sameDay": "09:00"}
                }
                """.formatted(json(phone), json(whatsapp), schedule, branding, json(privacyPolicy));
    }

    private static String json(String value) {
        if (value == null) {
            return "null";
        }
        StringBuilder escaped = new StringBuilder("\"");
        for (int index = 0; index < value.length(); index++) {
            char character = value.charAt(index);
            switch (character) {
                case '"' -> escaped.append("\\\"");
                case '\\' -> escaped.append("\\\\");
                default -> {
                    if (character < 0x20) {
                        escaped.append(String.format("\\u%04x", (int) character));
                    } else {
                        escaped.append(character);
                    }
                }
            }
        }
        return escaped.append('"').toString();
    }

    private static String branding(String logoUrl) {
        return "{" + jsonField("logoUrl", logoUrl) + "," + jsonField("primaryColor", "#123456") + "}";
    }

    private static String jsonField(String name, String value) {
        return json(name) + ":" + json(value);
    }

    private void saveSettings(String branding) throws Exception {
        mockMvc.perform(put("/api/v1/clinic/settings")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body("+57 300 0000000", "+57 311 1111111", dayWithShifts(ONE_SHIFT),
                                branding, "Política")))
                .andExpect(status().isOk());
    }

    private void assertSavedLogo(String logo) throws Exception {
        mockMvc.perform(get("/api/v1/clinic/settings")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.branding.logoUrl").value(logo));
        mockMvc.perform(get("/api/v1/public/clinic").header("X-Clinic-Slug", SLUG))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.branding.logoUrl").value(logo));
    }

    private static String dayWithShifts(String shifts) {
        return "[{\"dayOfWeek\":1,\"shifts\":" + shifts + "}]";
    }

    private void putSettings(String body) throws Exception {
        mockMvc.perform(put("/api/v1/clinic/settings")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CLINIC_SETTINGS"));
    }

    @Test
    @DisplayName("The settings store WhatsApp separately from the phone")
    void whatsappIsStoredSeparatelyFromPhone() throws Exception {
        String phone = "+57 300 0000000";
        String whatsapp = "+57 311 1111111";
        mockMvc.perform(put("/api/v1/clinic/settings")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(phone, whatsapp, dayWithShifts(ONE_SHIFT),
                                "{\"primaryColor\":\"#123456\",\"siteDescription\":\"Sitio\"}",
                                "Política")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phone").value(phone))
                .andExpect(jsonPath("$.whatsapp").value(whatsapp));

        mockMvc.perform(get("/api/v1/clinic/settings")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phone").value(phone))
                .andExpect(jsonPath("$.whatsapp").value(whatsapp));

        mockMvc.perform(get("/api/v1/public/clinic").header("X-Clinic-Slug", SLUG))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phone").value(phone))
                .andExpect(jsonPath("$.whatsapp").value(whatsapp));

        assertThat(db.queryForObject(
                "select telefono from clinicas where id_clinica = ?", String.class, clinicId))
                .isEqualTo(phone);
        assertThat(db.queryForObject(
                "select whatsapp from clinicas where id_clinica = ?", String.class, clinicId))
                .isEqualTo(whatsapp);
    }

    @Test
    @DisplayName("A null day in the schedule is a bad request, not a server error")
    void nullScheduleDayIsBadRequest() throws Exception {
        putSettings(body("+57 300 0000000", "+57 311 1111111", "[null]",
                "{\"primaryColor\":\"#123456\"}", "Política"));
    }

    @Test
    @DisplayName("A null shift is a bad request, not a server error")
    void nullShiftIsBadRequest() throws Exception {
        putSettings(body("+57 300 0000000", "+57 311 1111111", dayWithShifts("[null]"),
                "{\"primaryColor\":\"#123456\"}", "Política"));
    }

    @Test
    @DisplayName("Logos only accept https URLs or site-relative paths")
    void logosOnlyAcceptHttpsOrSiteRelativePaths() throws Exception {
        putSettings(body("+57 300 0000000", "+57 311 1111111", dayWithShifts(ONE_SHIFT),
                "{\"logoUrl\":\"javascript:alert(1)\",\"primaryColor\":\"#123456\"}", "Política"));

        mockMvc.perform(put("/api/v1/clinic/settings")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body("+57 300 0000000", "+57 311 1111111", dayWithShifts(ONE_SHIFT),
                                "{\"logoUrl\":\"/brand/villadent-logo.png\","
                                        + "\"primaryColor\":\"#123456\"}",
                                "Política")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.branding.logoUrl").value("/brand/villadent-logo.png"));
    }

    @Test
    @DisplayName("The privacy policy is limited to 20000 characters")
    void privacyPolicyIsLimited() throws Exception {
        String tooLong = "a".repeat(20_001);
        putSettings(body("+57 300 0000000", "+57 311 1111111", dayWithShifts(ONE_SHIFT),
                "{\"primaryColor\":\"#123456\"}", tooLong));
    }

    @Test
    @DisplayName("CP-RF14-18: rejects a logo path with control characters and keeps the saved logo")
    void rejectsLogoPathWithControlCharacters() throws Exception {
        String savedLogo = "/media/logo-villadent.png";
        saveSettings(branding(savedLogo));
        assertSavedLogo(savedLogo);

        putSettings(body("+57 300 0000000", "+57 311 1111111", dayWithShifts(ONE_SHIFT),
                branding("/media/logo-villadent\t.png"), "Política"));
        putSettings(body("+57 300 0000000", "+57 311 1111111", dayWithShifts(ONE_SHIFT),
                branding("/media/logo-villadent\n.png"), "Política"));
        putSettings(body("+57 300 0000000", "+57 311 1111111", dayWithShifts(ONE_SHIFT),
                branding(savedLogo + "\n"), "Política"));

        assertSavedLogo(savedLogo);

        saveSettings(branding(savedLogo));
        assertSavedLogo(savedLogo);
    }

    @Test
    @DisplayName("Protocol-relative logos are a bad request")
    void protocolRelativeLogosAreRejected() throws Exception {
        putSettings(body("+57 300 0000000", "+57 311 1111111", dayWithShifts(ONE_SHIFT),
                "{\"logoUrl\":\"//evil.example/logo.png\",\"primaryColor\":\"#123456\"}", "Política"));
    }
}
