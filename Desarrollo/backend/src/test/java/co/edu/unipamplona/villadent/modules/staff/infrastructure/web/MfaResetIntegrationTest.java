package co.edu.unipamplona.villadent.modules.staff.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.users.MfaTestClient;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

/**
 * The way back in for somebody who lost the phone and the recovery codes: an auxiliary
 * resets the factor of a user of their clinic and the administrator of the platform the
 * one of any clinic. After the reset the account signs in with its password again, so
 * nobody is left outside the system.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@AutoConfigureMockMvc
@ExtendWith(ClinicOneTenantExtension.class)
class MfaResetIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository users;

    @Autowired
    private PasswordHasher passwordHasher;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private User createUser(Role role) {
        return users.save(User.create(
                "Usuario con factor", MfaTestClient.uniqueEmail(role.name().toLowerCase()),
                passwordHasher.hash(MfaTestClient.PASSWORD), role));
    }

    private Map<String, Object> storedFactor(User user) {
        return jdbcTemplate.queryForMap("""
                SELECT totp_secret_cifrado, totp_activado_en FROM usuarios WHERE id_usuario = ?
                """, user.id());
    }

    private void resetWith(String token, long id) throws Exception {
        mockMvc.perform(post("/api/v1/staff/" + id + "/mfa/reset")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("Un auxiliar reinicia el factor de un usuario de su clínica y vuelve a entrar sin factor")
    void anAuxiliarResetsAUserOfTheOwnClinic() throws Exception {
        User dentist = createUser(Role.ODONTOLOGO);
        MfaTestClient.activate(mockMvc, dentist.email());
        User auxiliar = createUser(Role.ADMIN);
        String auxiliarToken = MfaTestClient.sessionToken(mockMvc, auxiliar.email());

        resetWith(auxiliarToken, dentist.id());

        assertThat(storedFactor(dentist).get("totp_secret_cifrado")).isNull();
        assertThat(storedFactor(dentist).get("totp_activado_en")).isNull();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT count(*) FROM codigos_recuperacion_mfa WHERE id_usuario = ? AND usado_en IS NULL",
                Long.class, dentist.id())).isZero();
        MfaTestClient.sessionToken(mockMvc, dentist.email());
    }

    @Test
    @DisplayName("Un odontólogo no puede reiniciar el factor de nadie")
    void anOdontologoCannotResetAnybody() throws Exception {
        User target = createUser(Role.AUXILIAR);
        MfaTestClient.activate(mockMvc, target.email());
        User dentist = createUser(Role.ODONTOLOGO);

        mockMvc.perform(post("/api/v1/staff/" + target.id() + "/mfa/reset")
                        .header(HttpHeaders.AUTHORIZATION,
                                "Bearer " + MfaTestClient.sessionToken(mockMvc, dentist.email())))
                .andExpect(status().isForbidden());

        assertThat(storedFactor(target).get("totp_activado_en")).isNotNull();
    }

    @Test
    @DisplayName("Un auxiliar no alcanza al personal de otra clínica")
    void anAuxiliarCannotResetAnotherClinic() throws Exception {
        long otherClinic = TenantTestSupport.createClinic(
                jdbcTemplate, TenantTestSupport.CLINIC_B_SLUG, "Clínica B", true);
        long foreignId = TenantTestSupport.createUser(
                jdbcTemplate, otherClinic, "Ajeno", TenantTestSupport.uniqueEmail("ajeno"),
                passwordHasher.hash(MfaTestClient.PASSWORD), Role.ODONTOLOGO.name());
        User auxiliar = createUser(Role.ADMIN);
        String auxiliarToken = MfaTestClient.sessionToken(mockMvc, auxiliar.email());

        mockMvc.perform(post("/api/v1/staff/" + foreignId + "/mfa/reset")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + auxiliarToken))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Con un reinicio anónimo el endpoint responde 401")
    void resetRequiresASession() throws Exception {
        mockMvc.perform(post("/api/v1/staff/1/mfa/reset"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("La plataforma reinicia el factor de cualquier usuario de una clínica")
    void thePlatformResetsTheFactorOfAnyClinic() throws Exception {
        User dentist = createUser(Role.ODONTOLOGO);
        MfaTestClient.activate(mockMvc, dentist.email());
        User platform = createUser(Role.PLATAFORMA);

        mockMvc.perform(post("/api/v1/platform/clinics/" + dentist.clinicId()
                                + "/staff/" + dentist.id() + "/mfa/reset")
                        .header(HttpHeaders.AUTHORIZATION,
                                "Bearer " + MfaTestClient.sessionToken(mockMvc, platform.email())))
                .andExpect(status().isNoContent());

        assertThat(storedFactor(dentist).get("totp_activado_en")).isNull();
        MfaTestClient.sessionToken(mockMvc, dentist.email());
    }

    @Test
    @DisplayName("La plataforma no puede reiniciar a un usuario que no es de la clínica indicada")
    void thePlatformNeedsTheRightClinic() throws Exception {
        User dentist = createUser(Role.ODONTOLOGO);
        long otherClinic = TenantTestSupport.createClinic(jdbcTemplate, "clinica-c", "Clínica C", true);
        User platform = createUser(Role.PLATAFORMA);

        mockMvc.perform(post("/api/v1/platform/clinics/" + otherClinic
                                + "/staff/" + dentist.id() + "/mfa/reset")
                        .header(HttpHeaders.AUTHORIZATION,
                                "Bearer " + MfaTestClient.sessionToken(mockMvc, platform.email())))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Un auxiliar de clínica no entra a la ruta de plataforma")
    void aClinicAuxiliarCannotUseThePlatformRoute() throws Exception {
        User target = createUser(Role.ODONTOLOGO);
        MfaTestClient.activate(mockMvc, target.email());
        User auxiliar = createUser(Role.AUXILIAR);

        mockMvc.perform(post("/api/v1/platform/clinics/1/staff/" + target.id() + "/mfa/reset")
                        .header(HttpHeaders.AUTHORIZATION,
                                "Bearer " + MfaTestClient.sessionToken(mockMvc, auxiliar.email())))
                .andExpect(status().isForbidden());

        assertThat(storedFactor(target).get("totp_activado_en")).isNotNull();
    }
}
