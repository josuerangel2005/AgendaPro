package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicImagePurger;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/**
 * CP-RF16-06/07/08: only the platform role deletes a suspended clinic, after exporting
 * its complete data, and the purge removes every clinic-owned row while the tombstone
 * keeps the slug reserved.
 */
@Import({TestcontainersConfiguration.class, RF16ClinicOffboardingIntegrationTest.RecordingPurgerConfig.class})
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.platform.reserved-hosts=rpi-edge-node.taile6a422.ts.net"
})
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class RF16ClinicOffboardingIntegrationTest {

    private static final String PASSWORD = "clave-segura";
    private static final int BRANCH_MONDAY = 1;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate db;

    @Autowired
    private UserRepository users;

    @Autowired
    private PasswordHasher passwordHasher;

    private String platformToken;

    @BeforeEach
    void setUp() throws Exception {
        RecordingPurger.reset();
        platformToken = platformLogin();
    }

    @Test
    @DisplayName("CP-RF16-06: deleting a clinic without a session returns 401")
    void unauthenticatedDeletionIsRejected() throws Exception {
        String slug = uniqueSlug("rf16-401");
        long clinicId = createClinicWithData(slug, false);

        mockMvc.perform(delete("/api/v1/platform/clinics/{id}", clinicId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(deleteBody(slug)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("CP-RF16-06: a clinic administrator cannot delete or export another clinic")
    void nonPlatformRoleIsForbidden() throws Exception {
        String slug = uniqueSlug("rf16-403");
        long clinicId = createClinicWithData(slug, true);
        String email = "admin-" + slug + "@example.com";
        TenantTestSupport.createUser(db, clinicId, "Administradora", email,
                passwordHasher.hash(PASSWORD), Role.ADMIN.name());
        String adminToken = TenantTestSupport.login(mockMvc, slug, email, PASSWORD);

        mockMvc.perform(delete("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(deleteBody(slug)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/platform/clinics/{id}/export", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(adminToken)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("CP-RF16-06: deleting an active clinic is rejected with 409")
    void activeClinicCannotBeDeleted() throws Exception {
        String slug = uniqueSlug("rf16-activa");
        long clinicId = createClinicWithData(slug, true);

        mockMvc.perform(delete("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(deleteBody(slug)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CLINIC_ACTIVE"))
                .andExpect(jsonPath("$.detail").value("Suspende la clínica antes de eliminarla."));

        assertThat(countForTable("clinicas", clinicId)).isEqualTo(1);
    }

    @Test
    @DisplayName("CP-RF16-06: deleting a suspended clinic returns 204")
    void suspendedClinicIsDeleted() throws Exception {
        String slug = uniqueSlug("rf16-suspendida");
        long clinicId = createClinicWithData(slug, false);

        mockMvc.perform(delete("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(deleteBody(slug)))
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("CP-RF16-07: the platform exports the complete clinic data without secrets")
    void exportCarriesTheCompleteClinicWithoutSecrets() throws Exception {
        String slug = uniqueSlug("rf16-export");
        long clinicId = createClinicWithData(slug, false);
        String passwordHash = db.queryForObject(
                "select password_hash from usuarios where id_clinica = ? and correo like 'auxiliar-%'",
                String.class, clinicId);
        String patientName = db.queryForObject(
                "select nombre_completo from pacientes where id_clinica = ?", String.class, clinicId);

        MvcResult result = mockMvc.perform(get("/api/v1/platform/clinics/{id}/export", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        containsString("clinica-" + slug + ".json")))
                .andExpect(jsonPath("$.id").value(clinicId))
                .andExpect(jsonPath("$.slug").value(slug))
                .andExpect(jsonPath("$.patients[0].fullName").value(patientName))
                .andExpect(jsonPath("$.staff[0].email").value(containsString("auxiliar-")))
                .andExpect(jsonPath("$.schedule.length()").value(org.hamcrest.Matchers.greaterThan(0)))
                .andExpect(jsonPath("$.procedures.length()").value(1))
                .andReturn();

        String body = result.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(body).doesNotContain(passwordHash);
        assertThat(body).doesNotContain("password");
        assertThat(body).doesNotContain("totp_secret");
        assertThat(body).doesNotContain("token_gestion_hash");
        assertThat(body).doesNotContain("token_confirmacion_hash");
        assertThat(body).doesNotContain("secreto_cifrado");
        assertThat(body).doesNotContain("token_cifrado");
    }

    @Test
    @DisplayName("CP-RF16-08: a wrong slug cannot confirm the deletion")
    void wrongSlugIsRejected() throws Exception {
        String slug = uniqueSlug("rf16-slug");
        long clinicId = createClinicWithData(slug, false);

        mockMvc.perform(delete("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(deleteBody("slug-equivocado")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CLINIC_SLUG_MISMATCH"))
                .andExpect(jsonPath("$.detail").value("El slug no coincide con la clínica."));

        assertThat(countForTable("clinicas", clinicId)).isEqualTo(1);
    }

    @Test
    @DisplayName("CP-RF16-08: deletion purges every clinic table, keeps the tombstone and leaves other clinics untouched")
    void deletionPurgesEveryClinicTableAndKeepsOtherClinics() throws Exception {
        String slug = uniqueSlug("rf16-purga");
        long clinicId = createClinicWithData(slug, false);
        String otherSlug = uniqueSlug("rf16-otra");
        long otherClinicId = createClinicWithData(otherSlug, true);

        Map<String, Integer> otherBefore = countsByTable(otherClinicId);
        long usersOfClinic = countForTable("usuarios", clinicId);
        assertThat(usersOfClinic).isPositive();

        mockMvc.perform(delete("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(deleteBody(slug)))
                .andExpect(status().isNoContent());

        for (String table : PlatformClinicRepository.CLINIC_SCOPED_TABLES) {
            if ("clinicas".equals(table)) {
                continue;
            }
            assertThat(countForTable(table, clinicId))
                    .as("rows left in %s for the deleted clinic", table)
                    .isZero();
        }

        Map<String, Object> tombstone = db.queryForMap("""
                select activa, eliminada_en, nombre, nombre_corto, direccion, telefono, whatsapp
                  from clinicas where id_clinica = ?
                """, clinicId);
        assertThat(tombstone.get("activa")).isEqualTo(false);
        assertThat(tombstone.get("eliminada_en")).isNotNull();
        assertThat(tombstone.get("nombre")).isEqualTo("Clínica eliminada");
        assertThat(tombstone.get("nombre_corto")).isEqualTo("Eliminada");
        assertThat(tombstone.get("direccion")).isNull();
        assertThat(tombstone.get("telefono")).isNull();
        assertThat(tombstone.get("whatsapp")).isNull();

        Integer roles = db.queryForObject("""
                select count(*) from usuario_roles ur
                  join usuarios u on u.id_usuario = ur.id_usuario
                 where u.id_clinica = ?
                """, Integer.class, clinicId);
        assertThat(roles).isZero();

        assertThat(countsByTable(otherClinicId)).isEqualTo(otherBefore);

        assertThat(RecordingPurger.galleryPublicIds).contains("gallery-" + slug);
        assertThat(RecordingPurger.assistantPublicIds).contains("assistant-" + slug);
        assertThat(RecordingPurger.dentistPublicIds).contains("dentist-" + slug);
    }

    @Test
    @DisplayName("CP-RF16-08: a deleted clinic's slug stays reserved and the clinic never resolves again")
    void deletedClinicSlugStaysReservedAndDoesNotResolve() throws Exception {
        String slug = uniqueSlug("rf16-reserva");
        long clinicId = createClinicWithData(slug, false);

        mockMvc.perform(delete("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(deleteBody(slug)))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/v1/platform/clinics")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody(slug)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CLINIC_SLUG_TAKEN"));

        mockMvc.perform(get("/api/v1/public/clinic").header("X-Clinic-Slug", slug))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clinic_not_found"));
    }

    @Test
    @DisplayName("CP-RF16-08: the purge covers every table that carries id_clinica")
    void purgeCoversEveryTableWithClinicColumn() throws Exception {
        Set<String> tables = Set.copyOf(db.queryForList("""
                select table_name
                  from information_schema.columns
                 where table_schema = 'public' and column_name = 'id_clinica'
                """, String.class));

        assertThat(tables).isEqualTo(PlatformClinicRepository.CLINIC_SCOPED_TABLES);

        String slug = uniqueSlug("rf16-cobertura");
        long clinicId = createClinicWithData(slug, false);
        purgeClinic(slug, clinicId);

        for (String table : tables) {
            if ("clinicas".equals(table)) {
                continue;
            }
            assertThat(countForTable(table, clinicId))
                    .as("rows left in %s for the purged clinic", table)
                    .isZero();
        }
    }

    @Test
    @DisplayName("CP-RF16-08: a deleted clinic cannot be reactivated through the platform API")
    void deletedClinicCannotBeReactivated() throws Exception {
        String slug = uniqueSlug("rf16-reactivar");
        long clinicId = createClinicWithData(slug, false);
        purgeClinic(slug, clinicId);

        mockMvc.perform(patch("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":true}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clinic_not_found"));

        Boolean active = db.queryForObject(
                "select activa from clinicas where id_clinica = ?", Boolean.class, clinicId);
        assertThat(active).isFalse();
    }

    @Test
    @DisplayName("CP-RF16-08: a deleted clinic cannot receive a custom domain through the platform API")
    void deletedClinicCannotReceiveCustomDomain() throws Exception {
        String slug = uniqueSlug("rf16-dominio");
        long clinicId = createClinicWithData(slug, false);
        purgeClinic(slug, clinicId);

        mockMvc.perform(patch("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"customDomain\":\"nuevo-" + slug + ".example.com\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clinic_not_found"));

        assertThat(countForTable("dominios_clinica", clinicId)).isZero();
    }

    @Test
    @DisplayName("CP-RF16-08: a deleted clinic never resolves on the public site")
    void deletedClinicDoesNotResolvePublicly() throws Exception {
        String slug = uniqueSlug("rf16-publico");
        long clinicId = createClinicWithData(slug, false);
        purgeClinic(slug, clinicId);

        mockMvc.perform(get("/api/v1/public/clinic").header("X-Clinic-Slug", slug))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clinic_not_found"));
    }

    @Test
    @DisplayName("CP-RF16-08: deleting the same clinic twice returns 404")
    void repeatedDeletionReturnsNotFound() throws Exception {
        String slug = uniqueSlug("rf16-doble");
        long clinicId = createClinicWithData(slug, false);
        purgeClinic(slug, clinicId);

        mockMvc.perform(delete("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(deleteBody(slug)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clinic_not_found"));
    }

    @Test
    @DisplayName("CP-RF16-08: deleting an unknown clinic returns 404")
    void unknownClinicDeletionReturnsNotFound() throws Exception {
        mockMvc.perform(delete("/api/v1/platform/clinics/{id}", 999_999L)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(deleteBody("no-existe")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clinic_not_found"));
    }

    @Test
    @DisplayName("CP-RF16-08: a staff session issued before deletion is rejected afterwards")
    void staffSessionIssuedBeforeDeletionIsRejected() throws Exception {
        String slug = uniqueSlug("rf16-sesion");
        long clinicId = createClinicWithData(slug, true);
        String email = "admin-" + slug + "@example.com";
        TenantTestSupport.createUser(db, clinicId, "Administradora", email,
                passwordHasher.hash(PASSWORD), Role.ADMIN.name());
        String staffToken = TenantTestSupport.login(mockMvc, slug, email, PASSWORD);

        db.update("update clinicas set activa = false where id_clinica = ?", clinicId);
        purgeClinic(slug, clinicId);

        mockMvc.perform(get("/api/v1/clinic/settings")
                        .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(staffToken)))
                .andExpect(status().isUnauthorized());
    }

    private long createClinicWithData(String slug, boolean active) {
        long clinicId = TenantTestSupport.createClinic(db, slug, "Clínica " + slug, active);
        String email = "auxiliar-" + slug + "@example.com";
        long userId = TenantTestSupport.createUser(db, clinicId, "Auxiliar " + slug, email,
                passwordHasher.hash(PASSWORD), Role.AUXILIAR.name());
        long dentistId = TenantTestSupport.createDentist(db, clinicId, "Dr. " + slug);
        TenantTestSupport.createDentistSchedule(db, clinicId, dentistId);
        long procedureId = TenantTestSupport.createProcedure(db, clinicId, "Limpieza " + slug, 30);
        TenantTestSupport.linkProcedure(db, clinicId, procedureId, dentistId);
        String phone = TenantTestSupport.uniquePhone();
        long patientId = TenantTestSupport.createPatient(db, clinicId, "Paciente " + slug, phone);
        long appointmentId = TenantTestSupport.createAppointment(db, clinicId, patientId, dentistId,
                procedureId, nextWorkingDay(), LocalTime.of(9, 0), "C-" + shortCode(), "PENDIENTE");

        db.update("""
                insert into dominios_clinica (dominio, id_clinica, verificado)
                values (?, ?, true)
                """, "dominio-" + slug + ".example.com", clinicId);
        db.update("""
                insert into imagenes_clinica (id_clinica, url, public_id, texto_alternativo, orden, activa)
                values (?, ?, ?, 'Foto', 0, true)
                """, clinicId, "https://res.cloudinary.com/demo/" + slug,
                "gallery-" + slug);
        db.update("update odontologos set foto_public_id = ?, foto_url = ? where id_odontologo = ?",
                "dentist-" + slug, "https://res.cloudinary.com/demo/" + slug + "-dentist", dentistId);
        db.update("""
                insert into auxiliares
                    (id_clinica, id_usuario, primer_nombre, primer_apellido, foto_url, foto_public_id, activo)
                values (?, ?, 'Auxiliar', ?, ?, ?, true)
                """, clinicId, userId, slug,
                "https://res.cloudinary.com/demo/" + slug + "-assistant", "assistant-" + slug);
        db.update("""
                insert into autorizaciones_datos_personales
                    (id_clinica, id_paciente, id_cita, whatsapp, version_politica, otorgado_en)
                values (?, ?, ?, true, 'v1', now())
                """, clinicId, patientId, appointmentId);
        return clinicId;
    }

    private Map<String, Integer> countsByTable(long clinicId) {
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (String table : PlatformClinicRepository.CLINIC_SCOPED_TABLES) {
            counts.put(table, countForTable(table, clinicId));
        }
        return counts;
    }

    private int countForTable(String table, long clinicId) {
        Integer count = db.queryForObject(
                "select count(*) from " + table + " where id_clinica = ?", Integer.class, clinicId);
        return count == null ? 0 : count;
    }

    private void purgeClinic(String slug, long clinicId) throws Exception {
        mockMvc.perform(delete("/api/v1/platform/clinics/{id}", clinicId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(deleteBody(slug)))
                .andExpect(status().isNoContent());
    }

    private String platformLogin() throws Exception {
        String email = TenantTestSupport.uniqueEmail("plataforma-rf16");
        users.save(User.create("Administrador de plataforma", email,
                passwordHasher.hash(PASSWORD), Role.PLATAFORMA));
        return TenantTestSupport.login(mockMvc, null, email, PASSWORD);
    }

    private String deleteBody(String slug) {
        return "{\"confirmSlug\":\"" + slug + "\"}";
    }

    private String createBody(String slug) {
        return """
                {"slug":"%s","name":"Nueva clínica","shortName":"Nueva","appointmentPrefix":"ZZ",
                 "firstAssistant":{"name":"Auxiliar","email":"%s","password":"%s"}}
                """.formatted(slug, TenantTestSupport.uniqueEmail("nueva-" + slug), PASSWORD);
    }

    private static LocalDate nextWorkingDay() {
        LocalDate date = LocalDate.now().plusDays(1);
        while (date.getDayOfWeek().getValue() > 5) {
            date = date.plusDays(1);
        }
        return date;
    }

    private static String uniqueSlug(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8);
    }

    private static String shortCode() {
        return UUID.randomUUID().toString().substring(0, 6).toUpperCase();
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class RecordingPurgerConfig {

        @Bean
        @Primary
        ClinicImagePurger recordingImagePurger() {
            return new RecordingPurger();
        }
    }

    static final class RecordingPurger implements ClinicImagePurger {

        static List<String> galleryPublicIds;
        static List<String> assistantPublicIds;
        static List<String> dentistPublicIds;

        static void reset() {
            galleryPublicIds = List.of();
            assistantPublicIds = List.of();
            dentistPublicIds = List.of();
        }

        @Override
        public void purge(List<String> galleryPublicIds, List<String> assistantPublicIds,
                List<String> dentistPublicIds) {
            RecordingPurger.galleryPublicIds = List.copyOf(galleryPublicIds);
            RecordingPurger.assistantPublicIds = List.copyOf(assistantPublicIds);
            RecordingPurger.dentistPublicIds = List.copyOf(dentistPublicIds);
        }
    }
}
