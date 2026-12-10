package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

import java.util.Map;

/**
 * One editable section of the public site. The {@code data} map holds the fields of
 * the concrete block type declared in {@link SiteContentValidator}; keeping it as a
 * plain map leaves the domain independent from the JSON library.
 */
public record SiteBlock(String id, String type, boolean hidden, String anchor, Map<String, Object> data) {
}
