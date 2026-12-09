package co.edu.unipamplona.villadent.modules.reminders.infrastructure.link;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.env.Environment;

class ClinicManageLinkBaseProviderTest {

    private static final long CLINIC_ID = 2L;
    private static final String OVERRIDE = "http://localhost:4291/cita";

    private final ClinicRepository clinics = mock(ClinicRepository.class);

    @AfterEach
    void clearContext() {
        TenantContext.clear();
    }

    @Test
    @DisplayName("P12: app.manage-link-base still wins outside production, so dev and e2e keep the local link")
    void overrideWinsOutsideProduction() {
        ClinicManageLinkBaseProvider provider =
                new ClinicManageLinkBaseProvider(clinics, environment(false), OVERRIDE, "agendapro.co");

        assertThat(provider.base()).isEqualTo("http://localhost:4291/cita/");
    }

    @Test
    @DisplayName("P12: production ignores app.manage-link-base and uses the clinic host")
    void productionIgnoresTheOverride() {
        TenantContext.set(CLINIC_ID);
        when(clinics.findPrimaryDomain(CLINIC_ID)).thenReturn(Optional.of("clinica-b.example.com"));
        ClinicManageLinkBaseProvider provider =
                new ClinicManageLinkBaseProvider(clinics, environment(true), OVERRIDE, "agendapro.co");

        assertThat(provider.base()).isEqualTo("https://clinica-b.example.com/cita/");
    }

    @Test
    @DisplayName("P12: production without a verified domain uses {slug}.{platform-domain}")
    void productionUsesTheClinicSlugHost() {
        TenantContext.set(CLINIC_ID);
        when(clinics.findPrimaryDomain(CLINIC_ID)).thenReturn(Optional.empty());
        when(clinics.findById(CLINIC_ID)).thenReturn(Optional.of(clinic()));
        ClinicManageLinkBaseProvider provider =
                new ClinicManageLinkBaseProvider(clinics, environment(true), OVERRIDE, "agendapro.co");

        assertThat(provider.base()).isEqualTo("https://clinica-b.agendapro.co/cita/");
    }

    @Test
    @DisplayName("The manage link uses the verified domain of the clinic")
    void usesVerifiedDomain() {
        TenantContext.set(CLINIC_ID);
        when(clinics.findPrimaryDomain(CLINIC_ID)).thenReturn(Optional.of("clinica.example.com"));
        ClinicManageLinkBaseProvider provider =
                new ClinicManageLinkBaseProvider(clinics, environment(false), "", "agendapro.co");

        assertThat(provider.base()).isEqualTo("https://clinica.example.com/cita/");
    }

    @Test
    @DisplayName("Without a verified domain the manage link uses {slug}.{platform-domain}")
    void fallsBackToSlugHost() {
        TenantContext.set(CLINIC_ID);
        when(clinics.findPrimaryDomain(CLINIC_ID)).thenReturn(Optional.empty());
        when(clinics.findById(CLINIC_ID)).thenReturn(Optional.of(clinic()));
        ClinicManageLinkBaseProvider provider =
                new ClinicManageLinkBaseProvider(clinics, environment(false), "", "agendapro.co");

        assertThat(provider.base()).isEqualTo("https://clinica-b.agendapro.co/cita/");
    }

    private static Environment environment(boolean production) {
        Environment environment = mock(Environment.class);
        when(environment.matchesProfiles("production", "prod")).thenReturn(production);
        return environment;
    }

    private static Clinic clinic() {
        return new Clinic(
                CLINIC_ID, new ClinicSlug("clinica-b"), "Clínica B", "Clínica B",
                "Calle 1", "3001234567", null, "America/Bogota", "57", true, null, co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan.PRO, null);
    }
}
