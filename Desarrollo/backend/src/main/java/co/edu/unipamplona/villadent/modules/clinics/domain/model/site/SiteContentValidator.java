package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteBlockTypeInvalidException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteBookingHiddenException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteBookingRequiredException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteContentInvalidException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteImageInvalidException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteLimitExceededException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteTargetInvalidException;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Validates the whole site document. Every rule maps to a stable S6 message so the editor can
 * show a precise error. The validator is pure domain code and defensively reads the untyped
 * block data, because block payloads vary per type.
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
                    TYPE_CTA);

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
    private static final String CLOUDINARY_PREFIX = "https://res.cloudinary.com/";

    private SiteContentValidator() {}

    public static void validate(SiteContent content) {
        if (content == null || content.header() == null || content.footer() == null) {
            throw new SiteContentInvalidException();
        }

        List<SiteBlock> blocks = content.blocks();
        if (blocks == null) {
            throw new SiteBookingRequiredException();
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
            } else if (block.hidden()) {
                // Hidden blocks still exist for target resolution; nothing else to enforce here.
                block.hidden();
            }
            validateBlockData(block);
        }

        if (bookings != 1) {
            throw new SiteBookingRequiredException();
        }
        if (blocks.size() > MAX_BLOCKS) {
            throw new SiteLimitExceededException();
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

        validateAllBlockTargets(blocks, blockIds);
    }

    private static void validateBlockData(SiteBlock block) {
        Map<String, Object> data = block.data();
        if (data == null) {
            throw new SiteLimitExceededException();
        }
        switch (block.type()) {
            case TYPE_HERO -> {
                optionalText(data, "eyebrow", MAX_LABEL);
                requireText(data, "title", 1, MAX_TITLE);
                optionalText(data, "subtitle", MAX_BODY);
                validateImageData(data.get("image"));
                validateButtonData(data.get("primaryButton"));
                if (data.containsKey("secondaryButton") && data.get("secondaryButton") != null) {
                    validateButtonData(data.get("secondaryButton"));
                }
            }
            case TYPE_QUICK_INFO -> {
                // Three booleans; anything missing is treated as false by the renderer.
                data.get("showHours");
                data.get("showPhone");
                data.get("showAddress");
            }
            case TYPE_BOOKING, TYPE_SERVICES, TYPE_TEAM, TYPE_CONTACT -> {
                requireText(data, "title", 1, MAX_TITLE);
                optionalText(data, "subtitle", MAX_BODY);
            }
            case TYPE_HOURS_LOCATION -> {
                requireText(data, "title", 1, MAX_TITLE);
                optionalText(data, "subtitle", MAX_BODY);
                validateImageData(data.get("image"));
            }
            case TYPE_TEXT -> {
                optionalText(data, "title", MAX_TITLE);
                requireText(data, "body", 0, MAX_BODY);
            }
            case TYPE_IMAGE_TEXT -> {
                requireText(data, "title", 1, MAX_TITLE);
                requireText(data, "body", 0, MAX_BODY);
                validateImageData(data.get("image"));
                Object side = data.get("imageSide");
                if (side == null
                        || (!"left".equals(String.valueOf(side)) && !"right".equals(String.valueOf(side)))) {
                    throw new SiteLimitExceededException();
                }
                if (data.containsKey("button") && data.get("button") != null) {
                    validateButtonData(data.get("button"));
                }
            }
            case TYPE_GALLERY -> {
                optionalText(data, "title", MAX_TITLE);
                List<Object> images = asList(data.get("images"));
                if (images == null || images.isEmpty() || images.size() > MAX_GALLERY_IMAGES) {
                    throw new SiteLimitExceededException();
                }
                images.forEach(SiteContentValidator::validateImageData);
            }
            case TYPE_FAQ -> {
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
                    requireText(entry, "question", 1, MAX_FAQ_QUESTION);
                    requireText(entry, "answer", 1, MAX_FAQ_ANSWER);
                }
            }
            case TYPE_CTA -> {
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
        if (button != null) {
            validateTargetData(button.get("target"), blockIds);
        }
    }

    private static void validateButtonData(Object value) {
        Map<String, Object> button = asMap(value);
        if (button == null) {
            throw new SiteTargetInvalidException();
        }
        requireText(button, "label", 1, MAX_LABEL);
        if (button.get("target") == null) {
            throw new SiteTargetInvalidException();
        }
    }

    private static void validateImageData(Object value) {
        Map<String, Object> image = asMap(value);
        if (image == null) {
            throw new SiteImageInvalidException();
        }
        String url = text(image, "url");
        if (url == null || !isAllowedImageUrl(url)) {
            throw new SiteImageInvalidException();
        }
        String alt = text(image, "alt");
        if (alt != null && alt.length() > MAX_IMAGE_ALT) {
            throw new SiteLimitExceededException();
        }
    }

    private static boolean isAllowedImageUrl(String url) {
        if ("asset:hero".equals(url) || "asset:clinica".equals(url)) {
            return true;
        }
        return url.startsWith(CLOUDINARY_PREFIX);
    }

    private static void validateTarget(SiteTarget target, Set<String> blockIds) {
        if (target == null) {
            throw new SiteTargetInvalidException();
        }
        if (SiteTarget.KIND_BLOCK.equals(target.kind())) {
            if (target.blockId() == null || target.blockId().isBlank() || !blockIds.contains(target.blockId())) {
                throw new SiteTargetInvalidException();
            }
            return;
        }
        if (SiteTarget.KIND_URL.equals(target.kind())) {
            String url = target.url();
            if (url == null
                    || url.isBlank()
                    || url.length() > MAX_URL
                    || !(url.startsWith("https://")
                            || url.startsWith("tel:")
                            || url.startsWith("mailto:")
                            || url.startsWith("wa.me")
                            || url.startsWith("https://wa.me"))) {
                throw new SiteTargetInvalidException();
            }
            return;
        }
        throw new SiteTargetInvalidException();
    }

    private static void validateTargetData(Object value, Set<String> blockIds) {
        Map<String, Object> target = asMap(value);
        if (target == null) {
            throw new SiteTargetInvalidException();
        }
        validateTarget(
                new SiteTarget(text(target, "kind"), text(target, "blockId"), text(target, "url")),
                blockIds);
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

    private static String text(Map<String, Object> data, String key) {
        Object value = data.get(key);
        return value == null ? null : String.valueOf(value);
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
