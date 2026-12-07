package co.edu.unipamplona.villadent.modules.users.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Upgrades an already populated V32 database to V33, the case the fresh-database
 * suites cannot exercise: the old single role has to survive, the column has to go,
 * and the new ADMIN catalog has to be available.
 */
@Testcontainers
class RbacMigrationUpgradeIntegrationTest {

    @Container
    private static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17-alpine")
            .withInitScript("db/test-db-roles.sql");

    @Test
    @DisplayName("V33: upgrades a populated V32 database without losing its role")
    void upgradesPopulatedV32() throws Exception {
        migrateTo("32");

        long userId;
        try (Connection connection = connection(); Statement statement = connection.createStatement()) {
            long clinicId;
            try (ResultSet result = statement.executeQuery("""
                    insert into clinicas (slug, nombre, nombre_corto)
                    values ('upgrade', 'Clínica upgrade', 'Upgrade')
                    returning id_clinica
                    """)) {
                result.next();
                clinicId = result.getLong(1);
            }
            try (ResultSet result = statement.executeQuery("""
                    insert into usuarios (nombre, correo, password_hash, id_rol, id_clinica)
                    values ('Auxiliar upgrade', 'auxiliar@upgrade.test', 'hash',
                            (select id_rol from roles where nombre_rol = 'AUXILIAR'), %d)
                    returning id_usuario
                    """.formatted(clinicId))) {
                result.next();
                userId = result.getLong(1);
            }
        }

        migrateTo(null);

        try (Connection connection = connection(); Statement statement = connection.createStatement()) {
            try (ResultSet result = statement.executeQuery("""
                    select count(*) from usuario_roles ur
                    join roles r on r.id_rol = ur.id_rol
                    where ur.id_usuario = %d and r.nombre_rol = 'AUXILIAR'
                    """.formatted(userId))) {
                result.next();
                assertThat(result.getInt(1)).isEqualTo(1);
            }
            try (ResultSet result = statement.executeQuery(
                    "select count(*) from roles where nombre_rol = 'ADMIN'")) {
                result.next();
                assertThat(result.getInt(1)).isEqualTo(1);
            }
            try (ResultSet result = statement.executeQuery("""
                    select count(*) from information_schema.columns
                    where table_schema = 'public' and table_name = 'usuarios' and column_name = 'id_rol'
                    """)) {
                result.next();
                assertThat(result.getInt(1)).isZero();
            }
        }
    }

    private static void migrateTo(String version) {
        var configuration = Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .locations("classpath:db/migration");
        if (version != null) {
            configuration.target(MigrationVersion.fromVersion(version));
        }
        configuration.load().migrate();
    }

    private static Connection connection() throws Exception {
        return DriverManager.getConnection(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
    }
}
