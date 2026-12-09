package co.edu.unipamplona.villadent.shared.demo;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Demo-only branding for Villadent: the tab icon and the photos of the home
 * carousel. The images are static frontend assets served from the same origin,
 * the same way {@code V10__clinics.sql} seeds the logo, so the demo does not
 * depend on Cloudinary and survives a database reset.
 *
 * <p>It only touches the {@code villadent} clinic. A favicon that is already
 * configured is never overwritten and photos are only inserted when the clinic
 * has no rows at all, so running it again leaves the data as it is.
 */
@Component
@Profile("demo")
@Order(2)
public class DemoBrandingSeeder implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(DemoBrandingSeeder.class);
    static final String SLUG = "villadent";
    static final String FAVICON_URL = "/brand/villadent-favicon.png";
    private static final String GALLERY_FOLDER = "/gallery/villadent/";
    private static final List<DemoGalleryImage> GALLERY = List.of(
            new DemoGalleryImage("01-consulta.webp",
                    "Odontóloga atendiendo a un paciente en el consultorio"),
            new DemoGalleryImage("02-atencion.webp",
                    "Consulta odontológica en la silla del consultorio"),
            new DemoGalleryImage("03-radiografia.webp",
                    "Odontólogo explicando una radiografía dental a una paciente"),
            new DemoGalleryImage("04-instrumental.webp",
                    "Instrumental odontológico esterilizado sobre la bandeja"));

    private final JdbcTemplate platformJdbc;

    public DemoBrandingSeeder(@Qualifier("platformJdbcTemplate") JdbcTemplate platformJdbc) {
        this.platformJdbc = platformJdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        Long clinicId = clinicId();
        if (clinicId == null) {
            LOG.info("Demo branding skipped: clinic '{}' does not exist", SLUG);
            return;
        }
        boolean faviconSeeded = ensureFavicon(clinicId);
        int photosSeeded = ensureGallery(clinicId);
        if (faviconSeeded || photosSeeded > 0) {
            LOG.info("Demo branding ready for {} (favicon: {}, photos: {})",
                    SLUG, faviconSeeded, photosSeeded);
        }
    }

    private Long clinicId() {
        List<Long> ids = platformJdbc.queryForList(
                "SELECT id_clinica FROM clinicas WHERE slug = ?", Long.class, SLUG);
        return ids.isEmpty() ? null : ids.get(0);
    }

    /** A clinic that already chose a favicon keeps it; an empty column gets the demo icon. */
    private boolean ensureFavicon(long clinicId) {
        int updated = platformJdbc.update("""
                UPDATE configuracion_clinica
                SET favicon_url = ?
                WHERE id_clinica = ? AND (favicon_url IS NULL OR favicon_url = '')
                """, FAVICON_URL, clinicId);
        return updated > 0;
    }

    /** Photos are seeded only once: any existing row, active or not, means the clinic is set up. */
    private int ensureGallery(long clinicId) {
        Long total = platformJdbc.queryForObject(
                "SELECT count(*) FROM imagenes_clinica WHERE id_clinica = ?", Long.class, clinicId);
        if (total != null && total > 0) {
            return 0;
        }
        for (int position = 0; position < GALLERY.size(); position++) {
            DemoGalleryImage image = GALLERY.get(position);
            platformJdbc.update("""
                    INSERT INTO imagenes_clinica
                        (id_clinica, url, public_id, texto_alternativo, orden, activa)
                    VALUES (?, ?, ?, ?, ?, TRUE)
                    """, clinicId, GALLERY_FOLDER + image.fileName(),
                    "demo/" + SLUG + "/" + image.fileName(), image.alt(), position);
        }
        return GALLERY.size();
    }

    private record DemoGalleryImage(String fileName, String alt) {
    }
}
