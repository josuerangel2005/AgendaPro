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
 * Demo-only branding for Villadent: the tab icon. The image is a static frontend
 * asset served from the same origin, the same way {@code V10__clinics.sql} seeds
 * the logo, so the demo does not depend on Cloudinary and survives a database
 * reset.
 *
 * <p>It only touches the {@code villadent} clinic. A favicon that is already
 * configured is never overwritten, so running it again leaves the data as it is.
 */
@Component
@Profile("demo")
@Order(2)
public class DemoBrandingSeeder implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(DemoBrandingSeeder.class);
    static final String SLUG = "villadent";
    static final String FAVICON_URL = "/brand/villadent-favicon.png";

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
        if (faviconSeeded) {
            LOG.info("Demo branding ready for {} (favicon: {})", SLUG, true);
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
}
