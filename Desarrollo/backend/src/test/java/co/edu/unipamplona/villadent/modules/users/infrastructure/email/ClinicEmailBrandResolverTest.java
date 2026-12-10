package co.edu.unipamplona.villadent.modules.users.infrastructure.email;

import static org.assertj.core.api.Assertions.assertThat;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicBranding;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetPublicClinicProfileUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetPublicClinicProfileUseCase.PublicClinicProfile;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.EmailVerificationUrlProvider;
import co.edu.unipamplona.villadent.shared.email.EmailBrand;
import co.edu.unipamplona.villadent.shared.email.InlineImage;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * The brand of a mail of the account: the clinic when the account has one —its logo,
 * fetched inline, and its colours— and AgendaPro in black and white for the platform.
 */
class ClinicEmailBrandResolverTest {

    private static final long CLINIC_ID = 7L;
    private static final String VERIFICATION_URL = "http://localhost:4200/verificar-correo";
    private static final byte[] PNG = {1, 2, 3};

    private final List<String> requested = new ArrayList<>();

    private static User assistant(Long clinicId) {
        return User.createPending("Auxiliar", "auxiliar@clinica.test", "hash", Role.AUXILIAR, clinicId);
    }

    private static Clinic clinic() {
        return new Clinic(
                7L, new ClinicSlug("villadent"), "Centro Odontológico Villadent", "Villadent",
                "Cra. 10", "+57 300", "+57 300", "America/Bogota", "CO", true, null, co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan.PRO, null);
    }

    private ClinicEmailBrandResolver resolver(
            ClinicBranding branding, String assetBaseUrl, boolean logoReachable) {
        GetPublicClinicProfileUseCase clinics = new GetPublicClinicProfileUseCase() {
            @Override
            public PublicClinicProfile getById(long clinicId) {
                if (branding == null) {
                    throw new IllegalStateException("no clinic");
                }
                return new PublicClinicProfile(clinic(), null, branding, java.util.List.of(), null, null);
            }

            @Override
            public PublicClinicProfile getBySlug(String slug) {
                throw new UnsupportedOperationException();
            }
        };
        EmailVerificationUrlProvider siteUrls = clinicId -> VERIFICATION_URL;
        return new ClinicEmailBrandResolver(
                clinics,
                siteUrls,
                (url, hosts) -> {
                    requested.add(url + " | " + String.join(",", hosts.stream().sorted().toList()));
                    return logoReachable
                            ? Optional.of(InlineImage.png(EmailBrand.LOGO_CONTENT_ID, PNG))
                            : Optional.empty();
                },
                assetBaseUrl);
    }

    private static ClinicBranding branding(String logoUrl) {
        return new ClinicBranding(logoUrl, "#0E7490", "#7C3AED", null, null);
    }

    @Test
    @DisplayName("An account without a clinic wears AgendaPro in black and white")
    void platformAccountWearsAgendaPro() {
        EmailBrand brand = resolver(branding("/brand/logo.png"), "", true).forUser(assistant(null));

        assertThat(brand.platform()).isTrue();
        assertThat(brand.name()).isEqualTo("AgendaPro");
        assertThat(brand.primary()).isEqualTo("#171717");
        assertThat(requested).isEmpty();
    }

    @Test
    @DisplayName("A clinic wears its own logo, its name and its colors")
    void clinicAccountWearsItsBrand() {
        EmailBrand brand =
                resolver(branding("/brand/villadent.png"), "", true).forUser(assistant(CLINIC_ID));

        assertThat(brand.platform()).isFalse();
        assertThat(brand.name()).isEqualTo("Villadent");
        assertThat(brand.primary()).isEqualTo("#0e7490");
        assertThat(brand.accent()).isEqualTo("#7c3aed");
        assertThat(brand.logo()).isNotNull();
        assertThat(requested).singleElement().asString()
                .isEqualTo("http://localhost:4200/brand/villadent.png | localhost,res.cloudinary.com");
    }

    @Test
    @DisplayName("A site path resolves against the asset base of the environment when it is set")
    void sitePathUsesTheConfiguredBase() {
        resolver(branding("/brand/villadent.png"), "http://host.docker.internal:4200/", true)
                .forUser(assistant(CLINIC_ID));

        assertThat(requested).singleElement().asString()
                .startsWith("http://host.docker.internal:4200/brand/villadent.png")
                .contains("host.docker.internal");
    }

    @Test
    @DisplayName("An uploaded logo of Cloudinary is read and its host is allowed")
    void cloudinaryLogoIsAllowed() {
        resolver(
                        branding("https://res.cloudinary.com/demo/image/upload/logo.png"),
                        "",
                        true)
                .forUser(assistant(CLINIC_ID));

        assertThat(requested).singleElement().asString()
                .startsWith("https://res.cloudinary.com/demo/image/upload/logo.png")
                .contains("res.cloudinary.com");
    }

    @Test
    @DisplayName("A logo that cannot be read leaves the mail with the name and the colors")
    void unreachableLogoKeepsTheBrand() {
        EmailBrand brand =
                resolver(branding("/brand/villadent.png"), "", false).forUser(assistant(CLINIC_ID));

        assertThat(brand.logo()).isNull();
        assertThat(brand.name()).isEqualTo("Villadent");
        assertThat(brand.primary()).isEqualTo("#0e7490");
        assertThat(brand.inlineImages()).isEmpty();
    }

    @Test
    @DisplayName("A clinic with no branding keeps the neutral palette and no image")
    void clinicWithoutBranding() {
        EmailBrand brand = resolver(ClinicBranding.empty(), "", true).forUser(assistant(CLINIC_ID));

        assertThat(brand.logo()).isNull();
        assertThat(brand.primary()).isEqualTo(EmailBrand.INK);
        assertThat(requested).isEmpty();
    }

    @Test
    @DisplayName("An account of a clinic that cannot be read still gets a mail, with AgendaPro")
    void missingClinicFallsBackToAgendaPro() {
        EmailBrand brand = resolver(null, "", true).forUser(assistant(CLINIC_ID));

        assertThat(brand.platform()).isTrue();
    }

    @Test
    @DisplayName("A logo that is neither absolute nor a site path is ignored")
    void refusesWhatIsNotAnAddress() {
        resolver(branding("brand/logo.png"), "", true).forUser(assistant(CLINIC_ID));

        assertThat(requested).isEmpty();
    }

    @Test
    @DisplayName("The hosts allowed are never the whole internet")
    void allowedHostsStayNarrow() {
        resolver(branding("https://evil.test/logo.png"), "", true)
                .forUser(assistant(CLINIC_ID));

        Set<String> hosts = Set.of(requested.getFirst().split("\\|")[1].trim().split(","));
        assertThat(hosts).containsExactlyInAnyOrder("localhost", "res.cloudinary.com");
    }
}
