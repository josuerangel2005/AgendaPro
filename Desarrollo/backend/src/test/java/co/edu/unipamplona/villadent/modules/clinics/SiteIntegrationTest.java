package co.edu.unipamplona.villadent.modules.clinics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteBlock;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContentValidator;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteDefaultDocument;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteHeader;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteNavItem;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteTarget;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteImageStorage;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.RolePermissions;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import tools.jackson.databind.ObjectMapper;

/**
 * S5: the auxiliary manages the public page of its own clinic with a draft that only becomes
 * public when it is published. Covers the backend cases CP-RF20-01, 03, 06, 07, 08 and 09.
 */
@Import({TestcontainersConfiguration.class, SiteIntegrationTest.FakeSiteImageStorage.class})
@SpringBootTest(properties = {
        "app.bootstrap-admin.enabled=false",
        "app.cloudinary.cloud-name=demo"
})
@AutoConfigureMockMvc
class SiteIntegrationTest {

    static final String SITE = "/api/v1/clinic/site";
    static final String PUBLIC_CLINIC = "/api/v1/public/clinic";
    static final String SLUG_HEADER = "X-Clinic-Slug";

    static final String BOOKING_REQUIRED = "La página debe incluir un bloque de agendamiento.";
    static final String BOOKING_HIDDEN = "El bloque de agendamiento no se puede ocultar.";
    static final String BLOCK_TYPE_INVALID = "Tipo de bloque no válido.";
    static final String IMAGE_INVALID = "La imagen debe subirse desde el editor.";
    static final String LIMIT_EXCEEDED =
            "Revisa los campos marcados: hay textos demasiado largos o listas con demasiados elementos.";
    static final String TARGET_INVALID =
            "Un enlace apunta a una sección que no existe o a una dirección no válida.";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;

    long clinicId;
    String slug;

    @TestConfiguration(proxyBeanMethods = false)
    static class FakeSiteImageStorage {
        @Bean
        @Primary
        SiteImageStorage fakeSiteImageStorage() {
            return (bytes, contentType) ->
                    "https://res.cloudinary.com/demo/image/upload/site-" + bytes.length + ".png";
        }
    }

    @BeforeEach
    void seedClinic() {
        slug = "sitio-" + UUID.randomUUID();
        clinicId = TenantTestSupport.createClinic(db, slug, "Clínica Sitio", true);
    }

    RequestPostProcessor as(String role) {
        return asFor(role, clinicId);
    }

    RequestPostProcessor asFor(String role, long tenantId) {
        List<GrantedAuthority> authorities = new ArrayList<>();
        authorities.add(new SimpleGrantedAuthority("ROLE_" + role));
        RolePermissions.permissionsFor(Role.valueOf(role)).stream()
                .map(permission -> new SimpleGrantedAuthority(permission.code()))
                .forEach(authorities::add);
        return jwt().jwt(token -> token.claim("userId", 1L).claim("role", role).claim("clinicId", tenantId))
                .authorities(authorities.toArray(GrantedAuthority[]::new));
    }

    @Test
    @DisplayName("CP-RF20-01: a clinic without a saved page gets the landing default as draft and published")
    void returnsTheDefaultDocumentWhenNothingWasSaved() throws Exception {
        mvc.perform(get(SITE).with(as("AUXILIAR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draftVersion").value(1))
                .andExpect(jsonPath("$.hasUnpublishedChanges").value(false))
                .andExpect(jsonPath("$.publishedAt").value((Object) null))
                .andExpect(jsonPath("$.draft.schemaVersion").value(1))
                .andExpect(jsonPath("$.draft.blocks.length()").value(7))
                .andExpect(jsonPath("$.draft.blocks[0].id").value("b-hero"))
                .andExpect(jsonPath("$.draft.blocks[2].id").value("b-booking"))
                .andExpect(jsonPath("$.draft.blocks[0].data.title").value(SiteDefaultDocument.HERO_TITLE))
                .andExpect(jsonPath("$.draft.header.ctaTarget.blockId").value("b-booking"))
                .andExpect(jsonPath("$.draft.header.ctaTarget.url").doesNotHaveJsonPath())
                .andExpect(jsonPath("$.draft.blocks[0].data.primaryButton.target.url").doesNotHaveJsonPath())
                .andExpect(jsonPath("$.published.blocks[0].data.title").value(SiteDefaultDocument.HERO_TITLE))
                .andExpect(jsonPath("$.draft.header.navItems[0].label").value("Servicios"))
                .andExpect(jsonPath("$.draft.header.navItems[4].label").value("Contacto"))
                .andExpect(jsonPath("$.draft.footer.text").value(SiteDefaultDocument.FOOTER_TEXT));

        mvc.perform(get(PUBLIC_CLINIC).header(SLUG_HEADER, slug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.site.blocks[0].data.title").value(SiteDefaultDocument.HERO_TITLE))
                .andExpect(jsonPath("$.site.header.ctaLabel").value("Agendar cita"));
    }

    @Test
    @DisplayName("CP-RF20-03: the draft is private until published and discard restores the published page")
    void keepsTheDraftPrivateAndDiscardsIt() throws Exception {
        saveDraft(1, contentWithHeroTitle("Un título que nadie aprobó"), 200)
                .andExpect(jsonPath("$.hasUnpublishedChanges").value(true))
                .andExpect(jsonPath("$.draft.blocks[0].data.title").value("Un título que nadie aprobó"))
                .andExpect(jsonPath("$.published.blocks[0].data.title").value(SiteDefaultDocument.HERO_TITLE));

        mvc.perform(get(PUBLIC_CLINIC).header(SLUG_HEADER, slug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.site.blocks[0].data.title").value(SiteDefaultDocument.HERO_TITLE));

        mvc.perform(post(SITE + "/discard").with(as("AUXILIAR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasUnpublishedChanges").value(false))
                .andExpect(jsonPath("$.draft.blocks[0].data.title").value(SiteDefaultDocument.HERO_TITLE))
                .andExpect(jsonPath("$.published.blocks[0].data.title").value(SiteDefaultDocument.HERO_TITLE));

        mvc.perform(get(SITE).with(as("AUXILIAR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasUnpublishedChanges").value(false));
    }

    @Test
    @DisplayName("CP-RF20-06: invalid documents answer 400 with the exact validation message")
    void rejectsInvalidDocumentsWithTheExactMessage() throws Exception {
        List<SiteBlock> withoutBooking =
                defaultBlocks().stream().filter(block -> !block.id().equals(SiteDefaultDocument.ID_BOOKING))
                        .toList();
        saveDraft(1, contentWithBlocks(withoutBooking), 400)
                .andExpect(jsonPath("$.code").value("SITE_BOOKING_REQUIRED"))
                .andExpect(jsonPath("$.detail").value(BOOKING_REQUIRED));

        SiteBlock booking = block(SiteDefaultDocument.ID_BOOKING);
        saveDraft(1, contentWithBlocks(replace(booking, hidden(booking))), 400)
                .andExpect(jsonPath("$.code").value("SITE_BOOKING_HIDDEN"))
                .andExpect(jsonPath("$.detail").value(BOOKING_HIDDEN));

        SiteBlock unknownType =
                new SiteBlock(booking.id(), "carousel", false, booking.anchor(), booking.data());
        saveDraft(1, contentWithBlocks(replace(booking, unknownType)), 400)
                .andExpect(jsonPath("$.code").value("SITE_BLOCK_TYPE_INVALID"))
                .andExpect(jsonPath("$.detail").value(BLOCK_TYPE_INVALID));

        SiteBlock hero = block(SiteDefaultDocument.ID_HERO);
        Map<String, Object> heroData = new LinkedHashMap<>(hero.data());
        heroData.put("image", Map.of("url", "http://example.test/foto.png", "alt", "Foto"));
        saveDraft(
                        1,
                        contentWithBlocks(replace(hero,
                                new SiteBlock(hero.id(), hero.type(), false, hero.anchor(), heroData))),
                        400)
                .andExpect(jsonPath("$.code").value("SITE_IMAGE_INVALID"))
                .andExpect(jsonPath("$.detail").value(IMAGE_INVALID));

        List<SiteBlock> thirtyOneBlocks = new ArrayList<>();
        thirtyOneBlocks.add(booking);
        for (int index = 0; index < 30; index++) {
            thirtyOneBlocks.add(new SiteBlock(
                    "text-" + index,
                    SiteContentValidator.TYPE_TEXT,
                    false,
                    "texto-" + index,
                    Map.of("body", "Un párrafo más.")));
        }
        saveDraft(1, contentWithBlocks(thirtyOneBlocks), 400)
                .andExpect(jsonPath("$.code").value("SITE_LIMIT_EXCEEDED"))
                .andExpect(jsonPath("$.detail").value(LIMIT_EXCEEDED));

        SiteContent content = defaultContent();
        SiteHeader badHeader = new SiteHeader(
                List.of(new SiteNavItem("Servicios", SiteTarget.toUrl("javascript:alert(1)"))),
                content.header().ctaLabel(),
                content.header().ctaTarget());
        saveDraft(
                        1,
                        new SiteContent(
                                content.schemaVersion(), badHeader, content.blocks(), content.footer()),
                        400)
                .andExpect(jsonPath("$.code").value("SITE_TARGET_INVALID"))
                .andExpect(jsonPath("$.detail").value(TARGET_INVALID));
    }

    @Test
    @DisplayName("CP-RF20-07: only real JPG, PNG or WebP images under 5 MB can be uploaded")
    void validatesTheUploadedImage() throws Exception {
        mvc.perform(multipart(SITE + "/images")
                        .file(new MockMultipartFile("image", "foto.png", "image/png", png(16)))
                        .with(as("AUXILIAR")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.url").value("https://res.cloudinary.com/demo/image/upload/site-16.png"));

        mvc.perform(multipart(SITE + "/images")
                        .file(new MockMultipartFile("image", "foto.jpg", "image/jpeg", pdf()))
                        .with(as("AUXILIAR")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CLINIC_LOGO"))
                .andExpect(jsonPath("$.detail").value("La imagen debe ser JPG, PNG o WebP."));

        byte[] tooLarge = new byte[5 * 1024 * 1024 + 1];
        tooLarge[0] = (byte) 0x89;
        tooLarge[1] = 'P';
        tooLarge[2] = 'N';
        tooLarge[3] = 'G';
        mvc.perform(multipart(SITE + "/images")
                        .file(new MockMultipartFile("image", "foto.png", "image/png", tooLarge))
                        .with(as("AUXILIAR")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CLINIC_LOGO_TOO_LARGE"))
                .andExpect(jsonPath("$.detail").value("La imagen no puede superar 5 MB."));
    }

    @Test
    @DisplayName("CP-RF20-08: saving with a stale draft version answers 409 and keeps the first draft")
    void rejectsAStaleDraftVersion() throws Exception {
        saveDraft(1, contentWithHeroTitle("Primera edición"), 200)
                .andExpect(jsonPath("$.draftVersion").value(2));

        saveDraft(1, contentWithHeroTitle("Segunda edición"), 409)
                .andExpect(jsonPath("$.code").value("SITE_DRAFT_CONFLICT"))
                .andExpect(jsonPath("$.detail")
                        .value("Otra persona modificó el borrador. Recarga para ver la última versión."));

        mvc.perform(get(SITE).with(as("AUXILIAR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draftVersion").value(2))
                .andExpect(jsonPath("$.draft.blocks[0].data.title").value("Primera edición"));
    }

    @Test
    @DisplayName("CP-RF20-09: the page requires a session and the permission, and never crosses clinics")
    void requiresAuthenticationPermissionAndTenant() throws Exception {
        mvc.perform(get(SITE)).andExpect(status().isUnauthorized());

        mvc.perform(get(SITE).with(as("ODONTOLOGO"))).andExpect(status().isForbidden());

        saveDraft(1, contentWithHeroTitle("Página de la clínica A"), 200);

        String otherSlug = "sitio-b-" + UUID.randomUUID();
        long otherClinicId = TenantTestSupport.createClinic(db, otherSlug, "Clínica B", true);
        assertThat(db.queryForObject(
                        "SELECT count(*) FROM sitio_clinica WHERE id_clinica = ?", Integer.class, otherClinicId))
                .isZero();

        mvc.perform(get(SITE).with(asFor("AUXILIAR", otherClinicId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.blocks[0].data.title").value(SiteDefaultDocument.HERO_TITLE))
                .andExpect(jsonPath("$.hasUnpublishedChanges").value(false));

        mvc.perform(get(PUBLIC_CLINIC).header(SLUG_HEADER, otherSlug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.site.blocks[0].data.title").value(SiteDefaultDocument.HERO_TITLE));
    }

    @Test
    @DisplayName("CP-RF20-08: a first save with a negative or overflowing draftVersion answers 400, not 500")
    void rejectsForgedFirstDraftVersions() throws Exception {
        saveRawFirstDraft(-1, defaultContent(), 400);
        saveRawFirstDraft(2_147_483_648L, defaultContent(), 400);
        assertThat(db.queryForObject(
                        "SELECT count(*) FROM sitio_clinica WHERE id_clinica = ?",
                        Integer.class,
                        clinicId))
                .isZero();
    }

    @Test
    @DisplayName("CP-RF20-08: a first save with draftVersion 50 and no row answers 409")
    void rejectsUnknownFirstDraftVersion() throws Exception {
        saveDraft(50, defaultContent(), 409)
                .andExpect(jsonPath("$.code").value("SITE_DRAFT_CONFLICT"))
                .andExpect(jsonPath("$.detail")
                        .value("Otra persona modificó el borrador. Recarga para ver la última versión."));
        assertThat(db.queryForObject(
                        "SELECT count(*) FROM sitio_clinica WHERE id_clinica = ?",
                        Integer.class,
                        clinicId))
                .isZero();
    }

    @Test
    @DisplayName("CP-RF20-08: two parallel first saves with draftVersion 1: exactly one 200 and one 409 with the exact message")
    void serializesTwoParallelFirstSaves() throws Exception {
        String body = json.writeValueAsString(Map.of("draftVersion", 1, "content", defaultContent()));
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        Callable<MvcResult> attempt = () -> {
            start.await();
            return mvc.perform(put(SITE + "/draft")
                            .with(as("AUXILIAR"))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body))
                    .andReturn();
        };
        Future<MvcResult> first = pool.submit(attempt);
        Future<MvcResult> second = pool.submit(attempt);
        start.countDown();
        MvcResult firstResult = first.get(15, TimeUnit.SECONDS);
        MvcResult secondResult = second.get(15, TimeUnit.SECONDS);
        pool.shutdownNow();

        assertThat(List.of(
                        firstResult.getResponse().getStatus(),
                        secondResult.getResponse().getStatus()))
                .containsExactlyInAnyOrder(200, 409);
        MvcResult conflict =
                firstResult.getResponse().getStatus() == 409 ? firstResult : secondResult;
        assertThat(conflict.getResponse().getContentAsString())
                .contains("Otra persona modificó el borrador. Recarga para ver la última versión.");
        assertThat(db.queryForObject(
                        "SELECT count(*) FROM sitio_clinica WHERE id_clinica = ?",
                        Integer.class,
                        clinicId))
                .isEqualTo(1);
    }

    @Test
    @DisplayName("CP-RF20-06: a Cloudinary URL of another cloud name, an http URL or a lookalike host is rejected")
    void rejectsForeignImageUrls() throws Exception {
        SiteBlock hero = block(SiteDefaultDocument.ID_HERO);
        for (String url : List.of(
                "https://res.cloudinary.com/otro/image/upload/v1/hero.png",
                "http://res.cloudinary.com/demo/image/upload/v1/hero.png",
                "https://res.cloudinary.com.evil.com/demo/image/upload/v1/hero.png")) {
            Map<String, Object> data = new LinkedHashMap<>(hero.data());
            data.put("image", Map.of("url", url, "alt", "Foto"));
            saveDraft(1, contentWithBlocks(replace(hero,
                    new SiteBlock(hero.id(), hero.type(), false, hero.anchor(), data))), 400)
                    .andExpect(jsonPath("$.code").value("SITE_IMAGE_INVALID"))
                    .andExpect(jsonPath("$.detail").value(IMAGE_INVALID));
        }
    }

    @Test
    @DisplayName("CP-RF20-06: a title sent as a number or object answers 400")
    void rejectsWrongJsonTypes() throws Exception {
        SiteBlock hero = block(SiteDefaultDocument.ID_HERO);
        Map<String, Object> numberTitle = new LinkedHashMap<>(hero.data());
        numberTitle.put("title", 7);
        saveDraft(1, contentWithBlocks(replace(hero,
                new SiteBlock(hero.id(), hero.type(), false, hero.anchor(), numberTitle))), 400)
                .andExpect(jsonPath("$.code").value("SITE_LIMIT_EXCEEDED"))
                .andExpect(jsonPath("$.detail").value(LIMIT_EXCEEDED));

        Map<String, Object> objectTitle = new LinkedHashMap<>(hero.data());
        objectTitle.put("title", Map.of("text", "Hola"));
        saveDraft(1, contentWithBlocks(replace(hero,
                new SiteBlock(hero.id(), hero.type(), false, hero.anchor(), objectTitle))), 400)
                .andExpect(jsonPath("$.code").value("SITE_LIMIT_EXCEEDED"))
                .andExpect(jsonPath("$.detail").value(LIMIT_EXCEEDED));
    }

    @Test
    @DisplayName("CP-RF20-06: a document with 31 blocks, one of them invalid, answers the limit message")
    void reportsTheBlockLimitBeforePerBlockValidation() throws Exception {
        List<SiteBlock> blocks = new ArrayList<>();
        blocks.add(block(SiteDefaultDocument.ID_BOOKING));
        for (int index = 0; index < 29; index++) {
            blocks.add(new SiteBlock(
                    "text-" + index,
                    SiteContentValidator.TYPE_TEXT,
                    false,
                    "texto-" + index,
                    Map.of("body", "Un párrafo más.")));
        }
        blocks.add(new SiteBlock("carrusel", "carousel", false, "carrusel", new LinkedHashMap<>()));
        saveDraft(1, contentWithBlocks(blocks), 400)
                .andExpect(jsonPath("$.code").value("SITE_LIMIT_EXCEEDED"))
                .andExpect(jsonPath("$.detail").value(LIMIT_EXCEEDED));
    }

    @Test
    @DisplayName("CP-RF20-09: a malformed stored site falls back to the default instead of failing")
    void fallsBackToDefaultWhenStoredSiteIsMalformed() throws Exception {
        String malformed =
                "{\"schemaVersion\":1,\"header\":null,\"blocks\":123,\"footer\":null}";
        db.update(
                "INSERT INTO sitio_clinica (id_clinica, borrador, publicado, version_borrador,"
                        + " actualizado_en) VALUES (?, CAST(? AS jsonb), CAST(? AS jsonb), 1, now())",
                clinicId,
                malformed,
                malformed);

        mvc.perform(get(PUBLIC_CLINIC).header(SLUG_HEADER, slug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.site.blocks[0].data.title").value(SiteDefaultDocument.HERO_TITLE));

        mvc.perform(get(SITE).with(as("AUXILIAR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.blocks[0].data.title").value(SiteDefaultDocument.HERO_TITLE));
    }

    private void saveRawFirstDraft(Object draftVersion, SiteContent content, int expectedStatus)
            throws Exception {
        mvc.perform(put(SITE + "/draft")
                        .with(as("AUXILIAR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(
                                Map.of("draftVersion", draftVersion, "content", content))))
                .andExpect(status().is(expectedStatus));
    }

    private org.springframework.test.web.servlet.ResultActions saveDraft(
            int draftVersion, SiteContent content, int expectedStatus) throws Exception {
        return mvc.perform(put(SITE + "/draft")
                        .with(as("AUXILIAR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("draftVersion", draftVersion, "content", content))))
                .andExpect(status().is(expectedStatus));
    }

    private static SiteContent defaultContent() {
        return SiteDefaultDocument.defaultContent();
    }

    private static List<SiteBlock> defaultBlocks() {
        return new ArrayList<>(defaultContent().blocks());
    }

    private static SiteBlock block(String id) {
        return defaultBlocks().stream()
                .filter(candidate -> candidate.id().equals(id))
                .findFirst()
                .orElseThrow();
    }

    private static List<SiteBlock> replace(SiteBlock target, SiteBlock replacement) {
        List<SiteBlock> blocks = defaultBlocks();
        blocks.replaceAll(block -> block.id().equals(target.id()) ? replacement : block);
        return blocks;
    }

    private static SiteBlock hidden(SiteBlock block) {
        return new SiteBlock(block.id(), block.type(), true, block.anchor(), block.data());
    }

    private static SiteContent contentWithBlocks(List<SiteBlock> blocks) {
        SiteContent content = defaultContent();
        return new SiteContent(content.schemaVersion(), content.header(), blocks, content.footer());
    }

    private static SiteContent contentWithHeroTitle(String title) {
        SiteBlock hero = block(SiteDefaultDocument.ID_HERO);
        Map<String, Object> data = new LinkedHashMap<>(hero.data());
        data.put("title", title);
        return contentWithBlocks(
                replace(hero, new SiteBlock(hero.id(), hero.type(), false, hero.anchor(), data)));
    }

    private static byte[] png(int size) {
        byte[] bytes = new byte[size];
        bytes[0] = (byte) 0x89;
        bytes[1] = 'P';
        bytes[2] = 'N';
        bytes[3] = 'G';
        bytes[4] = 0x0D;
        bytes[5] = 0x0A;
        bytes[6] = 0x1A;
        bytes[7] = 0x0A;
        return bytes;
    }

    private static byte[] pdf() {
        return "%PDF-1.4 imagen disfrazada".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
    }
}
