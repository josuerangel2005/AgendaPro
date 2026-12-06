package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * Pins the JSON contract agreed in {@code Desarrollo/docs/saas-contrato-6.0.md}
 * (sections 2 and 5) against a real request to the public clinic endpoint.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
class PublicClinicContractTest {

    private static final String ENDPOINT = "/api/v1/public/clinic";
    private static final String CLINIC_SLUG_HEADER = "X-Clinic-Slug";
    private static final String CLINIC_SLUG = "villadent";

    private static final Set<String> TOP_LEVEL_KEYS = Set.of(
            "slug", "name", "shortName", "address", "phone", "whatsapp", "timeZone",
            "countryCode", "schedule", "branding", "gallery", "privacyPolicy");
    // S2 widens the branding object on purpose: the tab icon arrives with the favicon
    // upload endpoint and the public site reads it from here.
    private static final Set<String> BRANDING_KEYS = Set.of(
            "logoUrl", "logoDarkUrl", "primaryColor", "accentColor", "siteDescription", "faviconUrl");
    private static final Set<String> SHIFT_KEYS = Set.of("name", "start", "end");

    private static final Pattern HH_MM = Pattern.compile("^\\d{2}:\\d{2}$");
    private static final Pattern HEX_COLOR = Pattern.compile("^#[0-9a-fA-F]{6}$");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper json;

    @Test
    @DisplayName("CP-RF14-01: GET /api/v1/public/clinic returns exactly the agreed fields and types")
    void returnsExactlyTheAgreedFieldsAndTypes() throws Exception {
        String body = mockMvc.perform(get(ENDPOINT).header(CLINIC_SLUG_HEADER, CLINIC_SLUG))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        Map<String, Object> clinic = json.readValue(body, new TypeReference<Map<String, Object>>() {
        });

        assertThat(clinic.keySet()).as("top-level keys").containsExactlyInAnyOrderElementsOf(TOP_LEVEL_KEYS);
        assertThat(clinic.get("slug")).as("slug").isEqualTo(CLINIC_SLUG);
        for (String field : List.of("slug", "name", "shortName", "address", "phone",
                "whatsapp", "timeZone", "countryCode")) {
            assertThat(clinic.get(field)).as(field).isInstanceOfSatisfying(
                    String.class, text -> assertThat(text).as(field).isNotBlank());
        }
        // The contract allows null when the clinic never configured it; the seeded
        // clinic has one, so a non-string here means the mapping broke.
        assertThat(clinic.get("privacyPolicy")).as("privacyPolicy").isInstanceOf(String.class);

        Object scheduleValue = clinic.get("schedule");
        assertThat(scheduleValue).as("schedule").isInstanceOf(List.class);
        List<Map<String, Object>> schedule = asObjectList(scheduleValue);
        assertThat(schedule).as("schedule").isNotEmpty();
        for (Map<String, Object> day : schedule) {
            assertThat(day.keySet()).as("schedule entry keys").containsExactlyInAnyOrder("dayOfWeek", "shifts");
            assertThat(day.get("dayOfWeek")).as("dayOfWeek").isInstanceOfSatisfying(
                    Integer.class, dayOfWeek -> assertThat(dayOfWeek).as("dayOfWeek").isBetween(1, 7));

            Object shiftsValue = day.get("shifts");
            assertThat(shiftsValue).as("shifts").isInstanceOf(List.class);
            for (Map<String, Object> shift : asObjectList(shiftsValue)) {
                assertThat(shift.keySet()).as("shift keys").containsExactlyInAnyOrderElementsOf(SHIFT_KEYS);
                assertThat(shift.get("name")).as("shift name").isInstanceOfSatisfying(
                        String.class, name -> assertThat(name).as("shift name").isNotBlank());
                assertThat(shift.get("start")).as("shift start").isInstanceOfSatisfying(
                        String.class, start -> assertThat(start).as("shift start").matches(HH_MM));
                assertThat(shift.get("end")).as("shift end").isInstanceOfSatisfying(
                        String.class, end -> assertThat(end).as("shift end").matches(HH_MM));
            }
        }

        Object brandingValue = clinic.get("branding");
        assertThat(brandingValue).as("branding").isInstanceOf(Map.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> branding = (Map<String, Object>) brandingValue;
        assertThat(branding.keySet()).as("branding keys").containsExactlyInAnyOrderElementsOf(BRANDING_KEYS);
        assertLogoSiteReference("branding.logoUrl", branding.get("logoUrl"));
        if (branding.get("logoDarkUrl") != null) {
            assertLogoSiteReference("branding.logoDarkUrl", branding.get("logoDarkUrl"));
        }
        assertThat(branding.get("primaryColor")).as("branding.primaryColor").isInstanceOfSatisfying(
                String.class, color -> assertThat(color).as("branding.primaryColor").matches(HEX_COLOR));
        if (branding.get("accentColor") != null) {
            assertThat(branding.get("accentColor")).as("branding.accentColor").isInstanceOfSatisfying(
                    String.class, color -> assertThat(color).as("branding.accentColor").matches(HEX_COLOR));
        }
        if (branding.get("faviconUrl") != null) {
            assertThat(branding.get("faviconUrl")).as("branding.faviconUrl").isInstanceOfSatisfying(
                    String.class, url -> assertThat(url).as("branding.faviconUrl").startsWith("https://"));
        }
        assertThat(branding.get("siteDescription")).as("branding.siteDescription")
                .isInstanceOfSatisfying(
                        String.class, text -> assertThat(text).as("branding.siteDescription").isNotBlank());
    }

    /**
     * The contract says a logo is either an absolute {@code https://} URL or a site
     * path starting with a single {@code /}; a protocol-relative {@code //host/x} is
     * rejected because the frontend would resolve it against another origin.
     */
    private static void assertLogoSiteReference(String field, Object value) {
        assertThat(value).as("%s is a string", field).isInstanceOf(String.class);
        String logo = (String) value;
        assertThat(logo.startsWith("https://") || (logo.startsWith("/") && !logo.startsWith("//")))
                .as("%s is an https:// URL or a single-slash site path but was <%s>", field, logo)
                .isTrue();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> asObjectList(Object value) {
        return (List<Map<String, Object>>) value;
    }
}
