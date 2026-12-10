package co.edu.unipamplona.villadent.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Creates a second clinic with its own staff, patients and appointments so
 * tenant-isolation cases can be exercised against real PostgreSQL.
 */
public final class TenantTestSupport {

    public static final String CLINIC_B_SLUG = "clinica-b";
    private static final String CLINIC_SLUG_HEADER = "X-Clinic-Slug";

    private TenantTestSupport() {
    }

    public static long createClinic(JdbcTemplate db, String slug, String name, boolean active) {
        return createClinic(db, slug, name, name, active);
    }

    public static long createClinic(
            JdbcTemplate db, String slug, String name, String shortName, boolean active) {
        Long id = db.queryForObject("""
                INSERT INTO clinicas (slug, nombre, nombre_corto, activa, confirmada_en)
                VALUES (?, ?, ?, ?, now())
                ON CONFLICT (slug) DO UPDATE SET
                    nombre = EXCLUDED.nombre,
                    nombre_corto = EXCLUDED.nombre_corto,
                    activa = EXCLUDED.activa,
                    confirmada_en = EXCLUDED.confirmada_en
                RETURNING id_clinica
                """, Long.class, slug, name, shortName, active);
        db.update("""
                INSERT INTO configuracion_clinica (id_clinica) VALUES (?)
                ON CONFLICT (id_clinica) DO NOTHING
                """, id);
        db.update("DELETE FROM horarios_clinica WHERE id_clinica = ?", id);
        for (int day = 1; day <= 5; day++) {
            addShift(db, id, day, "Mañana", "08:00", "12:00");
            addShift(db, id, day, "Tarde", "14:00", "18:00");
        }
        addShift(db, id, 7, "Mañana", "08:00", "13:00");
        return id;
    }

    private static void addShift(
            JdbcTemplate db, long clinicId, int day, String name, String start, String end) {
        db.update("""
                INSERT INTO horarios_clinica (id_clinica, dia_semana, nombre_turno, hora_inicio, hora_fin, activo)
                VALUES (?, ?, ?, ?, ?, TRUE)
                """, clinicId, day, name, LocalTime.parse(start), LocalTime.parse(end));
    }

    public static long createUser(
            JdbcTemplate db, long clinicId, String name, String email, String passwordHash, String role) {
        Long id = db.queryForObject("""
                INSERT INTO usuarios (nombre, correo, password_hash, id_clinica)
                VALUES (?, ?, ?, ?)
                RETURNING id_usuario
                """, Long.class, name, email, passwordHash, clinicId);
        addRole(db, id, role);
        return id;
    }

    public static void addRole(JdbcTemplate db, long userId, String role) {
        db.update("""
                INSERT INTO usuario_roles (id_usuario, id_rol)
                SELECT ?, id_rol FROM roles WHERE nombre_rol = ?
                ON CONFLICT (id_usuario, id_rol) DO NOTHING
                """, userId, role);
    }

    public static long createDentist(JdbcTemplate db, long clinicId, String name) {
        return db.queryForObject("""
                INSERT INTO odontologos (nombre, especialidad, id_clinica)
                VALUES (?, ?, ?)
                RETURNING id_odontologo
                """, Long.class, name, "Odontología general", clinicId);
    }

    public static void createDentistSchedule(JdbcTemplate db, long clinicId, long dentistId) {
        for (int day = 1; day <= 5; day++) {
            db.update("""
                    INSERT INTO horarios_odontologo
                        (id_clinica, id_odontologo, dia_semana, hora_inicio, hora_fin, activo)
                    VALUES (?, ?, ?, '08:00', '12:00', TRUE)
                    """, clinicId, dentistId, day);
            db.update("""
                    INSERT INTO horarios_odontologo
                        (id_clinica, id_odontologo, dia_semana, hora_inicio, hora_fin, activo)
                    VALUES (?, ?, ?, '14:00', '18:00', TRUE)
                    """, clinicId, dentistId, day);
        }
    }

    public static long createProcedure(
            JdbcTemplate db, long clinicId, String name, int durationMinutes) {
        return db.queryForObject("""
                INSERT INTO procedimientos (nombre, duracion_min, precio_cop, id_clinica)
                VALUES (?, ?, 0, ?)
                RETURNING id_procedimiento
                """, Long.class, name, durationMinutes, clinicId);
    }

    public static void linkProcedure(
            JdbcTemplate db, long clinicId, long procedureId, long dentistId) {
        db.update("""
                INSERT INTO procedimiento_odontologos (id_procedimiento, id_odontologo, id_clinica)
                VALUES (?, ?, ?)
                ON CONFLICT (id_procedimiento, id_odontologo) DO NOTHING
                """, procedureId, dentistId, clinicId);
    }

    public static long createPatient(
            JdbcTemplate db, long clinicId, String fullName, String phone) {
        return db.queryForObject("""
                INSERT INTO pacientes (nombre_completo, telefono, id_clinica)
                VALUES (?, ?, ?)
                RETURNING id_paciente
                """, Long.class, fullName, phone, clinicId);
    }

    public static long createAppointment(
            JdbcTemplate db,
            long clinicId,
            long patientId,
            long dentistId,
            long procedureId,
            LocalDate date,
            LocalTime time,
            String code,
            String status) {
        return db.queryForObject("""
                INSERT INTO citas (codigo, id_paciente, id_odontologo, id_procedimiento, fecha, hora,
                                   duracion_min, estado, origen, id_clinica)
                SELECT ?, ?, ?, ?, ?, ?, p.duracion_min, ?, 'MANUAL', ?
                  FROM procedimientos p WHERE p.id_procedimiento = ?
                RETURNING id_cita
                """, Long.class,
                code, patientId, dentistId, procedureId, date, time, status, clinicId, procedureId);
    }

    public static String login(MockMvc mvc, String clinicSlug, String email, String password)
            throws Exception {
        var request = post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"%s","password":"%s"}
                        """.formatted(email, password));
        if (clinicSlug != null) {
            request.header(CLINIC_SLUG_HEADER, clinicSlug);
        }
        String body = mvc.perform(request)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.token");
    }

    public static String bearer(String token) {
        return "Bearer " + token;
    }

    public static String phoneNumberIdFor(String clinicSlug) {
        String digest = UUID.nameUUIDFromBytes(clinicSlug.getBytes(StandardCharsets.UTF_8))
                .toString()
                .replace("-", "");
        return "pnid-" + digest.substring(0, 24);
    }

    public static String whatsAppNumberId(JdbcTemplate db, String clinicSlug) {
        Long clinicId = db.queryForObject(
                "SELECT id_clinica FROM clinicas WHERE slug = ?", Long.class, clinicSlug);
        List<String> existing = db.queryForList(
                "SELECT phone_number_id FROM credenciales_whatsapp WHERE id_clinica = ?",
                String.class, clinicId);
        if (!existing.isEmpty()) {
            return existing.get(0);
        }
        // The token is written in the legacy format (no clinic binding) so the same
        // fixture works for any clinic, exactly like a row that predates CP-RNF06.
        // The suite's fixed credentials key is the one in
        // src/test/resources/config/application.properties.
        return db.queryForObject("""
                INSERT INTO credenciales_whatsapp
                    (id_clinica, phone_number_id, numero_negocio, token_cifrado,
                     plantilla_recordatorio, idioma_plantilla, activo)
                VALUES (?, ?, '573000000000', ?, 'recordatorio_cita', 'es', TRUE)
                RETURNING phone_number_id
                """, String.class, clinicId, phoneNumberIdFor(clinicSlug), legacyTestToken());
    }

    private static final String TEST_CREDENTIALS_KEY = "test-credentials-key-32-characters!!";

    /** The pre-CP-RNF06 ciphertext format: iv(12) + ciphertext+tag, no associated data. */
    private static byte[] legacyTestToken() {
        try {
            byte[] iv = new byte[12];
            new java.security.SecureRandom().nextBytes(iv);
            javax.crypto.spec.SecretKeySpec key = new javax.crypto.spec.SecretKeySpec(
                    java.security.MessageDigest.getInstance("SHA-256")
                            .digest(TEST_CREDENTIALS_KEY.getBytes(StandardCharsets.UTF_8)),
                    "AES");
            javax.crypto.Cipher aes = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
            aes.init(javax.crypto.Cipher.ENCRYPT_MODE, key,
                    new javax.crypto.spec.GCMParameterSpec(128, iv));
            byte[] blocked = aes.doFinal("test-token".getBytes(StandardCharsets.UTF_8));
            return java.nio.ByteBuffer.allocate(iv.length + blocked.length).put(iv).put(blocked).array();
        } catch (java.security.GeneralSecurityException failure) {
            throw new IllegalStateException("No se pudo preparar el token de prueba.", failure);
        }
    }

    public static String verificationToken(
            MockMvc mvc,
            JdbcTemplate db,
            String clinicSlug,
            String phone) throws Exception {
        String phoneNumberId = whatsAppNumberId(db, clinicSlug);
        String challenge = mvc.perform(post("/api/v1/public/phone-verifications")
                        .header(CLINIC_SLUG_HEADER, clinicSlug)
                        .header(HttpHeaders.HOST, "localhost")
                        .with(request -> {
                            request.setRemoteAddr(randomIp());
                            return request;
                        })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"%s\"}".formatted(phone)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String verificationId = JsonPath.read(challenge, "$.verificationId");
        String code = JsonPath.read(challenge, "$.code");
        PublicBookingTestSupport.sendMessage(
                mvc,
                "57" + phone,
                "Mi código de verificación Villadent es " + code,
                phoneNumberId);
        String body = mvc.perform(post("/api/v1/public/phone-verifications/%s/token".formatted(verificationId))
                        .header(CLINIC_SLUG_HEADER, clinicSlug))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.verificationToken");
    }

    public static String uniqueEmail(String prefix) {
        return prefix + "-" + java.util.UUID.randomUUID() + "@example.test";
    }

    public static String uniquePhone() {
        return "3" + ThreadLocalRandom.current().nextInt(100_000_000, 1_000_000_000);
    }

    private static String randomIp() {
        return "10.%d.%d.%d".formatted(
                ThreadLocalRandom.current().nextInt(1, 250),
                ThreadLocalRandom.current().nextInt(1, 250),
                ThreadLocalRandom.current().nextInt(1, 250));
    }
}
