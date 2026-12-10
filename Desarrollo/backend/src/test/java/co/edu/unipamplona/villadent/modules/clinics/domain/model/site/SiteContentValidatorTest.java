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
    private static final String CLOUD_NAME = "demo";

    @Test
    @DisplayName("CP-RF20-06: a complete document passes the validation")
    void acceptsValidDocument() {
        assertThatCode(() -> validate(validContent())).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("CP-RF20-06: a missing booking block is rejected")
    void rejectsMissingBooking() {
        SiteContent content = withBlocks(List.of(textBlock("texto", "texto")));
        assertThatThrownBy(() -> validate(content))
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
        assertThatThrownBy(() -> validate(withBlocks(blocks)))
                .isInstanceOfSatisfying(
                        SiteBookingRequiredException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(BOOKING_REQUIRED));
    }

    @Test
    @DisplayName("CP-RF20-06: a hidden booking block is rejected")
    void rejectsHiddenBooking() {
        List<SiteBlock> blocks = List.of(bookingBlock("agendar", "agendar", true));
        assertThatThrownBy(() -> validate(withBlocks(blocks)))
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
        assertThatThrownBy(() -> validate(withBlocks(blocks)))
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
        assertThatThrownBy(() -> validate(withBlocks(blocks)))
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
        assertThatCode(() -> validate(withBlocks(blocks))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("CP-RF20-06: more than thirty blocks are rejected")
    void rejectsTooManyBlocks() {
        List<SiteBlock> blocks = new ArrayList<>();
        blocks.add(bookingBlock("agendar", "agendar", false));
        for (int index = 0; index < 30; index++) {
            blocks.add(textBlock("texto-" + index, "texto-" + index));
        }
        assertThatThrownBy(() -> validate(withBlocks(blocks)))
                .isInstanceOfSatisfying(SiteLimitExceededException.class, error -> {
                    assertThat(error.getErrorCode()).isEqualTo("SITE_LIMIT_EXCEEDED");
                    assertThat(error.getDetail()).isEqualTo(LIMIT);
                });
    }

    @Test
    @DisplayName("CP-RF20-06: a title over one hundred and twenty characters is rejected")
    void rejectsLongTitle() {
        List<SiteBlock> blocks = List.of(bookingBlock("agendar", "agendar", false, "x".repeat(121)));
        assertThatThrownBy(() -> validate(withBlocks(blocks)))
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
        assertThatThrownBy(() -> validate(content))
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
        assertThatThrownBy(() -> validate(content))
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
        assertThatThrownBy(() -> validate(withBlocks(blocks)))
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
        assertThatThrownBy(() -> validate(content))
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
        assertThatThrownBy(() -> validate(content))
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
            assertThatCode(() -> validate(content)).doesNotThrowAnyException();
        }
    }

    @Test
    @DisplayName("CP-RF20-06: a Cloudinary URL of another cloud name, an http URL or a lookalike host is rejected")
    void rejectsCloudinaryUrlsFromAnotherAccount() {
        for (String url : List.of(
                "https://res.cloudinary.com/otro/image/upload/v1/hero.png",
                "http://res.cloudinary.com/demo/image/upload/v1/hero.png",
                "https://res.cloudinary.com.evil.com/demo/image/upload/v1/hero.png")) {
            assertThatThrownBy(() -> validate(heroContentWithImage(url)))
                    .isInstanceOfSatisfying(SiteImageInvalidException.class, error -> {
                        assertThat(error.getErrorCode()).isEqualTo("SITE_IMAGE_INVALID");
                        assertThat(error.getDetail()).isEqualTo(IMAGE_INVALID);
                    });
        }
    }

    @Test
    @DisplayName("CP-RF20-06: a title sent as a number or object answers the limit message")
    void rejectsWrongJsonTypes() {
        assertThatThrownBy(() -> validate(heroContentWithData(Map.of("title", 5))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
        assertThatThrownBy(() -> validate(heroContentWithData(Map.of("title", Map.of("text", "Hola")))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    @Test
    @DisplayName("CP-RF20-06: a document with 31 blocks, one of them invalid, answers the limit message")
    void rejectsTooManyBlocksBeforePerBlockValidation() {
        List<SiteBlock> blocks = new ArrayList<>();
        blocks.add(bookingBlock("agendar", "agendar", false));
        for (int index = 0; index < 29; index++) {
            blocks.add(textBlock("texto-" + index, "texto-" + index));
        }
        blocks.add(new SiteBlock("carrusel", "carousel", false, "carrusel", new LinkedHashMap<>()));
        assertThatThrownBy(() -> validate(withBlocks(blocks)))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    @Test
    @DisplayName("CP-RF20-06: an unknown key in a block, an image or a target answers the limit message")
    void rejectsUnknownKeys() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("title", "Bienvenido");
        data.put("subtitle", "");
        data.put("image", image("asset:hero"));
        data.put("primaryButton", button("Agendar cita", targetBlock("agendar")));
        data.put("showOpenBadge", true);
        data.put("extra", "no permitido");
        assertThatThrownBy(() -> validate(withBlocks(List.of(
                        bookingBlock("agendar", "agendar", false),
                        new SiteBlock("hero", SiteContentValidator.TYPE_HERO, false, "inicio", data)))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));

        Map<String, Object> nestedImage = image("asset:hero");
        nestedImage.put("filtro", "no permitido");
        Map<String, Object> heroData = new LinkedHashMap<>();
        heroData.put("title", "Bienvenido");
        heroData.put("image", nestedImage);
        heroData.put("primaryButton", button("Agendar cita", targetBlock("agendar")));
        heroData.put("showOpenBadge", true);
        assertThatThrownBy(() -> validate(withBlocks(List.of(
                        bookingBlock("agendar", "agendar", false),
                        new SiteBlock("hero", SiteContentValidator.TYPE_HERO, false, "inicio", heroData)))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));

        Map<String, Object> badTarget = new LinkedHashMap<>();
        badTarget.put("kind", SiteTarget.KIND_BLOCK);
        badTarget.put("blockId", "agendar");
        badTarget.put("extra", "no permitido");
        Map<String, Object> ctaData = new LinkedHashMap<>();
        ctaData.put("title", "Reserva");
        ctaData.put("button", button("Agendar cita", badTarget));
        assertThatThrownBy(() -> validate(withBlocks(List.of(
                        bookingBlock("agendar", "agendar", false),
                        new SiteBlock("cta", SiteContentValidator.TYPE_CTA, false, "cta", ctaData)))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    @Test
    @DisplayName("CP-RF20-06: a scheme-less wa.me target is rejected")
    void rejectsSchemeLessWhatsAppTarget() {
        assertThatThrownBy(() -> {
            SiteContent content = new SiteContent(
                    SiteContent.CURRENT_SCHEMA_VERSION,
                    new SiteHeader(List.of(), "WhatsApp", SiteTarget.toUrl("wa.me/573001234567")),
                    List.of(bookingBlock("agendar", "agendar", false)),
                    new SiteFooter(""));
            validate(content);
        })
                .isInstanceOfSatisfying(
                        SiteTargetInvalidException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(TARGET_INVALID));
    }

    @Test
    @DisplayName("CP-RF20-12: accepts the default document unchanged")
    void acceptsDefaultDocument() {
        assertThatCode(() -> validate(SiteDefaultDocument.defaultContent()))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("CP-RF20-12: accepts SEO within limits")
    void acceptsSeoWithinLimits() {
        assertThatCode(
                        () ->
                                validate(
                                        withSeo(
                                                new SiteSeo(
                                                        "a".repeat(70),
                                                        "b".repeat(160),
                                                        new SiteImage(
                                                                "https://res.cloudinary.com/demo/image/upload/seo.png",
                                                                "")))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("CP-RF20-12: rejects SEO texts over their limits")
    void rejectsSeoTextOverLimit() {
        assertThatThrownBy(
                        () ->
                                validate(
                                        withSeo(new SiteSeo("a".repeat(71), "", null))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
        assertThatThrownBy(
                        () ->
                                validate(
                                        withSeo(new SiteSeo("", "b".repeat(161), null))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    @Test
    @DisplayName("CP-RF20-12: rejects a share image outside the editor")
    void rejectsSeoImageOutsideEditor() {
        assertThatThrownBy(
                        () ->
                                validate(
                                        withSeo(
                                                new SiteSeo(
                                                        "",
                                                        "",
                                                        new SiteImage(
                                                                "https://example.com/share.png",
                                                                null)))))
                .isInstanceOfSatisfying(
                        SiteImageInvalidException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(IMAGE_INVALID));
    }

    @Test
    @DisplayName("CP-RF20-12: hero texts use the shorter hero limits")
    void rejectsHeroTextOverLimit() {
        assertThatThrownBy(() -> validate(heroContentWithData(heroData("a".repeat(61), "Bienvenido", ""))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
        assertThatThrownBy(() -> validate(heroContentWithData(heroData("", "a".repeat(81), ""))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
        assertThatThrownBy(() -> validate(heroContentWithData(heroData("", "Bienvenido", "a".repeat(201)))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    @Test
    @DisplayName("CP-RF20-12: accepts the optional header and block flags")
    void acceptsOptionalFlags() {
        SiteHeader header =
                new SiteHeader(
                        List.of(), "Agendar cita", SiteTarget.toBlock("agendar"), false, true);
        assertThatCode(() -> validate(withHeaderAndBlocks(header, List.of(bookingBlock("agendar", "agendar", false)))))
                .doesNotThrowAnyException();

        Map<String, Object> teamData = new LinkedHashMap<>();
        teamData.put("title", "Equipo");
        teamData.put("subtitle", "");
        teamData.put("showSpecialty", true);
        Map<String, Object> contactData = new LinkedHashMap<>();
        contactData.put("title", "Contacto");
        contactData.put("subtitle", "");
        contactData.put("showMessageForm", false);
        Map<String, Object> hoursData = new LinkedHashMap<>();
        hoursData.put("title", "Horarios");
        hoursData.put("subtitle", "");
        hoursData.put("image", image("asset:clinica"));
        hoursData.put("showMapsButtons", true);
        hoursData.put("showCallButton", false);
        assertThatCode(
                        () ->
                                validate(
                                        withBlocks(
                                                List.of(
                                                        bookingBlock("agendar", "agendar", false),
                                                        new SiteBlock(
                                                                "team",
                                                                SiteContentValidator.TYPE_TEAM,
                                                                false,
                                                                "equipo",
                                                                teamData),
                                                        new SiteBlock(
                                                                "contact",
                                                                SiteContentValidator.TYPE_CONTACT,
                                                                false,
                                                                "contacto",
                                                                contactData),
                                                        new SiteBlock(
                                                                "hours",
                                                                SiteContentValidator.TYPE_HOURS_LOCATION,
                                                                false,
                                                                "horarios",
                                                                hoursData)))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("CP-RF20-12: rejects a non boolean block option")
    void rejectsNonBooleanBlockOption() {
        Map<String, Object> teamData = new LinkedHashMap<>();
        teamData.put("title", "Equipo");
        teamData.put("subtitle", "");
        teamData.put("showSpecialty", "sí");
        assertThatThrownBy(
                        () ->
                                validate(
                                        withBlocks(
                                                List.of(
                                                        bookingBlock("agendar", "agendar", false),
                                                        new SiteBlock(
                                                                "team",
                                                                SiteContentValidator.TYPE_TEAM,
                                                                false,
                                                                "equipo",
                                                                teamData)))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    @Test
    @DisplayName("CP-RF20-15: accepts a testimonials block within limits")
    void acceptsTestimonials() {
        assertThatCode(
                        () ->
                                validate(
                                        withBlocks(
                                                List.of(
                                                        bookingBlock("agendar", "agendar", false),
                                                        testimonialsBlock(
                                                                testimonial("Excelente atención.", "Ana"),
                                                                testimonial("Muy puntuales.", "Luis"))))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("CP-RF20-15: rejects testimonials without items")
    void rejectsTestimonialsWithoutItems() {
        assertThatThrownBy(
                        () ->
                                validate(
                                        withBlocks(
                                                List.of(
                                                        bookingBlock("agendar", "agendar", false),
                                                        testimonialsBlock()))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    @Test
    @DisplayName("CP-RF20-15: rejects testimonials over their limits")
    void rejectsTestimonialsOverLimits() {
        List<Map<String, Object>> thirteen = new ArrayList<>();
        for (int index = 0; index < 13; index++) {
            thirteen.add(testimonial("Buen servicio número " + index, "Paciente " + index));
        }
        assertThatThrownBy(
                        () ->
                                validate(
                                        withBlocks(
                                                List.of(
                                                        bookingBlock("agendar", "agendar", false),
                                                        testimonialsBlock(
                                                                thirteen.toArray(
                                                                        new Map[0]))))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));

        assertThatThrownBy(
                        () ->
                                validate(
                                        withBlocks(
                                                List.of(
                                                        bookingBlock("agendar", "agendar", false),
                                                        testimonialsBlock(
                                                                testimonial("a".repeat(301), "Ana"))))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));

        assertThatThrownBy(
                        () ->
                                validate(
                                        withBlocks(
                                                List.of(
                                                        bookingBlock("agendar", "agendar", false),
                                                        testimonialsBlock(
                                                                testimonial("Excelente.", "a".repeat(81)))))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));

        assertThatThrownBy(
                        () ->
                                validate(
                                        withBlocks(
                                                List.of(
                                                        bookingBlock("agendar", "agendar", false),
                                                        testimonialsBlock("T".repeat(121), "S", testimonial("Excelente.", "Ana"))))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    @Test
    @DisplayName("CP-RF20-15: rejects unknown testimonial keys")
    void rejectsUnknownTestimonialKeys() {
        Map<String, Object> item = testimonial("Excelente.", "Ana");
        item.put("rating", 5);
        assertThatThrownBy(
                        () ->
                                validate(
                                        withBlocks(
                                                List.of(
                                                        bookingBlock("agendar", "agendar", false),
                                                        testimonialsBlock(item)))))
                .isInstanceOfSatisfying(
                        SiteLimitExceededException.class,
                        error -> assertThat(error.getDetail()).isEqualTo(LIMIT));
    }

    private static void validate(SiteContent content) {
        SiteContentValidator.validate(content, CLOUD_NAME);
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

    private static SiteContent heroContentWithImage(String url) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("title", "Bienvenido");
        data.put("subtitle", "");
        data.put("image", image(url));
        data.put("primaryButton", button("Agendar cita", targetBlock("agendar")));
        data.put("showOpenBadge", true);
        return withBlocks(List.of(
                bookingBlock("agendar", "agendar", false),
                new SiteBlock("hero", SiteContentValidator.TYPE_HERO, false, "inicio", data)));
    }

    private static SiteContent heroContentWithData(Map<String, Object> data) {
        return withBlocks(List.of(
                bookingBlock("agendar", "agendar", false),
                new SiteBlock("hero", SiteContentValidator.TYPE_HERO, false, "inicio", data)));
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

    private static SiteContent withSeo(SiteSeo seo) {
        return new SiteContent(
                SiteContent.CURRENT_SCHEMA_VERSION,
                new SiteHeader(List.of(), "Agendar cita", SiteTarget.toBlock("agendar")),
                List.of(bookingBlock("agendar", "agendar", false)),
                new SiteFooter(""),
                seo);
    }

    private static SiteContent withHeaderAndBlocks(SiteHeader header, List<SiteBlock> blocks) {
        return new SiteContent(
                SiteContent.CURRENT_SCHEMA_VERSION, header, blocks, new SiteFooter(""), null);
    }

    private static Map<String, Object> heroData(String eyebrow, String title, String subtitle) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("eyebrow", eyebrow);
        data.put("title", title);
        data.put("subtitle", subtitle);
        data.put("image", image("asset:hero"));
        data.put("primaryButton", button("Agendar cita", targetBlock("agendar")));
        data.put("showOpenBadge", true);
        return data;
    }

    private static SiteBlock testimonialsBlock(Map<String, Object>... items) {
        return testimonialsBlock("Testimonios", "", items);
    }

    private static SiteBlock testimonialsBlock(String title, String subtitle, Map<String, Object>... items) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("title", title);
        data.put("subtitle", subtitle);
        data.put("items", List.of(items));
        return new SiteBlock(
                "testimonios", SiteContentValidator.TYPE_TESTIMONIALS, false, "testimonios", data);
    }

    private static Map<String, Object> testimonial(String quote, String author) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("quote", quote);
        item.put("author", author);
        return item;
    }
}
