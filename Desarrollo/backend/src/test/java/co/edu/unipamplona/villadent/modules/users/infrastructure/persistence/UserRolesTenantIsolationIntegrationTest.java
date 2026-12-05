package co.edu.unipamplona.villadent.modules.users.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.support.ClinicOneTenantExtension;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import java.util.UUID;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@ExtendWith(ClinicOneTenantExtension.class)
class UserRolesTenantIsolationIntegrationTest {

    @Autowired
    @Qualifier("fixtureJdbcTemplate")
    private JdbcTemplate fixtures;

    @Autowired
    @Qualifier("dataSource")
    private DataSource appDataSource;

    private JdbcTemplate db;

    @Autowired
    @Qualifier("platformJdbcTemplate")
    private JdbcTemplate platformJdbc;

    @BeforeEach
    void setUp() {
        db = new JdbcTemplate(appDataSource);
    }

    @Test
    @DisplayName("V33: usuario_roles is isolated per clinic and rejects an exclusive platform role")
    void rolesAreScopedToTheirClinic() {
        long clinicA = TenantTestSupport.createClinic(fixtures, "roles-a-" + UUID.randomUUID(), "Roles A", true);
        long clinicB = TenantTestSupport.createClinic(fixtures, "roles-b-" + UUID.randomUUID(), "Roles B", true);

        long userA = TenantContext.callWith(clinicA, () -> TenantTestSupport.createUser(
                fixtures, clinicA, "Admin A", "admin-a-" + UUID.randomUUID() + "@villadent.co",
                "hash", "ADMIN"));
        long userB = TenantContext.callWith(clinicB, () -> TenantTestSupport.createUser(
                fixtures, clinicB, "Admin B", "admin-b-" + UUID.randomUUID() + "@villadent.co",
                "hash", "ADMIN"));

        TenantContext.runWith(clinicA, () -> {
            assertThat(db.queryForObject(
                    "select current_setting('app.clinic_id', true)", String.class))
                    .isEqualTo(String.valueOf(clinicA));
            assertThat(roleCount(userA)).isEqualTo(1);
            assertThat(roleCount(userB)).isZero();
            assertThatThrownBy(() -> db.update("""
                    insert into usuario_roles (id_usuario, id_rol)
                    select ?, id_rol from roles where nombre_rol = 'PLATAFORMA'
                    """, userA))
                    .isInstanceOf(DataAccessException.class)
                    .hasMessageContaining("PLATAFORMA");
        });

        TenantContext.runWith(clinicB, () -> {
            assertThat(roleCount(userA)).isZero();
            assertThat(roleCount(userB)).isEqualTo(1);
        });

        assertThat(platformJdbc.queryForObject(
                "select count(*) from usuario_roles where id_usuario = ?", Integer.class, userB))
                .isEqualTo(1);
    }

    private int roleCount(long userId) {
        return db.queryForObject(
                "select count(*) from usuario_roles where id_usuario = ?", Integer.class, userId);
    }
}
