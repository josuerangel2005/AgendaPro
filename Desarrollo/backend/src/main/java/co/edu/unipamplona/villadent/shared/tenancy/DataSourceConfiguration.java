package co.edu.unipamplona.villadent.shared.tenancy;

import com.zaxxer.hikari.HikariDataSource;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.jdbc.autoconfigure.DataSourceProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * Declares both database pools explicitly.
 *
 * <p>Spring Boot only auto-configures one pool, and Hibernate needs an
 * unambiguous (primary) one, so the application pool is declared here with
 * {@code @Primary} and the platform pool is declared next to it.
 *
 * <ul>
 *   <li>{@code spring.datasource.*} — the application role ({@code agendapro_app})
 *       that row level security restricts to the clinic of the request.</li>
 *   <li>{@code spring.datasource.platform.*} — the platform role
 *       ({@code agendapro_platform}), which bypasses row level security. Only the
 *       adapters that must see every clinic use it: the platform login, the
 *       platform user administration, the per-IP verification count and the
 *       manage-link clinic lookup.</li>
 * </ul>
 *
 * <p>Each pool is built as a {@link HikariDataSource}, because the pool
 * implementation names the property {@code jdbcUrl}: binding {@code url} straight
 * onto it would be silently ignored. The {@code spring.datasource.hikari.*} and
 * {@code spring.datasource.platform.hikari.*} tuning properties are bound onto
 * those beans, so pool size, timeouts and the rest are honoured.
 *
 * <p>{@link RlsRoleStartupCheck} runs when the context starts and fails fast
 * when the pools point at roles that would disable row level security or hide
 * every platform row.
 *
 * <p>The integration suite turns these pools off ({@code app.datasource.explicit-pools=false})
 * because it starts one container per application context and must point both pools
 * at that container; the property keeps that override explicit instead of relying on
 * bean definition order.
 */
@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(
        prefix = "app.datasource",
        name = "explicit-pools",
        havingValue = "true",
        matchIfMissing = true)
public class DataSourceConfiguration {

    @Bean
    @ConfigurationProperties("spring.datasource")
    public DataSourceProperties dataSourceProperties() {
        return new DataSourceProperties();
    }

    @Bean
    @ConfigurationProperties("spring.datasource.platform")
    public DataSourceProperties platformDataSourceProperties() {
        return new DataSourceProperties();
    }

    /** Application pool: row level security applies to every query. */
    @Bean
    @ConfigurationProperties("spring.datasource.hikari")
    public HikariDataSource applicationHikariDataSource(
            @Qualifier("dataSourceProperties") DataSourceProperties properties) {
        return properties.initializeDataSourceBuilder().type(HikariDataSource.class).build();
    }

    @Bean
    @Primary
    public DataSource dataSource(
            @Qualifier("applicationHikariDataSource") HikariDataSource applicationHikariDataSource) {
        return new ClinicScopedDataSource(applicationHikariDataSource);
    }

    /** Platform pool: bypasses row level security (spec section 4.3). */
    @Bean
    @ConfigurationProperties("spring.datasource.platform.hikari")
    public HikariDataSource platformHikariDataSource(
            @Qualifier("platformDataSourceProperties") DataSourceProperties properties) {
        return properties.initializeDataSourceBuilder().type(HikariDataSource.class).build();
    }

    @Bean
    public DataSource platformDataSource(
            @Qualifier("platformHikariDataSource") HikariDataSource platformHikariDataSource) {
        return platformHikariDataSource;
    }

    /**
     * Template on the restricted application pool. It is the default
     * {@link JdbcTemplate}, so an unqualified injection can never accidentally
     * bypass row level security.
     */
    @Bean
    @Primary
    public JdbcTemplate jdbcTemplate(@Qualifier("dataSource") DataSource dataSource) {
        return new JdbcTemplate(dataSource);
    }

    /**
     * Template on the platform pool for the queries that cannot be filtered by
     * the current clinic. It is never the default {@link JdbcTemplate}.
     */
    @Bean
    public JdbcTemplate platformJdbcTemplate(
            @Qualifier("platformDataSource") DataSource platformDataSource) {
        return new JdbcTemplate(platformDataSource);
    }

    /**
     * Transaction manager for the operations that run on the platform pool and must
     * be atomic with their audit entry (suspend/reactivate/export a clinic). It is
     * named so it never replaces the primary JPA transaction manager.
     */
    @Bean
    public PlatformTransactionManager platformTransactionManager(
            @Qualifier("platformDataSource") DataSource platformDataSource) {
        return new DataSourceTransactionManager(platformDataSource);
    }

    @Bean
    public RlsRoleStartupCheck rlsRoleStartupCheck(
            @Qualifier("dataSource") DataSource dataSource,
            @Qualifier("platformDataSource") DataSource platformDataSource,
            @Value("${app.datasource.require-rls-roles:true}") boolean requireRlsRoles) {
        return new RlsRoleStartupCheck(dataSource, platformDataSource, requireRlsRoles);
    }
}
