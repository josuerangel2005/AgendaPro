package co.edu.unipamplona.villadent.modules.clinics.domain.model;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicGalleryAltException;

/**
 * One photo of the home carousel as it is stored: its URL, the optional description the
 * screen uses as `alt` and the position the auxiliary gave it. The photo is deactivated
 * instead of deleted, so a carousel never loses its history.
 */
public record ClinicGalleryImage(long id, String url, String alt, int position) {

    /** How many photos a clinic may publish at once. */
    public static final int MAX_ACTIVE_IMAGES = 8;

    /** Longest description the settings form accepts. */
    public static final int MAX_ALT_LENGTH = 160;

    public ClinicGalleryImage {
        if (url == null || url.isBlank()) {
            throw new IllegalArgumentException("La dirección de la foto es obligatoria.");
        }
        if (position < 0) {
            throw new IllegalArgumentException("La posición de la foto no puede ser negativa.");
        }
    }

    /**
     * Trimmed description, or `null` when the auxiliary left it empty. The column holds
     * 160 characters, so the domain rejects anything longer instead of letting the
     * database truncate it.
     */
    public static String normalizeAlt(String alt) {
        if (alt == null) {
            return null;
        }
        String trimmed = alt.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > MAX_ALT_LENGTH) {
            throw new InvalidClinicGalleryAltException();
        }
        return trimmed;
    }
}
