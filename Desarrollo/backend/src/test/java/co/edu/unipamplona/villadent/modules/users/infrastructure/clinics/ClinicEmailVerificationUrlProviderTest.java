package co.edu.unipamplona.villadent.modules.users.infrastructure.clinics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import java.util.Optional;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.env.Environment;
import org.springframework.core.env.StandardEnvironment;

/**
 * S6: the confirmation link points at the site of the clinic that owns the account. The
 * development override exists for local and e2e, never for a real deployment.
 */
class ClinicEmailVerificationUrlProviderTest {

    private static final long CLINIC_ID = 7L;

    private final ClinicRepository clinics = mock(ClinicRepository.class);
    private final Environment environment = mock(Environment.class);

    private ClinicEmailVerificationUrlProvider provider(
            String overrideUrl, String platformDomain, boolean production) {
        when(environment.matchesProfiles("production", "prod")).thenReturn(production);
        return new ClinicEmailVerificationUrlProvider(
                clinics, environment, overrideUrl, platformDomain);
    }

    @Test
    @DisplayName("The development override is used outside production")
    void usesTheOverrideOutsideProduction() {
        ClinicEmailVerificationUrlProvider provider =
                provider("http://villadent.localhost:4291/verificar-correo", "localhost", false);

        assertThat(provider.confirmationUrlFor(CLINIC_ID))
                .isEqualTo("http://villadent.localhost:4291/verificar-correo");
    }

    // The defect: the default local override points at the platform domain itself, so the
    // first mail of a clinic created from the platform panel opened the default clinic.
    @Test
    @DisplayName("An override of the platform host names the clinic that owns the account")
    void scopesTheOverrideToTheClinicOnThePlatformDomain() {
        when(clinics.findById(CLINIC_ID)).thenReturn(Optional.of(clinic("nueva")));
        ClinicEmailVerificationUrlProvider provider =
                provider("http://localhost:4200/verificar-correo", "localhost", false);

        assertThat(provider.confirmationUrlFor(CLINIC_ID))
                .isEqualTo("http://nueva.localhost:4200/verificar-correo");
    }

    @Test
    @DisplayName("An override that is not the platform host is kept exactly as it is")
    void keepsAnOverrideThatNamesAnotherHost() {
        ClinicEmailVerificationUrlProvider provider =
                provider("http://host.docker.internal:4200/verificar-correo", "localhost", false);

        assertThat(provider.confirmationUrlFor(CLINIC_ID))
                .isEqualTo("http://host.docker.internal:4200/verificar-correo");
    }

    @Test
    @DisplayName("A platform account has no clinic to name: the override stays as it is")
    void keepsTheOverrideForAPlatformAccount() {
        ClinicEmailVerificationUrlProvider provider =
                provider("http://localhost:4200/verificar-correo", "localhost", false);

        assertThat(provider.confirmationUrlFor(null))
                .isEqualTo("http://localhost:4200/verificar-correo");
    }

    @Test
    @DisplayName("Production ignores the override and uses the verified domain of the clinic")
    void usesTheVerifiedDomainInProduction() {
        when(clinics.findPrimaryDomain(CLINIC_ID)).thenReturn(Optional.of("citas.villadent.co"));
        ClinicEmailVerificationUrlProvider provider =
                provider("http://localhost:4200/verificar-correo", "agendapro.co", true);

        assertThat(provider.confirmationUrlFor(CLINIC_ID))
                .isEqualTo("https://citas.villadent.co/verificar-correo");
    }

    @Test
    @DisplayName("Without a verified domain production falls back to the clinic subdomain")
    void usesTheClinicSubdomainWithoutADomain() {
        when(clinics.findPrimaryDomain(CLINIC_ID)).thenReturn(Optional.empty());
        when(clinics.findById(CLINIC_ID)).thenReturn(Optional.of(clinic("villadent")));
        ClinicEmailVerificationUrlProvider provider =
                provider("http://localhost:4200/verificar-correo", "agendapro.co", true);

        assertThat(provider.confirmationUrlFor(CLINIC_ID))
                .isEqualTo("https://villadent.agendapro.co/verificar-correo");
    }

    @Test
    @DisplayName("Production ignores the override with a real Spring Environment")
    void productionIgnoresTheOverrideForReal() {
        when(clinics.findPrimaryDomain(CLINIC_ID)).thenReturn(Optional.of("citas.villadent.co"));
        StandardEnvironment production = new StandardEnvironment();
        production.setActiveProfiles("prod");
        ClinicEmailVerificationUrlProvider provider = new ClinicEmailVerificationUrlProvider(
                clinics, production, "http://localhost:4291/verificar-correo", "agendapro.co");

        assertThat(provider.confirmationUrlFor(CLINIC_ID))
                .isEqualTo("https://citas.villadent.co/verificar-correo");
    }

    @Test
    @DisplayName("A clinic without a domain and no platform domain is a configuration error")
    void failsWithoutAnyHost() {
        when(clinics.findPrimaryDomain(CLINIC_ID)).thenReturn(Optional.empty());
        ClinicEmailVerificationUrlProvider provider = provider("", "", true);

        ThrowingCallable build = () -> provider.confirmationUrlFor(CLINIC_ID);

        assertThat(catchThrowableOfType(IllegalStateException.class, build))
                .hasMessageContaining("app.platform.domain");
    }

    private static Clinic clinic(String slug) {
        return new Clinic(
                1L, new ClinicSlug(slug), "Clínica " + slug, "Clínica", null, null, null,
                "America/Bogota", "57", true, null, co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan.PRO, null);
    }
}
