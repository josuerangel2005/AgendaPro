package co.edu.unipamplona.villadent.shared.demo;

import static org.assertj.core.api.Assertions.assertThat;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;

/**
 * The demo branding is seeded for Villadent only. The context is dropped afterwards
 * because these rows would otherwise reach another suite that shares this context.
 */
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.bootstrap-admin.enabled=false")
@ActiveProfiles("demo")
class DemoBrandingSeederTest {

    @Autowired
    private DemoBrandingSeeder seeder;

    @Autowired
    @Qualifier("platformJdbcTemplate")
    private JdbcTemplate platformJdbc;

    @BeforeEach
    void clearBranding() {
        platformJdbc.update(
                "UPDATE configuracion_clinica SET favicon_url = NULL WHERE id_clinica = ?",
                villadentId());
    }

    @AfterEach
    void restoreBranding() {
        // Leave the cached demo context as the application would seed it.
        seeder.run(new DefaultApplicationArguments(new String[0]));
    }

    @Test
    @DisplayName("The first run seeds the favicon")
    void seedsTheFavicon() {
        seeder.run(new DefaultApplicationArguments(new String[0]));

        assertThat(faviconUrl()).isEqualTo(DemoBrandingSeeder.FAVICON_URL);
    }

    @Test
    @DisplayName("An existing favicon is never overwritten")
    void keepsExistingFavicon() {
        platformJdbc.update(
                "UPDATE configuracion_clinica SET favicon_url = ? WHERE id_clinica = ?",
                "https://example.test/custom.ico", villadentId());

        seeder.run(new DefaultApplicationArguments(new String[0]));

        assertThat(faviconUrl()).isEqualTo("https://example.test/custom.ico");
    }

    private long villadentId() {
        return platformJdbc.queryForObject(
                "SELECT id_clinica FROM clinicas WHERE slug = ?", Long.class,
                DemoBrandingSeeder.SLUG);
    }

    private String faviconUrl() {
        return platformJdbc.queryForObject(
                "SELECT favicon_url FROM configuracion_clinica WHERE id_clinica = ?",
                String.class, villadentId());
    }
}
