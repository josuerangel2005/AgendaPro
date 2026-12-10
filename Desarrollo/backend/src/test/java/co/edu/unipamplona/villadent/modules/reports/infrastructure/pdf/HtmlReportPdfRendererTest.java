package co.edu.unipamplona.villadent.modules.reports.infrastructure.pdf;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.appointments.domain.model.AppointmentStatus;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.AppointmentReportRow;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicBranding;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetPublicClinicProfileUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.reports.domain.model.Report;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

/**
 * S9: the exported report carries the clinic that owns it, never another clinic's brand.
 * The clinic logo travels from Cloudinary, so a loopback server stands in for it and the
 * packaged neutral mark is the fallback.
 */
class HtmlReportPdfRendererTest {

    private static final String CLINIC_NAME = "Clínica Odontológica del Norte";
    private static final String DENTIST_NAME = "Dra. Laura Peña";
    private static final String NEUTRAL_LOGO = "report/agendapro-logo.png";
    private static final String PLATFORM_DOMAIN = "agendapro.co";
    private static final String DATA_PREFIX = "data:image/png;base64,";
    private static final ZoneId BOGOTA = ZoneId.of("America/Bogota");
    private static final LocalDate FROM = LocalDate.of(2026, 1, 1);
    private static final LocalDate TO = LocalDate.of(2026, 1, 2);
    private static final ZonedDateTime GENERATED_AT = ZonedDateTime.of(FROM, LocalTime.of(16, 0), BOGOTA);

    @AfterEach
    void clearClinic() {
        TenantContext.clear();
    }

    @Test
    @DisplayName("The report carries the name and the logo of the clinic that owns it")
    void carriesTheClinicNameAndItsOwnLogo() throws Exception {
        byte[] clinicLogo = new ClassPathResource("report/villadent-logo.png").getContentAsByteArray();
        AtomicInteger logoRequests = new AtomicInteger();
        HttpServer cloudinary = serve("/clinicas/b/logo.png", clinicLogo, logoRequests);
        try {
            String logoUrl = "http://127.0.0.1:" + cloudinary.getAddress().getPort() + "/clinicas/b/logo.png";
            var profile = profile(CLINIC_NAME, logoUrl);
            var renderer = renderer(profile);

            String html = html(renderer, profile);
            byte[] pdf = pdf(renderer, profile);

            assertThat(html)
                    .contains(CLINIC_NAME)
                    .contains("src=\"" + logoUrl + "\"")
                    .doesNotContain("Villadent");
            assertThat(pdfText(pdf)).contains(CLINIC_NAME).doesNotContain("Villadent");
            assertThat(imagesEmbeddedIn(pdf)).isEqualTo(1);
            assertThat(logoRequests).hasValue(1);
        } finally {
            cloudinary.stop(0);
        }
    }

    @Test
    @DisplayName("The packaged neutral mark stands in when the clinic sets no logo")
    void fallsBackToTheNeutralMarkWhenTheClinicSetsNoLogo() throws Exception {
        var profile = profile(CLINIC_NAME, null);
        var renderer = renderer(profile);

        String html = html(renderer, profile);
        byte[] pdf = pdf(renderer, profile);

        assertThat(html).contains(CLINIC_NAME).doesNotContain("Villadent");
        assertThat(decodedLogo(html)).isEqualTo(neutralMark());
        assertThat(imagesEmbeddedIn(pdf)).isEqualTo(1);
    }

    @Test
    @DisplayName("CP-RF14-14: a site-relative logo resolves against the clinic's own verified domain")
    void resolvesARelativeLogoAgainstTheClinicVerifiedDomain() throws Exception {
        var clinicA = profile(7L, "clinica-a", "Clínica A", "/brand/clinica-a-logo.png");
        var renderer = renderer(clinicA, "citas.clinica-a.test");

        String html = html(renderer, clinicA);

        assertThat(html)
                .contains("Clínica A")
                .contains("src=\"https://citas.clinica-a.test/brand/clinica-a-logo.png\"");
    }

    @Test
    @DisplayName("CP-RF14-14: clinic B's relative logo resolves to clinic B's host, never clinic A's")
    void resolvesARelativeLogoAgainstTheClinicOwnHost() throws Exception {
        var clinicB = profile(9L, "clinica-b", "Clínica B", "/brand/clinica-b-logo.png");
        // Clinic B has no verified domain, so its host comes from the platform domain.
        var renderer = renderer(clinicB, null);

        String html = html(renderer, clinicB);

        assertThat(html)
                .contains("Clínica B")
                .contains("src=\"https://clinica-b.agendapro.co/brand/clinica-b-logo.png\"")
                .doesNotContain("clinica-a.test");
    }

    @Test
    @DisplayName("P7: a logo that is neither an absolute URL nor a site-relative path still gets the neutral mark")
    void fallsBackToTheNeutralMarkWhenTheLogoIsNotUsable() throws Exception {
        for (String logoUrl : List.of("//cdn.example.com/logo.png", "logo.png", "/\\cdn.example.com/logo.png")) {
            var profile = profile(CLINIC_NAME, logoUrl);
            var renderer = renderer(profile);

            String html = html(renderer, profile);

            assertThat(html).as(logoUrl).contains(CLINIC_NAME).doesNotContain("Villadent");
            assertThat(decodedLogo(html)).as(logoUrl).isEqualTo(neutralMark());
        }
    }

    @Test
    @DisplayName("The report keeps the period, the dentist and the daily totals it always showed")
    void keepsTheReportFields() throws Exception {
        var profile = profile(CLINIC_NAME, null);
        var renderer = renderer(profile);

        assertThat(html(renderer, profile)).contains(
                "Reporte de citas", "Periodo:", FROM.toString(), TO.toString(),
                "Odontólogo:", DENTIST_NAME, "Generado:", "16:00",
                "Detalle por día", "Total de citas", "Pacientes atendidos", "Citas canceladas",
                "Inasistencias", "Índice de inasistencia", "Total", "Pendiente", "Confirmada",
                "Reprogramada", "Cancelada", "Atendida", "No asistió");
    }

    private static String html(HtmlReportPdfRenderer renderer, GetPublicClinicProfileUseCase.PublicClinicProfile profile)
            throws IOException {
        return TenantContext.callWith(profile.clinic().id(),
                () -> renderer.html(report(), DENTIST_NAME, GENERATED_AT));
    }

    private static byte[] pdf(HtmlReportPdfRenderer renderer, GetPublicClinicProfileUseCase.PublicClinicProfile profile)
            throws IOException {
        return TenantContext.callWith(profile.clinic().id(),
                () -> renderer.render(report(), DENTIST_NAME, GENERATED_AT));
    }

    private static HtmlReportPdfRenderer renderer(GetPublicClinicProfileUseCase.PublicClinicProfile profile)
            throws IOException {
        return renderer(profile, null);
    }

    private static HtmlReportPdfRenderer renderer(
            GetPublicClinicProfileUseCase.PublicClinicProfile profile, String primaryDomain) throws IOException {
        var clinics = mock(GetPublicClinicProfileUseCase.class);
        when(clinics.getById(profile.clinic().id())).thenReturn(profile);
        var domains = mock(ClinicRepository.class);
        when(domains.findPrimaryDomain(profile.clinic().id())).thenReturn(Optional.ofNullable(primaryDomain));
        return new HtmlReportPdfRenderer(templates(), clinics, domains, PLATFORM_DOMAIN);
    }

    private static GetPublicClinicProfileUseCase.PublicClinicProfile profile(String name, String logoUrl) {
        return profile(9L, "clinica-b", name, logoUrl);
    }

    private static GetPublicClinicProfileUseCase.PublicClinicProfile profile(
            long id, String slug, String name, String logoUrl) {
        return new GetPublicClinicProfileUseCase.PublicClinicProfile(
                new Clinic(id, new ClinicSlug(slug), name, name, null, null, null,
                        "America/Bogota", "57", true, null, co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan.PRO, null),
                ClinicSchedule.platformDefault(),
                new ClinicBranding(logoUrl, null, null, null, null),
                List.of(),
                null,
                null);
    }

    private static Report report() {
        return Report.build(FROM, TO, null, List.of(
                new AppointmentReportRow(FROM, AppointmentStatus.ATENDIDA),
                new AppointmentReportRow(TO, AppointmentStatus.CANCELADA)));
    }

    private static SpringTemplateEngine templates() {
        var resolver = new ClassLoaderTemplateResolver();
        resolver.setPrefix("templates/");
        resolver.setSuffix(".html");
        resolver.setCharacterEncoding("UTF-8");
        var engine = new SpringTemplateEngine();
        engine.setTemplateResolver(resolver);
        return engine;
    }

    private static byte[] neutralMark() throws IOException {
        return new ClassPathResource(NEUTRAL_LOGO).getContentAsByteArray();
    }

    private static byte[] decodedLogo(String html) {
        var matcher = Pattern.compile("<img[^>]*class=\"logo\"[^>]*src=\"([^\"]*)\"").matcher(html);
        assertThat(matcher.find()).as("the report draws a logo").isTrue();
        String source = matcher.group(1);
        assertThat(source).startsWith(DATA_PREFIX);
        return Base64.getDecoder().decode(source.substring(DATA_PREFIX.length()));
    }

    private static int imagesEmbeddedIn(byte[] pdf) throws IOException {
        try (PDDocument document = Loader.loadPDF(pdf)) {
            var resources = document.getPage(0).getResources();
            int images = 0;
            for (var name : resources.getXObjectNames()) {
                if (resources.getXObject(name) instanceof PDImageXObject) {
                    images++;
                }
            }
            return images;
        }
    }

    private static String pdfText(byte[] pdf) throws IOException {
        try (PDDocument document = Loader.loadPDF(pdf)) {
            return new PDFTextStripper().getText(document).replaceAll("\\s+", " ");
        }
    }

    private static HttpServer serve(String path, byte[] image, AtomicInteger requests) throws IOException {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext(path, exchange -> {
            requests.incrementAndGet();
            exchange.getResponseHeaders().add("Content-Type", "image/png");
            exchange.sendResponseHeaders(200, image.length);
            try (OutputStream body = exchange.getResponseBody()) {
                body.write(image);
            }
        });
        server.start();
        return server;
    }
}
