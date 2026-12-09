package co.edu.unipamplona.villadent.shared.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import java.util.List;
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
        long clinicId = villadentId();
        platformJdbc.update("DELETE FROM imagenes_clinica WHERE id_clinica = ?", clinicId);
        platformJdbc.update(
                "UPDATE configuracion_clinica SET favicon_url = NULL WHERE id_clinica = ?",
                clinicId);
    }

    @AfterEach
    void restoreBranding() {
        // Leave the cached demo context as the application would seed it.
        seeder.run(new DefaultApplicationArguments(new String[0]));
    }

    @Test
    @DisplayName("The first run seeds the favicon and four ordered carousel photos")
    void seedsTheFaviconAndTheOrderedGallery() {
        seeder.run(new DefaultApplicationArguments(new String[0]));

        assertThat(faviconUrl()).isEqualTo(DemoBrandingSeeder.FAVICON_URL);
        assertThat(gallery()).extracting("url", "texto_alternativo", "orden", "activa")
                .containsExactly(
                        tuple("/gallery/villadent/01-consulta.webp",
                                "Odontóloga atendiendo a un paciente en el consultorio", 0, true),
                        tuple("/gallery/villadent/02-atencion.webp",
                                "Consulta odontológica en la silla del consultorio", 1, true),
                        tuple("/gallery/villadent/03-radiografia.webp",
                                "Odontólogo explicando una radiografía dental a una paciente", 2, true),
                        tuple("/gallery/villadent/04-instrumental.webp",
                                "Instrumental odontológico esterilizado sobre la bandeja", 3, true));
    }

    @Test
    @DisplayName("Running the seeder again does not duplicate the photos")
    void isIdempotent() {
        seeder.run(new DefaultApplicationArguments(new String[0]));
        seeder.run(new DefaultApplicationArguments(new String[0]));

        assertThat(gallery()).hasSize(4);
    }

    @Test
    @DisplayName("An existing favicon and existing photos are never overwritten")
    void keepsExistingBranding() {
        long clinicId = villadentId();
        platformJdbc.update(
                "UPDATE configuracion_clinica SET favicon_url = ? WHERE id_clinica = ?",
                "https://example.test/custom.ico", clinicId);
        platformJdbc.update("""
                INSERT INTO imagenes_clinica (id_clinica, url, public_id, orden)
                VALUES (?, 'https://example.test/custom.webp', 'custom', 0)
                """, clinicId);

        seeder.run(new DefaultApplicationArguments(new String[0]));

        assertThat(faviconUrl()).isEqualTo("https://example.test/custom.ico");
        assertThat(gallery()).extracting("url").containsExactly("https://example.test/custom.webp");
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

    private List<java.util.Map<String, Object>> gallery() {
        return platformJdbc.queryForList("""
                SELECT url, texto_alternativo, orden, activa FROM imagenes_clinica
                WHERE id_clinica = ? ORDER BY orden, id_imagen
                """, villadentId());
    }
}
