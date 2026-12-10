package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteBlockTypeInvalidException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteBookingHiddenException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteBookingRequiredException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteImageInvalidException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteLimitExceededException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteTargetInvalidException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** Every S6 rule of the public site document fails with its exact Spanish message. */
class SiteContentValidatorTest {

    private static final String BOOKING_REQUIRED = "La página debe incluir un bloque de agendamiento.";
    private static final String BOOKING_HIDDEN = "El bloque de agendamiento no se puede ocultar.";
    private static final String BLOCK_TYPE = "Tipo de bloque no válido.";
    private static final String IMAGE_INVALID = "La imagen debe subirse desde el editor.";
    private static final String LIMIT =
            "Revisa los campos marcados: hay textos demasiado largos o listas con demasiados elementos.";
    private static final String TARGET_INVALID =
            "Un enlace apunta a una sección que no existe o a una dirección no válida.";

    @Test
    @DisplayName("CP-RF20-06: a complete document passes the validation")
    void acceptsValidDocument() {
        assertThatCode(() -> SiteContentValidator.validate(validContent())).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("CP-RF20-06: a missing booking block is rejected")
    void rejectsMissingBooking() {
        SiteContent content = withBlocks(List.of(textBlock("texto", "texto")));
        assertThatThrownBy(() -> SiteContentValidator.validate(content))
                .isInstanceOfSatisfying(SiteBookingRequiredException.class, error -> {
                    assertThat(error.getErrorCode()).isEqualTo("SITE_BOOKING_REQUIRED");
                    assertThat(error.getDetail()).isEqualTo(BOOKING_REQUIRED);
                    assertThat(error.getStatus()).isEqualTo(400);
                });
    }

    @Test
    @DisplayName("CP-RF20-06: two booking blocks are rejected")
    void rejectsDuplicatedBooking() {
        List<SiteBlock> blocks = new ArrayList<>();
        blocks.add(bookingBlock("agendar", "agendar", false));
        blocks.add(bookingBlock("agendar-2", "agendar-2", false));
        assertThatThrownBy(() -> SiteContentValidator.validate(withBlocks(blocks)))
                .isInstanceOfSatisfying(
                        SiteBookingRequiredException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(BOOKING_REQUIRED));
    }

    @Test
    @DisplayName("CP-RF20-06: a hidden booking block is rejected")
    void rejectsHiddenBooking() {
        List<SiteBlock> blocks = List.of(bookingBlock("agendar", "agendar", true));
        assertThatThrownBy(() -> SiteContentValidator.validate(withBlocks(blocks)))
                .isInstanceOfSatisfying(SiteBookingHiddenException.class, error -> {
                    assertThat(error.getErrorCode()).isEqualTo("SITE_BOOKING_HIDDEN");
                    assertThat(error.getDetail()).isEqualTo(BOOKING_HIDDEN);
                });
    }

    @Test
    @DisplayName("CP-RF20-06: an unknown block type is rejected")
    void rejectsUnknownBlockType() {
        List<SiteBlock> blocks = List.of(
                bookingBlock("agendar", "agendar", false),
                new SiteBlock("carrusel", "carousel", false, "carrusel", new LinkedHashMap<>()));
        assertThatThrownBy(() -> SiteContentValidator.validate(withBlocks(blocks)))
                .isInstanceOfSatisfying(SiteBlockTypeInvalidException.class, error -> {
                    assertThat(error.getErrorCode()).isEqualTo("SITE_BLOCK_TYPE_INVALID");
                    assertThat(error.getDetail()).isEqualTo(BLOCK_TYPE);
                });
    }

    @Test
    @DisplayName("CP-RF20-06: an image outside the asset catalog and Cloudinary is rejected")
    void rejectsInvalidImage() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("title", "Bienvenido");
        data.put("subtitle", "");
        data.put("image", image("https://example.com/hero.png"));
        data.put("primaryButton", button("Agendar cita", targetBlock("agendar")));
        data.put("showOpenBadge", true);
        List<SiteBlock> blocks = List.of(
                bookingBlock("agendar", "agendar", false),
                new SiteBlock("hero", SiteContentValidator.TYPE_HERO, false, "inicio", data));
        assertThatThrownBy(() -> SiteContentValidator.validate(withBlocks(blocks)))
                .isInstanceOfSatisfying(SiteImageInvalidException.class, error -> {
                    assertThat(error.getErrorCode()).isEqualTo("SITE_IMAGE_INVALID");
                    assertThat(error.getDetail()).isEqualTo(IMAGE_INVALID);
                });
    }

    @Test
    @DisplayName("CP-RF20-06: asset keys and Cloudinary URLs are accepted images")
    void acceptsAssetAndCloudinaryImages() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("title", "Bienvenido");
        data.put("subtitle", "");
        data.put(
                "image",
                image("https://res.cloudinary.com/demo/image/upload/v1/hero.png"));
        data.put("primaryButton", button("Agendar cita", targetBlock("agendar")));
        data.put("secondaryButton", button("Ver precios", targetBlock("agendar")));
        data.put("showOpenBadge", false);
        List<SiteBlock> blocks = List.of(
                bookingBlock("agendar", "agendar", false),
                new SiteBlock("hero", SiteContentValidator.TYPE_HERO, false, "inicio", data));
        assertThatCode(() -> SiteContentValidator.validate(withBlocks(blocks))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("CP-RF20-06: more than thirty blocks are rejected")
    void rejectsTooManyBlocks() {
        List<SiteBlock> blocks = new ArrayList<>();
        blocks.add(bookingBlock("agendar", "agendar", false));
        for (int index = 0; index < 30; index++) {
            blocks.add(textBlock("texto-" + index, "texto-" + index));
        }
        assertThatThrownBy(() -> SiteContentValidator.validate(withBlocks(blocks)))
                .isInstanceOfSatisfying(SiteLimitExceededException.class, error -> {
                    assertThat(error.getErrorCode()).isEqualTo("SITE_LIMIT_EXCEEDED");
                    assertThat(error.getDetail()).isEqualTo(LIMIT);
                });
    }

    @Test
    @DisplayName("CP-RF20-06: a title over one hundred and twenty characters is rejected")
    void rejectsLongTitle() {
        List<SiteBlock> blocks = List.of(bookingBlock("agendar", "agendar", false, "x".repeat(121)));
        assertThatThrownBy(() -> SiteContentValidator.validate(withBlocks(blocks)))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    @Test
    @DisplayName("CP-RF20-06: more than eight nav items are rejected")
    void rejectsTooManyNavItems() {
        List<SiteNavItem> navItems = new ArrayList<>();
        for (int index = 0; index < 9; index++) {
            navItems.add(new SiteNavItem("Enlace " + index, SiteTarget.toBlock("agendar")));
        }
        SiteContent content = new SiteContent(
                SiteContent.CURRENT_SCHEMA_VERSION,
                new SiteHeader(navItems, "Agendar cita", SiteTarget.toBlock("agendar")),
                List.of(bookingBlock("agendar", "agendar", false)),
                new SiteFooter(""));
        assertThatThrownBy(() -> SiteContentValidator.validate(content))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    @Test
    @DisplayName("CP-RF20-06: a footer over three hundred characters is rejected")
    void rejectsLongFooter() {
        SiteContent content = new SiteContent(
                SiteContent.CURRENT_SCHEMA_VERSION,
                new SiteHeader(List.of(), "Agendar cita", SiteTarget.toBlock("agendar")),
                List.of(bookingBlock("agendar", "agendar", false)),
                new SiteFooter("x".repeat(301)));
        assertThatThrownBy(() -> SiteContentValidator.validate(content))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    @Test
    @DisplayName("CP-RF20-06: an empty gallery is rejected")
    void rejectsEmptyGallery() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("images", List.of());
        List<SiteBlock> blocks = List.of(
                bookingBlock("agendar", "agendar", false),
                new SiteBlock("galeria", SiteContentValidator.TYPE_GALLERY, false, "galeria", data));
        assertThatThrownBy(() -> SiteContentValidator.validate(withBlocks(blocks)))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    @Test
    @DisplayName("CP-RF20-06: a target pointing to a missing block is rejected")
    void rejectsTargetToMissingBlock() {
        SiteContent content = new SiteContent(
                SiteContent.CURRENT_SCHEMA_VERSION,
                new SiteHeader(List.of(), "Agendar cita", SiteTarget.toBlock("no-existe")),
                List.of(bookingBlock("agendar", "agendar", false)),
                new SiteFooter(""));
        assertThatThrownBy(() -> SiteContentValidator.validate(content))
                .isInstanceOfSatisfying(SiteTargetInvalidException.class, error -> {
                    assertThat(error.getErrorCode()).isEqualTo("SITE_TARGET_INVALID");
                    assertThat(error.getDetail()).isEqualTo(TARGET_INVALID);
                });
    }

    @Test
    @DisplayName("CP-RF20-06: a target with a non allowed URL is rejected")
    void rejectsInvalidUrlTarget() {
        SiteContent content = new SiteContent(
                SiteContent.CURRENT_SCHEMA_VERSION,
                new SiteHeader(List.of(), "Llamar", SiteTarget.toUrl("javascript:alert(1)")),
                List.of(bookingBlock("agendar", "agendar", false)),
                new SiteFooter(""));
        assertThatThrownBy(() -> SiteContentValidator.validate(content))
                .isInstanceOfSatisfying(
                        SiteTargetInvalidException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(TARGET_INVALID));
    }

    @Test
    @DisplayName("CP-RF20-06: allowed URL targets pass")
    void acceptsAllowedUrlTargets() {
        for (String url : List.of("https://wa.me/573001234567", "tel:+573001234567", "mailto:a@b.co")) {
            SiteContent content = new SiteContent(
                    SiteContent.CURRENT_SCHEMA_VERSION,
                    new SiteHeader(List.of(), "Contacto", SiteTarget.toUrl(url)),
                    List.of(bookingBlock("agendar", "agendar", false)),
                    new SiteFooter(""));
            assertThatCode(() -> SiteContentValidator.validate(content)).doesNotThrowAnyException();
        }
    }

    private static SiteContent validContent() {
        return withBlocks(List.of(bookingBlock("agendar", "agendar", false)));
    }

    private static SiteContent withBlocks(List<SiteBlock> blocks) {
        return new SiteContent(
                SiteContent.CURRENT_SCHEMA_VERSION,
                new SiteHeader(List.of(), "Agendar cita", SiteTarget.toBlock("agendar")),
                blocks,
                new SiteFooter(""));
    }

    private static SiteBlock bookingBlock(String id, String anchor, boolean hidden) {
        return bookingBlock(id, anchor, hidden, "Reserva tu cita");
    }

    private static SiteBlock bookingBlock(String id, String anchor, boolean hidden, String title) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("title", title);
        data.put("subtitle", "");
        return new SiteBlock(id, SiteContentValidator.TYPE_BOOKING, hidden, anchor, data);
    }

    private static SiteBlock textBlock(String id, String anchor) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("body", "Texto libre");
        return new SiteBlock(id, SiteContentValidator.TYPE_TEXT, false, anchor, data);
    }

    private static Map<String, Object> image(String url) {
        Map<String, Object> image = new LinkedHashMap<>();
        image.put("url", url);
        image.put("alt", "");
        return image;
    }

    private static Map<String, Object> button(String label, Map<String, Object> target) {
        Map<String, Object> button = new LinkedHashMap<>();
        button.put("label", label);
        button.put("target", target);
        return button;
    }

    private static Map<String, Object> targetBlock(String blockId) {
        Map<String, Object> target = new LinkedHashMap<>();
        target.put("kind", SiteTarget.KIND_BLOCK);
        target.put("blockId", blockId);
        return target;
    }
}
