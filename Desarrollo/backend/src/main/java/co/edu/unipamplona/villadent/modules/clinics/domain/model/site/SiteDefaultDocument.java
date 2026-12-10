package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Builds the default site document of a clinic. It reproduces the landing page that existed before
 * the editor shipped, using the {@code {clinica}} token wherever the clinic name is displayed.
 */
public final class SiteDefaultDocument {

    public static final String CLINIC_TOKEN = "{clinica}";

    public static final String HERO_TITLE = "Tu cita en {clinica}, en menos de un minuto.";
    public static final String HERO_SUBTITLE =
            "Sin llamadas ni esperas. Escoge procedimiento, profesional y hora;"
                    + " te confirmamos y recordamos por WhatsApp.";
    public static final String FOOTER_TEXT = "¡No dejes pasar la oportunidad de cuidar tu sonrisa!";

    public static final String ID_HERO = "b-hero";
    public static final String ID_QUICK_INFO = "b-quick";
    public static final String ID_BOOKING = "b-booking";
    public static final String ID_SERVICES = "b-services";
    public static final String ID_TEAM = "b-team";
    public static final String ID_HOURS_LOCATION = "b-hours";
    public static final String ID_CONTACT = "b-contact";

    private static final String IMAGE_HERO = "asset:hero";
    private static final String IMAGE_CLINICA = "asset:clinica";

    private SiteDefaultDocument() {}

    public static SiteContent defaultContent() {
        List<SiteBlock> blocks =
                List.of(
                        new SiteBlock(ID_HERO, SiteContentValidator.TYPE_HERO, false, "inicio", heroData()),
                        new SiteBlock(
                                ID_QUICK_INFO,
                                SiteContentValidator.TYPE_QUICK_INFO,
                                false,
                                "informacion",
                                quickInfoData()),
                        new SiteBlock(
                                ID_BOOKING,
                                SiteContentValidator.TYPE_BOOKING,
                                false,
                                "agendar",
                                bookingData()),
                        new SiteBlock(
                                ID_SERVICES,
                                SiteContentValidator.TYPE_SERVICES,
                                false,
                                "servicios",
                                titleSubtitle("Precios claros desde el inicio", "")),
                        new SiteBlock(
                                ID_TEAM,
                                SiteContentValidator.TYPE_TEAM,
                                false,
                                "equipo",
                                titleSubtitle("Las personas que te atienden", "")),
                        new SiteBlock(
                                ID_HOURS_LOCATION,
                                SiteContentValidator.TYPE_HOURS_LOCATION,
                                false,
                                "horarios",
                                hoursLocationData()),
                        new SiteBlock(
                                ID_CONTACT,
                                SiteContentValidator.TYPE_CONTACT,
                                false,
                                "contacto",
                                titleSubtitle(
                                        "¿Tienes una pregunta antes de agendar?",
                                        "Escríbenos y te respondemos por WhatsApp dentro del horario"
                                                + " de atención.")));

        List<SiteNavItem> navItems =
                List.of(
                        new SiteNavItem("Servicios", SiteTarget.toBlock(ID_SERVICES)),
                        new SiteNavItem("Equipo", SiteTarget.toBlock(ID_TEAM)),
                        new SiteNavItem("Horarios", SiteTarget.toBlock(ID_HOURS_LOCATION)),
                        new SiteNavItem("Ubicación", SiteTarget.toBlock(ID_HOURS_LOCATION)),
                        new SiteNavItem("Contacto", SiteTarget.toBlock(ID_CONTACT)));

        SiteHeader header =
                new SiteHeader(navItems, "Agendar cita", SiteTarget.toBlock(ID_BOOKING));
        return new SiteContent(
                SiteContent.CURRENT_SCHEMA_VERSION, header, blocks, new SiteFooter(FOOTER_TEXT));
    }

    private static Map<String, Object> heroData() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("title", HERO_TITLE);
        data.put("subtitle", HERO_SUBTITLE);
        data.put("image", image(IMAGE_HERO, "Paciente sonriendo en el sillón odontológico"));
        data.put(
                "primaryButton",
                button("Agendar cita", SiteTarget.toBlock(ID_BOOKING)));
        data.put(
                "secondaryButton",
                button("Ver precios", SiteTarget.toBlock(ID_SERVICES)));
        data.put("showOpenBadge", true);
        return data;
    }

    private static Map<String, Object> quickInfoData() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("showHours", true);
        data.put("showPhone", true);
        data.put("showAddress", true);
        return data;
    }

    private static Map<String, Object> bookingData() {
        return titleSubtitle(
                "Reserva tu cita en pocos pasos",
                "Tu resumen se actualiza a medida que eliges. Puedes volver atrás cuando quieras.");
    }

    private static Map<String, Object> hoursLocationData() {
        Map<String, Object> data = titleSubtitle("Cuándo atendemos", "");
        data.put("image", image(IMAGE_CLINICA, "Recepción de la clínica"));
        return data;
    }

    private static Map<String, Object> titleSubtitle(String title, String subtitle) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("title", title);
        data.put("subtitle", subtitle);
        return data;
    }

    private static Map<String, Object> image(String url, String alt) {
        Map<String, Object> image = new LinkedHashMap<>();
        image.put("url", url);
        image.put("alt", alt);
        return image;
    }

    private static Map<String, Object> button(String label, SiteTarget target) {
        Map<String, Object> button = new LinkedHashMap<>();
        button.put("label", label);
        Map<String, Object> targetData = new LinkedHashMap<>();
        targetData.put("kind", target.kind());
        if (target.blockId() != null) {
            targetData.put("blockId", target.blockId());
        }
        if (target.url() != null) {
            targetData.put("url", target.url());
        }
        button.put("target", targetData);
        return button;
    }
}
