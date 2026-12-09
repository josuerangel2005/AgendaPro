package co.edu.unipamplona.villadent.modules.clinics.domain.model;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * The rules of the public clinic registration, stated once so the form, the availability
 * check and the creation itself cannot disagree.
 *
 * <p>The slug is the public address of the clinic, so it is short, lower-case, and it can
 * never collide with a route of the site or with the platform itself.
 */
public final class SignupRules {

    public static final int SLUG_MIN_LENGTH = 3;
    public static final int SLUG_MAX_LENGTH = 40;

    /**
     * Names the site or the platform already uses as a public route, plus the ones the
     * product may need later. A clinic under one of them could never be reached.
     */
    public static final Set<String> RESERVED_SLUGS = Set.of(
            "admin",
            "api",
            "app",
            "localhost",
            "www",
            "plataforma",
            "personal",
            "privacidad",
            "registro",
            "login",
            "static",
            "assets",
            "mail",
            "agendar",
            "cita",
            "verificar-correo",
            "ingreso",
            "olvide-mi-contrasena",
            "restablecer-contrasena",
            "cambiar-contrasena-temporal",
            "acceso-denegado",
            "clinica-no-encontrada",
            "panel",
            "marketing",
            "platform");

    private static final Pattern SLUG_FORMAT =
            Pattern.compile("^[a-z0-9]([a-z0-9-]*[a-z0-9])?$");
    private static final Pattern EMAIL_FORMAT =
            Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private SignupRules() {
    }

    public static String normalizeSlug(String slug) {
        return slug == null ? "" : slug.trim().toLowerCase(Locale.ROOT);
    }

    public static boolean isValidSlug(String slug) {
        return slug.length() >= SLUG_MIN_LENGTH
                && slug.length() <= SLUG_MAX_LENGTH
                && SLUG_FORMAT.matcher(slug).matches();
    }

    public static boolean isReservedSlug(String slug) {
        return RESERVED_SLUGS.contains(slug);
    }

    public static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    public static boolean isValidEmail(String email) {
        return !email.isBlank() && email.length() <= 255 && EMAIL_FORMAT.matcher(email).matches();
    }
}
