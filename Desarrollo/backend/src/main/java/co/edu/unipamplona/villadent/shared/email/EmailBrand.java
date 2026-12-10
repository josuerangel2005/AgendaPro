package co.edu.unipamplona.villadent.shared.email;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Locale;
import org.springframework.core.io.ClassPathResource;

/**
 * The identity of one transactional mail: the name it carries, its logo and the two
 * colours of its palette. A clinic's mail wears the clinic —its logo and the colours it
 * configured— and a mail of the platform wears AgendaPro in black and white.
 *
 * <p>The colours follow the same rule as the frontend
 * ({@code core/clinic/clinic-branding.ts}): a colour is accepted only when it clears WCAG
 * AA against white or against the ink, so the text on it stays readable. A colour the
 * clinic never set, or one that misses the bar, falls back to the neutral palette instead
 * of painting an illegible button.
 */
public record EmailBrand(
        String name,
        InlineImage logo,
        String primary,
        String primaryForeground,
        String accent,
        String accentForeground,
        boolean platform) {

    /** Content-ID of the logo inside the message; the HTML references {@code cid:...}. */
    public static final String LOGO_CONTENT_ID = "email-logo";

    /** The ink of the platform palette; also the strong colour of AgendaPro itself. */
    public static final String INK = "#171717";

    private static final String WHITE = "#ffffff";
    private static final String NEUTRAL_SURFACE = "#f4f4f4";
    private static final String AGENDAPRO_NAME = "AgendaPro";
    private static final String AGENDAPRO_LOGO = "email/agendapro-logo.png";
    private static final String HEX_COLOR = "^#[0-9a-fA-F]{6}$";
    /** WCAG 2.x AA for normal text: the bar a colour must clear, as in the frontend. */
    private static final double MIN_CONTRAST = 4.5;

    public EmailBrand {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("The name of the brand is required.");
        }
    }

    /**
     * The identity of AgendaPro itself: black and white, with the packaged mark on its ink
     * plate, the same tile the product site shows.
     */
    public static EmailBrand agendapro() {
        return new EmailBrand(
                AGENDAPRO_NAME, Logo.IMAGE, INK, WHITE, NEUTRAL_SURFACE, INK, true);
    }

    /**
     * The identity of one clinic. A missing or illegible colour keeps the neutral palette,
     * so the mail never paints a button nobody can read.
     */
    public static EmailBrand clinic(
            String name, InlineImage logo, String primaryColor, String accentColor) {
        String primary = readablePrimary(primaryColor);
        Surface surface = accessibleSurface(accentColor);
        return new EmailBrand(
                name, logo, primary, WHITE, surface.color(), surface.foreground(), false);
    }

    /** The images the message must carry inline; empty when the brand has no logo. */
    public List<InlineImage> inlineImages() {
        return logo == null ? List.of() : List.of(logo);
    }

    /** The strong colour, or the ink when the clinic's colour is missing or unreadable. */
    private static String readablePrimary(String color) {
        String value = stable(color);
        return value != null && contrastWithWhite(value) >= MIN_CONTRAST ? value : INK;
    }

    /** The note surface and the text it carries, readable as a pair. */
    private static Surface accessibleSurface(String color) {
        String value = stable(color);
        if (value == null) {
            return new Surface(NEUTRAL_SURFACE, INK);
        }
        double onWhite = contrastWithWhite(value);
        double onInk = contrast(value, INK);
        if (Math.max(onWhite, onInk) < MIN_CONTRAST) {
            return new Surface(NEUTRAL_SURFACE, INK);
        }
        return new Surface(value, onInk >= onWhite ? INK : WHITE);
    }

    /** A colour in the shape the database stores ({@code #rrggbb}), or null. */
    private static String stable(String color) {
        if (color == null) {
            return null;
        }
        String value = color.trim();
        return value.matches(HEX_COLOR) ? value.toLowerCase(Locale.ROOT) : null;
    }

    /** Contrast of a colour against white; white has the maximum luminance. */
    private static double contrastWithWhite(String color) {
        return 1.05 / (luminance(color) + 0.05);
    }

    /** WCAG 2.x contrast between two colours. */
    private static double contrast(String first, String second) {
        double a = luminance(first);
        double b = luminance(second);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }

    /** WCAG 2.x relative luminance: linearise each channel, then weight them. */
    private static double luminance(String color) {
        String digits = color.substring(1);
        double[] channels = new double[3];
        for (int i = 0; i < 3; i++) {
            double value = Integer.parseInt(digits.substring(i * 2, i * 2 + 2), 16) / 255.0;
            channels[i] = value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
        }
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    }

    private record Surface(String color, String foreground) {
    }

    /** The packaged logo of the platform, read once: it never changes while it runs. */
    private static final class Logo {
        private static final InlineImage IMAGE = load();

        private static InlineImage load() {
            try (InputStream png = new ClassPathResource(AGENDAPRO_LOGO).getInputStream()) {
                return InlineImage.png(LOGO_CONTENT_ID, png.readAllBytes());
            } catch (IOException exception) {
                throw new UncheckedIOException(
                        "the logo of AgendaPro is missing: " + AGENDAPRO_LOGO, exception);
            }
        }
    }
}
