package co.edu.unipamplona.villadent;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.shared.tenancy.ClinicScopedDataSource;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.jdbc.DataSourceBuilder;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.PlatformTransactionManager;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * PostgreSQL for the integration suite.
 *
 * <p>Every application context gets its own container, because each cached context
 * must start from an empty database: several suites create the same clinic, the same
 * weekday shifts or count rows of a table, and running them against one shared
 * database makes them see each other's rows.
 *
 * <p>Inside that container the suite must exercise row level security for real, so
 * the application pool connects as {@code agendapro_app} (no BYPASSRLS) and the
 * platform pool as {@code agendapro_platform} (BYPASSRLS). Flyway runs as the
 * container superuser, which owns the tables and therefore can migrate them; the
 * superuser also bypasses row level security, which is what the fixtures need.
 *
 * <p>These beans replace the ones declared by
 * {@code shared.tenancy.DataSourceConfiguration} by name, so the test properties
 * file enables bean definition overriding for the test suite only.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

    private static final String APP_USER = "agendapro_app";
    private static final String APP_PASSWORD = "test-app-password";
    private static final String PLATFORM_USER = "agendapro_platform";
    private static final String PLATFORM_PASSWORD = "test-platform-password";

    /**
     * Pinned to the same major as Desarrollo/backend/docker-compose.yml, so tests
     * and the dev database cannot drift apart; {@code latest} would change the
     * PostgreSQL version under the suite whenever Docker pulls again.
     */
    @Bean
    public PostgreSQLContainer postgresContainer() {
        PostgreSQLContainer container = new PostgreSQLContainer(
                        DockerImageName.parse("postgres:17-alpine"))
                // A context opens three pools (application, platform and fixtures),
                // so leave headroom over the default 100 connections.
                .withCommand("postgres", "-c", "max_connections=300")
                .withInitScript("db/test-db-roles.sql");
        container.start();
        return container;
    }

    /** Application pool: row level security applies to every query. */
    @Bean
    @Primary
    public DataSource dataSource(
            @Qualifier("postgresContainer") PostgreSQLContainer container,
            Flyway flyway) {
        return new ClinicScopedDataSource(pool(container, APP_USER, APP_PASSWORD));
    }

    /** Platform pool: bypasses row level security (spec section 4.3). */
    @Bean
    public DataSource platformDataSource(
            @Qualifier("postgresContainer") PostgreSQLContainer container,
            Flyway flyway) {
        return pool(container, PLATFORM_USER, PLATFORM_PASSWORD);
    }

    @Bean
    public JdbcTemplate platformJdbcTemplate(
            @Qualifier("platformDataSource") DataSource platformDataSource) {
        return new JdbcTemplate(platformDataSource);
    }

    @Bean
    public PlatformTransactionManager platformTransactionManager(
            @Qualifier("platformDataSource") DataSource platformDataSource) {
        return new DataSourceTransactionManager(platformDataSource);
    }

    /**
     * Fixtures write and read every clinic and replay migrations, so they need the
     * owner connection: it owns the tables and a superuser bypasses row level
     * security. The application code keeps using the restricted pool.
     */
    @Bean
    @Primary
    public JdbcTemplate fixtureJdbcTemplate(
            @Qualifier("ownerDataSource") DataSource ownerDataSource) {
        return new JdbcTemplate(ownerDataSource);
    }

    /** Owner (container superuser) connection, used only to migrate and drop. */
    @Bean
    public DataSource ownerDataSource(
            @Qualifier("postgresContainer") PostgreSQLContainer container) {
        return pool(container, container.getUsername(), container.getPassword());
    }

    /**
     * Migrates here and not through {@code FlywayAutoConfiguration}: the suite
     * declares its own pools, so nothing would create and run the migration
     * initializer before Hibernate validates the schema. Receiving this bean in the
     * pool factories orders the migration before the first connection.
     */
    @Bean
    public Flyway flyway(@Qualifier("ownerDataSource") DataSource ownerDataSource) {
        Flyway flyway = Flyway.configure()
                .dataSource(ownerDataSource)
                .locations("classpath:db/migration")
                .load();
        flyway.migrate();
        return flyway;
    }

    /**
     * Every integration context starts with the default clinic's WhatsApp credentials:
     * the public challenge resolves the clinic business number and the webhook resolves
     * the clinic by phone number id. The demo seeder is profile-gated, so the suite
     * seeds them here instead.
     */
    @Bean
    public ApplicationRunner defaultClinicWhatsAppCredentials(
            @Qualifier("platformJdbcTemplate") JdbcTemplate platform,
            CredentialCipher cipher,
            @Value("${app.credentials-key:}") String credentialsKey) {
        if (credentialsKey.isBlank()) {
            return args -> {
            };
        }
        return args -> platform.update("""
                INSERT INTO credenciales_whatsapp
                    (id_clinica, phone_number_id, numero_negocio, token_cifrado,
                     plantilla_recordatorio, idioma_plantilla, activo)
                VALUES (?, ?, ?, ?, ?, 'es', TRUE)
                ON CONFLICT (id_clinica) DO UPDATE
                    SET phone_number_id = EXCLUDED.phone_number_id,
                        numero_negocio = EXCLUDED.numero_negocio,
                        activo = TRUE
                """,
                TenantContext.DEFAULT_CLINIC_ID, "demo-phone-number-id", "573160992256",
                cipher.encrypt(TenantContext.DEFAULT_CLINIC_ID, "test-token"), "recordatorio_cita");
    }

    private static DataSource pool(
            PostgreSQLContainer container, String username, String password) {
        return DataSourceBuilder.create()
                .driverClassName("org.postgresql.Driver")
                .url(container.getJdbcUrl())
                .username(username)
                .password(password)
                .build();
    }
}
