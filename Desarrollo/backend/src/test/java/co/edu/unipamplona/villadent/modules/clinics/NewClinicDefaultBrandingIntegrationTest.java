package co.edu.unipamplona.villadent.modules.clinics;

import static org.assertj.core.api.Assertions.assertThat;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ProvisionClinicUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ProvisionClinicUseCase.ProvisionClinicCommand;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ProvisionClinicUseCase.ProvisionClinicResult;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * A clinic created from the platform panel or from the public signup is born with the
 * AgendaPro brand shown on the product site, not with an empty logo that the site would
 * fill with the old neutral mark.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
class NewClinicDefaultBrandingIntegrationTest {

    /** The mark the product site shows, served by the frontend as a public asset. */
    static final String AGENDAPRO_MARK = "/brand/agendapro-mark.png";

    @Autowired
    private ProvisionClinicUseCase provision;

    @Autowired
    @Qualifier("platformJdbcTemplate")
    private JdbcTemplate platformDb;

    @Test
    @DisplayName("Una clínica nueva nace con el logo y el favicon de AgendaPro")
    void aNewClinicIsBornWithTheAgendaProBrand() {
        String slug = "marca-" + UUID.randomUUID().toString().substring(0, 8);

        ProvisionClinicResult created = provision.provision(new ProvisionClinicCommand(
                slug, "Clínica Marca", "Marca", "MC",
                "Auxiliar Marca", "auxiliar-" + slug + "@agendapro.test", "clave-segura", null,
                Set.of(Role.ADMIN), false, false));

        Map<String, Object> branding = platformDb.queryForMap("""
                select logo_url, favicon_url
                  from configuracion_clinica
                 where id_clinica = ?
                """, created.clinic().id());

        assertThat(branding).containsEntry("logo_url", AGENDAPRO_MARK);
        assertThat(branding).containsEntry("favicon_url", AGENDAPRO_MARK);
    }
}
