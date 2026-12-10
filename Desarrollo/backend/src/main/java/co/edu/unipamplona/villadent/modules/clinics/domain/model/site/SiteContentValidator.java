package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteBlockTypeInvalidException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteBookingHiddenException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteBookingRequiredException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteContentInvalidException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteImageInvalidException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteLimitExceededException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteTargetInvalidException;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Validates the whole site document. Every rule maps to a stable S6 message so the editor can
 * show a precise error. The validator is pure domain code and defensively reads the untyped
 * block data, because block payloads vary per type.
 *
 * <p>The data of every block is whitelisted: unknown keys, wrong JSON types and unknown nested
 * keys are rejected so an invalid document is never stored.
 */
public final class SiteContentValidator {

    public static final String TYPE_HERO = "hero";
    public static final String TYPE_QUICK_INFO = "quickInfo";
    public static final String TYPE_BOOKING = "booking";
    public static final String TYPE_SERVICES = "services";
    public static final String TYPE_TEAM = "team";
    public static final String TYPE_HOURS_LOCATION = "hoursLocation";
    public static final String TYPE_CONTACT = "contact";
    public static final String TYPE_TEXT = "text";
    public static final String TYPE_IMAGE_TEXT = "imageText";
    public static final String TYPE_GALLERY = "gallery";
    public static final String TYPE_FAQ = "faq";
    public static final String TYPE_CTA = "cta";
    public static final String TYPE_TESTIMONIALS = "testimonials";

    public static final Set<String> BLOCK_TYPES =
            Set.of(
                    TYPE_HERO,
                    TYPE_QUICK_INFO,
                    TYPE_BOOKING,
                    TYPE_SERVICES,
                    TYPE_TEAM,
                    TYPE_HOURS_LOCATION,
                    TYPE_CONTACT,
                    TYPE_TEXT,
                    TYPE_IMAGE_TEXT,
                    TYPE_GALLERY,
                    TYPE_FAQ,
                    TYPE_CTA,
                    TYPE_TESTIMONIALS);

    private static final int MAX_BLOCKS = 30;
    private static final int MAX_NAV_ITEMS = 8;
    private static final int MAX_TITLE = 120;
    private static final int MAX_BODY = 2000;
    private static final int MAX_LABEL = 40;
    private static final int MAX_FOOTER = 300;
    private static final int MAX_ANCHOR = 40;
    private static final int MAX_URL = 500;
    private static final int MAX_IMAGE_ALT = 200;
    private static final int MAX_GALLERY_IMAGES = 12;
    private static final int MAX_FAQ_ITEMS = 20;
    private static final int MAX_FAQ_QUESTION = 200;
    private static final int MAX_FAQ_ANSWER = 2000;
    // S6: the hero uses its own, shorter limits than the rest of the block titles.
    private static final int MAX_HERO_EYEBROW = 60;
    private static final int MAX_HERO_TITLE = 80;
    private static final int MAX_HERO_SUBTITLE = 200;
    private static final int MAX_TESTIMONIALS_SUBTITLE = 200;
    private static final int MAX_TESTIMONIALS_ITEMS = 12;
    private static final int MAX_TESTIMONIAL_QUOTE = 300;
    private static final int MAX_TESTIMONIAL_AUTHOR = 80;
    private static final int MAX_SEO_TITLE = 70;
    private static final int MAX_SEO_DESCRIPTION = 160;
    private static final String ASSET_HERO = "asset:hero";
    private static final String ASSET_CLINICA = "asset:clinica";
    private static final String CLOUDINARY_PREFIX = "https://res.cloudinary.com/";

    private static final Set<String> HERO_KEYS =
            Set.of("eyebrow", "title", "subtitle", "image", "primaryButton", "secondaryButton",
                    "showOpenBadge");
    private static final Set<String> QUICK_INFO_KEYS =
            Set.of("showHours", "showPhone", "showAddress");
    private static final Set<String> TITLE_SUBTITLE_KEYS = Set.of("title", "subtitle");
    private static final Set<String> TEAM_KEYS = Set.of("title", "subtitle", "showSpecialty");
    private static final Set<String> CONTACT_KEYS = Set.of("title", "subtitle", "showMessageForm");
    private static final Set<String> HOURS_LOCATION_KEYS =
            Set.of("title", "subtitle", "image", "showMapsButtons", "showCallButton");
    private static final Set<String> TEXT_KEYS = Set.of("title", "body");
    private static final Set<String> IMAGE_TEXT_KEYS =
            Set.of("title", "body", "image", "imageSide", "button");
    private static final Set<String> GALLERY_KEYS = Set.of("title", "images");
    private static final Set<String> FAQ_KEYS = Set.of("title", "items");
    private static final Set<String> CTA_KEYS = Set.of("title", "body", "button");
    private static final Set<String> TESTIMONIALS_KEYS = Set.of("title", "subtitle", "items");
    private static final Set<String> TESTIMONIAL_ITEM_KEYS = Set.of("quote", "author");
    private static final Set<String> IMAGE_KEYS = Set.of("url", "alt");
    private static final Set<String> BUTTON_KEYS = Set.of("label", "target");
    private static final Set<String> TARGET_KEYS = Set.of("kind", "blockId", "url");
    private static final Set<String> FAQ_ITEM_KEYS = Set.of("question", "answer");

    private SiteContentValidator() {}

    public static void validate(SiteContent content, String cloudinaryCloudName) {
        if (content == null || content.header() == null || content.footer() == null) {
            throw new SiteContentInvalidException();
        }

        List<SiteBlock> blocks = content.blocks();
        if (blocks == null) {
            throw new SiteBookingRequiredException();
        }
        // S6: the global block limit is checked before any per-block rule so a document that is
        // both oversized and invalid reports the limit, not the first invalid block.
        if (blocks.size() > MAX_BLOCKS) {
            throw new SiteLimitExceededException();
        }

        Set<String> blockIds = new HashSet<>();
        Set<String> anchors = new HashSet<>();
        int bookings = 0;
        for (SiteBlock block : blocks) {
            if (block == null || block.type() == null || !BLOCK_TYPES.contains(block.type())) {
                throw new SiteBlockTypeInvalidException();
            }
            if (block.id() == null || block.id().isBlank() || !blockIds.add(block.id())) {
                throw new SiteLimitExceededException();
            }
            if (block.anchor() == null
                    || block.anchor().isBlank()
                    || block.anchor().length() > MAX_ANCHOR
                    || !block.anchor().matches("[a-z0-9-]+")
                    || !anchors.add(block.anchor())) {
                throw new SiteLimitExceededException();
            }
            if (TYPE_BOOKING.equals(block.type())) {
                bookings++;
                if (block.hidden()) {
                    throw new SiteBookingHiddenException();
                }
            }
            validateBlockData(block, cloudinaryCloudName);
        }

        if (bookings != 1) {
            throw new SiteBookingRequiredException();
        }

        SiteHeader header = content.header();
        List<SiteNavItem> navItems = header.navItems();
        if (navItems == null || navItems.size() > MAX_NAV_ITEMS) {
            throw new SiteLimitExceededException();
        }
        requireText(header.ctaLabel(), 1, MAX_LABEL);
        validateTarget(header.ctaTarget(), blockIds);
        for (SiteNavItem navItem : navItems) {
            if (navItem == null) {
                throw new SiteLimitExceededException();
            }
            requireText(navItem.label(), 1, MAX_LABEL);
            validateTarget(navItem.target(), blockIds);
        }

        String footerText = content.footer().text();
        if (footerText != null && footerText.length() > MAX_FOOTER) {
            throw new SiteLimitExceededException();
        }

        validateSeo(content.seo(), cloudinaryCloudName);
        validateAllBlockTargets(blocks, blockIds);
    }

    private static void validateSeo(SiteSeo seo, String cloudinaryCloudName) {
        if (seo == null) {
            return;
        }
        if (seo.title() != null && seo.title().length() > MAX_SEO_TITLE) {
            throw new SiteLimitExceededException();
        }
        if (seo.description() != null && seo.description().length() > MAX_SEO_DESCRIPTION) {
            throw new SiteLimitExceededException();
        }
        if (seo.image() != null) {
            validateImageData(
                    Map.of(
                            "url",
                            seo.image().url() == null ? "" : seo.image().url(),
                            "alt",
                            seo.image().alt() == null ? "" : seo.image().alt()),
                    cloudinaryCloudName);
        }
    }

    private static void validateBlockData(SiteBlock block, String cloudinaryCloudName) {
        Map<String, Object> data = block.data();
        if (data == null) {
            throw new SiteLimitExceededException();
        }
        switch (block.type()) {
            case TYPE_HERO -> {
                requireAllowedKeys(data, HERO_KEYS);
                optionalText(data, "eyebrow", MAX_HERO_EYEBROW);
                requireText(data, "title", 1, MAX_HERO_TITLE);
                optionalText(data, "subtitle", MAX_HERO_SUBTITLE);
                validateImageData(data.get("image"), cloudinaryCloudName);
                validateButtonData(data.get("primaryButton"));
                if (data.get("secondaryButton") != null) {
                    validateButtonData(data.get("secondaryButton"));
                }
                requireBoolean(data, "showOpenBadge");
            }
            case TYPE_QUICK_INFO -> {
                requireAllowedKeys(data, QUICK_INFO_KEYS);
                requireBoolean(data, "showHours");
                requireBoolean(data, "showPhone");
                requireBoolean(data, "showAddress");
            }
            case TYPE_BOOKING, TYPE_SERVICES -> {
                requireAllowedKeys(data, TITLE_SUBTITLE_KEYS);
                requireText(data, "title", 1, MAX_TITLE);
                optionalText(data, "subtitle", MAX_BODY);
            }
            case TYPE_TEAM -> {
                requireAllowedKeys(data, TEAM_KEYS);
                requireText(data, "title", 1, MAX_TITLE);
                optionalText(data, "subtitle", MAX_BODY);
                optionalBoolean(data, "showSpecialty");
            }
            case TYPE_CONTACT -> {
                requireAllowedKeys(data, CONTACT_KEYS);
                requireText(data, "title", 1, MAX_TITLE);
                optionalText(data, "subtitle", MAX_BODY);
                optionalBoolean(data, "showMessageForm");
            }
            case TYPE_HOURS_LOCATION -> {
                requireAllowedKeys(data, HOURS_LOCATION_KEYS);
                requireText(data, "title", 1, MAX_TITLE);
                optionalText(data, "subtitle", MAX_BODY);
                validateImageData(data.get("image"), cloudinaryCloudName);
                optionalBoolean(data, "showMapsButtons");
                optionalBoolean(data, "showCallButton");
            }
            case TYPE_TESTIMONIALS -> {
                requireAllowedKeys(data, TESTIMONIALS_KEYS);
                requireText(data, "title", 1, MAX_TITLE);
                optionalText(data, "subtitle", MAX_TESTIMONIALS_SUBTITLE);
                List<Object> items = asList(data.get("items"));
                if (items == null || items.isEmpty() || items.size() > MAX_TESTIMONIALS_ITEMS) {
                    throw new SiteLimitExceededException();
                }
                for (Object item : items) {
                    Map<String, Object> entry = asMap(item);
                    if (entry == null) {
                        throw new SiteLimitExceededException();
                    }
                    requireAllowedKeys(entry, TESTIMONIAL_ITEM_KEYS);
                    requireText(entry, "quote", 1, MAX_TESTIMONIAL_QUOTE);
                    requireText(entry, "author", 1, MAX_TESTIMONIAL_AUTHOR);
                }
            }
            case TYPE_TEXT -> {
                requireAllowedKeys(data, TEXT_KEYS);
                optionalText(data, "title", MAX_TITLE);
                requireText(data, "body", 0, MAX_BODY);
            }
            case TYPE_IMAGE_TEXT -> {
                requireAllowedKeys(data, IMAGE_TEXT_KEYS);
                requireText(data, "title", 1, MAX_TITLE);
                requireText(data, "body", 0, MAX_BODY);
                validateImageData(data.get("image"), cloudinaryCloudName);
                String side = text(data, "imageSide");
                if (!"left".equals(side) && !"right".equals(side)) {
                    throw new SiteLimitExceededException();
                }
                if (data.get("button") != null) {
                    validateButtonData(data.get("button"));
                }
            }
            case TYPE_GALLERY -> {
                requireAllowedKeys(data, GALLERY_KEYS);
                optionalText(data, "title", MAX_TITLE);
                List<Object> images = asList(data.get("images"));
                if (images == null || images.isEmpty() || images.size() > MAX_GALLERY_IMAGES) {
                    throw new SiteLimitExceededException();
                }
                for (Object image : images) {
                    validateImageData(image, cloudinaryCloudName);
                }
            }
            case TYPE_FAQ -> {
                requireAllowedKeys(data, FAQ_KEYS);
                optionalText(data, "title", MAX_TITLE);
                List<Object> items = asList(data.get("items"));
                if (items == null || items.isEmpty() || items.size() > MAX_FAQ_ITEMS) {
                    throw new SiteLimitExceededException();
                }
                for (Object item : items) {
                    Map<String, Object> entry = asMap(item);
                    if (entry == null) {
                        throw new SiteLimitExceededException();
                    }
                    requireAllowedKeys(entry, FAQ_ITEM_KEYS);
                    requireText(entry, "question", 1, MAX_FAQ_QUESTION);
                    requireText(entry, "answer", 1, MAX_FAQ_ANSWER);
                }
            }
            case TYPE_CTA -> {
                requireAllowedKeys(data, CTA_KEYS);
                requireText(data, "title", 1, MAX_TITLE);
                optionalText(data, "body", MAX_BODY);
                validateButtonData(data.get("button"));
            }
            default -> throw new SiteBlockTypeInvalidException();
        }
    }

    private static void validateAllBlockTargets(List<SiteBlock> blocks, Set<String> blockIds) {
        for (SiteBlock block : blocks) {
            Map<String, Object> data = block.data();
            if (data == null) {
                continue;
            }
            validateButtonTargetIfPresent(data, "primaryButton", blockIds);
            validateButtonTargetIfPresent(data, "secondaryButton", blockIds);
            validateButtonTargetIfPresent(data, "button", blockIds);
        }
    }

    private static void validateButtonTargetIfPresent(
            Map<String, Object> data, String key, Set<String> blockIds) {
        Map<String, Object> button = asMap(data.get(key));
        if (button != null && button.get("target") != null) {
            validateTargetData(button.get("target"), blockIds);
        }
    }

    private static void validateButtonData(Object value) {
        Map<String, Object> button = asMap(value);
        if (button == null) {
            throw new SiteTargetInvalidException();
        }
        requireAllowedKeys(button, BUTTON_KEYS);
        requireText(button, "label", 1, MAX_LABEL);
        if (button.get("target") == null) {
            throw new SiteTargetInvalidException();
        }
    }

    private static void validateImageData(Object value, String cloudinaryCloudName) {
        Map<String, Object> image = asMap(value);
        if (image == null) {
            throw new SiteImageInvalidException();
        }
        requireAllowedKeys(image, IMAGE_KEYS);
        String url = text(image, "url");
        if (url == null || !isAllowedImageUrl(url, cloudinaryCloudName)) {
            throw new SiteImageInvalidException();
        }
        String alt = text(image, "alt");
        if (alt != null && alt.length() > MAX_IMAGE_ALT) {
            throw new SiteLimitExceededException();
        }
    }

    private static boolean isAllowedImageUrl(String url, String cloudinaryCloudName) {
        if (ASSET_HERO.equals(url) || ASSET_CLINICA.equals(url)) {
            return true;
        }
        if (url.length() > MAX_URL || cloudinaryCloudName == null || cloudinaryCloudName.isBlank()) {
            return false;
        }
        return url.startsWith(CLOUDINARY_PREFIX + cloudinaryCloudName + "/");
    }

    private static void validateTarget(SiteTarget target, Set<String> blockIds) {
        if (target == null) {
            throw new SiteTargetInvalidException();
        }
        if (SiteTarget.KIND_BLOCK.equals(target.kind())) {
            if (target.blockId() == null
                    || target.blockId().isBlank()
                    || !blockIds.contains(target.blockId())) {
                throw new SiteTargetInvalidException();
            }
            return;
        }
        if (SiteTarget.KIND_URL.equals(target.kind())) {
            if (!isAllowedTargetUrl(target.url())) {
                throw new SiteTargetInvalidException();
            }
            return;
        }
        throw new SiteTargetInvalidException();
    }

    private static boolean isAllowedTargetUrl(String url) {
        if (url == null || url.isBlank() || url.length() > MAX_URL) {
            return false;
        }
        if (url.startsWith("https://")) {
            return hasHost(url);
        }
        if (url.startsWith("tel:")) {
            return url.length() > "tel:".length();
        }
        if (url.startsWith("mailto:")) {
            String address = url.substring("mailto:".length());
            return !address.isBlank() && address.contains("@");
        }
        return false;
    }

    private static boolean hasHost(String url) {
        try {
            String host = new URI(url).getHost();
            return host != null && !host.isBlank();
        } catch (URISyntaxException exception) {
            return false;
        }
    }

    private static void validateTargetData(Object value, Set<String> blockIds) {
        Map<String, Object> target = asMap(value);
        if (target == null) {
            throw new SiteTargetInvalidException();
        }
        requireAllowedKeys(target, TARGET_KEYS);
        validateTarget(
                new SiteTarget(text(target, "kind"), text(target, "blockId"), text(target, "url")),
                blockIds);
    }

    private static void requireAllowedKeys(Map<String, Object> data, Set<String> allowed) {
        for (String key : data.keySet()) {
            if (!allowed.contains(key)) {
                throw new SiteLimitExceededException();
            }
        }
    }

    private static void requireBoolean(Map<String, Object> data, String key) {
        if (!(data.get(key) instanceof Boolean)) {
            throw new SiteLimitExceededException();
        }
    }

    private static void optionalBoolean(Map<String, Object> data, String key) {
        Object value = data.get(key);
        if (value != null && !(value instanceof Boolean)) {
            throw new SiteLimitExceededException();
        }
    }

    private static void requireText(Map<String, Object> data, String key, int min, int max) {
        requireText(text(data, key), min, max);
    }

    private static void requireText(String value, int min, int max) {
        if (value == null || value.length() < min || value.length() > max) {
            throw new SiteLimitExceededException();
        }
    }

    private static void optionalText(Map<String, Object> data, String key, int max) {
        String value = text(data, key);
        if (value != null && value.length() > max) {
            throw new SiteLimitExceededException();
        }
    }

    /**
     * Reads a JSON string field. A present value of another JSON type is a validation error, not
     * a silent string conversion.
     */
    private static String text(Map<String, Object> data, String key) {
        Object value = data.get(key);
        if (value == null) {
            return null;
        }
        if (value instanceof String string) {
            return string;
        }
        throw new SiteLimitExceededException();
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object value) {
        if (value instanceof Map<?, ?> map) {
            return (Map<String, Object>) map;
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private static List<Object> asList(Object value) {
        if (value instanceof List<?> list) {
            return (List<Object>) list;
        }
        return null;
    }
}
