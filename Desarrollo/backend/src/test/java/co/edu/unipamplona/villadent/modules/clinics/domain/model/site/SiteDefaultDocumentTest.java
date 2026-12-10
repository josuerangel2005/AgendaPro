package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** The generated default site reproduces today's landing page and is always a valid document. */
class SiteDefaultDocumentTest {

    @Test
    @DisplayName("CP-RF20-01: the default document is valid")
    void defaultDocumentIsValid() {
        SiteContent content = SiteDefaultDocument.defaultContent();
        assertThatCode(() -> SiteContentValidator.validate(content, "demo"))
                .doesNotThrowAnyException();
        assertThat(content.schemaVersion()).isEqualTo(SiteContent.CURRENT_SCHEMA_VERSION);
    }

    @Test
    @DisplayName("CP-RF20-01: the default document keeps the landing sections and order")
    void keepsSectionOrder() {
        List<String> types = SiteDefaultDocument.defaultContent().blocks().stream()
                .map(SiteBlock::type)
                .toList();
        assertThat(types)
                .containsExactly(
                        "hero", "quickInfo", "booking", "services", "team", "hoursLocation", "contact");
    }

    @Test
    @DisplayName("CP-RF20-01: the hero reproduces the current landing text with the clinic token")
    void heroReproducesLanding() {
        SiteBlock hero = block(SiteDefaultDocument.ID_HERO);
        assertThat(hero.data().get("title"))
                .isEqualTo("Tu cita en {clinica}, en menos de un minuto.");
        assertThat(hero.data()).doesNotContainKey("eyebrow");
        @SuppressWarnings("unchecked")
        Map<String, Object> image = (Map<String, Object>) hero.data().get("image");
        assertThat(image).containsEntry("url", "asset:hero");
    }

    @Test
    @DisplayName("CP-RF20-01: the header links to servicios, equipo, horarios, ubicacion and contacto")
    void headerLinksSections() {
        SiteHeader header = SiteDefaultDocument.defaultContent().header();
        assertThat(header.navItems()).extracting(SiteNavItem::label)
                .containsExactly("Servicios", "Equipo", "Horarios", "Ubicación", "Contacto");
        assertThat(header.navItems()).allSatisfy(item ->
                assertThat(item.target().kind()).isEqualTo(SiteTarget.KIND_BLOCK));
        assertThat(header.ctaLabel()).isEqualTo("Agendar cita");
        assertThat(header.ctaTarget().blockId()).isEqualTo(SiteDefaultDocument.ID_BOOKING);
    }

    @Test
    @DisplayName("CP-RF20-01: the footer keeps the landing closing message")
    void footerKeepsMessage() {
        assertThat(SiteDefaultDocument.defaultContent().footer().text())
                .isEqualTo("¡No dejes pasar la oportunidad de cuidar tu sonrisa!");
    }

    @Test
    @DisplayName("CP-RF20-01: the location image uses the clinic asset")
    void locationImageUsesClinicAsset() {
        SiteBlock hoursLocation = block(SiteDefaultDocument.ID_HOURS_LOCATION);
        @SuppressWarnings("unchecked")
        Map<String, Object> image = (Map<String, Object>) hoursLocation.data().get("image");
        assertThat(image).containsEntry("url", "asset:clinica");
    }

    private static SiteBlock block(String id) {
        return SiteDefaultDocument.defaultContent().blocks().stream()
                .filter(block -> id.equals(block.id()))
                .findFirst()
                .orElseThrow();
    }
}
