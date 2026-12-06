package co.edu.unipamplona.villadent.modules.assistants.infrastructure.web;

import co.edu.unipamplona.villadent.support.TestAuthorities;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/**
 * Una clínica no ve ni escribe el perfil de la auxiliar de otra, ni en el perfil propio ni
 * en «Nuestro equipo» (S1, S5), y un comando rechazado no toca ninguna fila.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
class AssistantTenantIsolationIntegrationTest {

    private static final String PROFILE = "/api/v1/assistants/me/profile";
    private static final String PUBLIC = "/api/v1/public/assistants";
    private static final String CLINIC_A = "aux-tenant-a";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;

    long clinicA;
    long clinicB;
    long userA;
    long userB;
    /** Unique per run: the database is shared by every test of the context. */
    String firstNameA;
    String firstNameB;
    String nameA;
    String nameB;

    @BeforeEach
    void seed() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        clinicA = TenantTestSupport.createClinic(db, CLINIC_A, "Clínica A", true);
        clinicB = TenantTestSupport.createClinic(db, TenantTestSupport.CLINIC_B_SLUG, "Clínica B", true);
        firstNameA = "Ana" + suffix;
        firstNameB = "Berta" + suffix;
        nameA = firstNameA + " Pérez";
        nameB = firstNameB + " Ruiz";
        userA = TenantTestSupport.createUser(db, clinicA, nameA, uniqueEmail(), "unused", "AUXILIAR");
        userB = TenantTestSupport.createUser(db, clinicB, nameB, uniqueEmail(), "unused", "AUXILIAR");
        insertProfile(clinicA, userA, firstNameA, "Pérez", "Perfil de A");
        insertProfile(clinicB, userB, firstNameB, "Ruiz", "Perfil de B");
    }

    @Test
    @DisplayName("CP-RF11-15: each clinic reads only its own assistant profile")
    void readsOnlyItsOwnProfile() throws Exception {
        mvc.perform(get(PROFILE).with(as(userA, clinicA)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.firstName").value(firstNameA));
        mvc.perform(get(PROFILE).with(as(userB, clinicB)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.firstName").value(firstNameB));
    }

    @Test
    @DisplayName("CP-RF11-16: «Nuestro equipo» lists the assistants of the clinic of the request only")
    void publicTeamIsPerClinic() throws Exception {
        mvc.perform(get(PUBLIC).header(HttpHeaders.HOST, "localhost")
                        .header("X-Clinic-Slug", TenantTestSupport.CLINIC_B_SLUG))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.name == '" + nameB + "')].description")
                        .value(hasItem("Perfil de B")))
                .andExpect(jsonPath("$[?(@.name == '" + nameA + "')]").isEmpty())
                .andExpect(jsonPath("$..userId").isEmpty())
                .andExpect(jsonPath("$..photoPublicId").isEmpty());
    }

    @Test
    @DisplayName("CP-RF11-15: a token of one clinic cannot write the profile of another")
    void rejectsCrossClinicWrites() throws Exception {
        String before = fingerprint();
        mvc.perform(put(PROFILE).with(as(userA, clinicA))
                        .header("X-Clinic-Slug", TenantTestSupport.CLINIC_B_SLUG)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"firstName":"Intrusa","firstSurname":"Intrusa","description":"Intrusa"}
                                """))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.detail").value("No puedes acceder a otra clínica."));
        assertThat(fingerprint()).isEqualTo(before);
    }

    private RequestPostProcessor as(long userId, long clinicId) {
        return jwt().jwt(token -> token.claim("userId", userId).claim("role", "AUXILIAR").claim("clinicId", clinicId))
                .authorities(TestAuthorities.of("AUXILIAR"));
    }

    private static String uniqueEmail() {
        return UUID.randomUUID() + "@example.test";
    }

    private long insertProfile(long clinicId, long userId, String firstName, String surname, String description) {
        return db.queryForObject("""
                INSERT INTO auxiliares (id_clinica, id_usuario, primer_nombre, primer_apellido, descripcion)
                VALUES (?, ?, ?, ?, ?)
                RETURNING id_auxiliar
                """, Long.class, clinicId, userId, firstName, surname, description);
    }

    private String fingerprint() {
        return db.queryForObject(
                "SELECT md5(string_agg(a::text, '|' ORDER BY a.id_auxiliar)) FROM auxiliares a", String.class);
    }
}
