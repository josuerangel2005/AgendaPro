package co.edu.unipamplona.villadent.shared.demo;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import java.time.LocalTime;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Demo-only second clinic. It exists so the multi-tenant screens and the e2e
 * suite can resolve {@code demo.localhost} next to Villadent. The staff, dentists
 * and procedures come from {@link DemoDataSeeder}, which runs for the clinics
 * listed as demo clinics; this seeder only creates the clinic, its settings, its
 * schedule and, when a demo token is configured, the fake WhatsApp credentials of
 * those listed clinics (a clinic without a business number answers 503 to the
 * public phone verification, and the e2e suite books through both clinic sites).
 *
 * <p>Every step is idempotent: running it again leaves the data as it is and never
 * seeds demo credentials into a clinic that is not listed as a demo clinic.
 */
@Component
@Profile("demo")
@Order(0)
public class DemoClinicSeeder implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(DemoClinicSeeder.class);
    static final String SLUG = "demo";
    private static final String NAME = "Clínica Demo";
    private static final String SHORT_NAME = "Demo";
    private static final String PREFIX = "DM";
    /** Fictitious business number of the demo clinics; it never sends a real message. */
    private static final String DEMO_BUSINESS_NUMBER = "573000000000";

    private final JdbcTemplate platformJdbc;
    private final CredentialCipher cipher;
    private final DemoClinicSelector selector;
    private final String credentialsKey;
    private final String whatsappToken;

    public DemoClinicSeeder(
            @Qualifier("platformJdbcTemplate") JdbcTemplate platformJdbc,
            CredentialCipher cipher,
            DemoClinicSelector selector,
            @Value("${app.credentials-key:}") String credentialsKey,
            @Value("${app.demo.whatsapp-token:}") String whatsappToken) {
        this.platformJdbc = platformJdbc;
        this.cipher = cipher;
        this.selector = selector;
        this.credentialsKey = credentialsKey == null ? "" : credentialsKey.trim();
        this.whatsappToken = whatsappToken == null ? "" : whatsappToken.trim();
    }

    @Override
    public void run(ApplicationArguments args) {
        long clinicId = ensureClinic();
        ensureSettings(clinicId);
        ensureSchedule(clinicId);
        for (Clinic clinic : selector.select()) {
            ensureWhatsAppCredentials(clinic.id(), clinic.slug().value());
        }
    }

    private long ensureClinic() {
        platformJdbc.update("""
                INSERT INTO clinicas (slug, nombre, nombre_corto, direccion, telefono, whatsapp,
                                      zona_horaria, codigo_pais, prefijo_cita, activa, confirmada_en)
                VALUES (?, ?, ?, ?, ?, ?, 'America/Bogota', '57', ?, TRUE, now())
                ON CONFLICT (slug) DO NOTHING
                """, SLUG, NAME, SHORT_NAME,
                "Calle 5 #6-7, Villa Del Rosario, Norte de Santander, Colombia",
                "+57 300 0000000", "+57 300 0000000", PREFIX);
        Long id = platformJdbc.queryForObject(
                "SELECT id_clinica FROM clinicas WHERE slug = ?", Long.class, SLUG);
        if (id == null) {
            throw new IllegalStateException("No se pudo crear la clínica de demostración.");
        }
        return id;
    }

    private void ensureSettings(long clinicId) {
        platformJdbc.update("""
                INSERT INTO configuracion_clinica
                    (id_clinica, color_primario, descripcion_sitio, politica_privacidad)
                VALUES (?, '#7C3AED', 'Clínica de demostración multiempresa.',
                        'Datos ficticios solo para demostración.')
                ON CONFLICT (id_clinica) DO NOTHING
                """, clinicId);
    }

    private void ensureSchedule(long clinicId) {
        Long total = platformJdbc.queryForObject(
                "SELECT count(*) FROM horarios_clinica WHERE id_clinica = ?", Long.class, clinicId);
        if (total != null && total > 0) {
            return;
        }
        for (int day = 1; day <= 5; day++) {
            addShift(clinicId, day, "Mañana", LocalTime.of(8, 0), LocalTime.of(12, 0));
            addShift(clinicId, day, "Tarde", LocalTime.of(14, 0), LocalTime.of(18, 0));
        }
        addShift(clinicId, 7, "Mañana", LocalTime.of(8, 0), LocalTime.of(13, 0));
    }

    private void addShift(long clinicId, int day, String name, LocalTime start, LocalTime end) {
        platformJdbc.update("""
                INSERT INTO horarios_clinica
                    (id_clinica, dia_semana, nombre_turno, hora_inicio, hora_fin, activo)
                VALUES (?, ?, ?, ?, ?, TRUE)
                """, clinicId, day, name, start, end);
    }

    private void ensureWhatsAppCredentials(long clinicId, String slug) {
        if (credentialsKey.isEmpty() || whatsappToken.isEmpty()) {
            LOG.info("Demo WhatsApp credentials skipped: no test key or demo token configured");
            return;
        }
        Long total = platformJdbc.queryForObject(
                "SELECT count(*) FROM credenciales_whatsapp WHERE id_clinica = ?",
                Long.class, clinicId);
        if (total != null && total > 0) {
            return;
        }
        platformJdbc.update("""
                INSERT INTO credenciales_whatsapp
                    (id_clinica, phone_number_id, numero_negocio, token_cifrado,
                     plantilla_recordatorio, plantilla_confirmacion, idioma_plantilla, activo)
                VALUES (?, ?, ?, ?, ?, ?, 'es', TRUE)
                """, clinicId, slug + "-phone-number-id", DEMO_BUSINESS_NUMBER,
                cipher.encrypt(clinicId, whatsappToken), "recordatorio_demo", "confirmacion_demo");
        LOG.info("Demo WhatsApp credentials seeded for clinic {}", slug);
    }

}
