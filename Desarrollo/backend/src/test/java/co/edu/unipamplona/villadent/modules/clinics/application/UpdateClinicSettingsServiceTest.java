package co.edu.unipamplona.villadent.modules.clinics.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicBranding;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSettings;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicSettingsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicSettingsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicSettingsUseCase.BrandingCommand;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicSettingsUseCase.DayCommand;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicSettingsUseCase.ShiftCommand;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicSettingsUseCase.TimeCommand;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicSettingsUseCase.UpdateClinicSettingsCommand;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/**
 * The settings payload replaces the whole brand, and the favicon is not part of it:
 * the service has to read the stored one back or saving the settings would erase it.
 */
class UpdateClinicSettingsServiceTest {

    private static final long CLINIC_ID = 7L;
    private static final String FAVICON = "https://example.test/villadent/clinics/clinic-favicon.ico";

    private final ClinicRepository clinics = mock(ClinicRepository.class);
    private final GetClinicSettingsUseCase settings = mock(GetClinicSettingsUseCase.class);
    private final UpdateClinicSettingsService service =
            new UpdateClinicSettingsService(clinics, settings);

    @Test
    @DisplayName("Saving the settings keeps the favicon the clinic already had")
    void keepsTheStoredFavicon() {
        when(clinics.findBranding(CLINIC_ID)).thenReturn(new ClinicBranding(
                "https://example.test/old-logo.png",
                "#123456",
                "#654321",
                "Anterior",
                FAVICON));

        service.update(CLINIC_ID, command(new BrandingCommand(
                "https://example.test/new-logo.png",
                "#111111",
                "#222222",
                "Nueva")));

        ClinicBranding saved = savedBranding();
        assertThat(saved.faviconUrl()).as("favicon").isEqualTo(FAVICON);
        assertThat(saved.logoUrl()).as("logo").isEqualTo("https://example.test/new-logo.png");
        assertThat(saved.primaryColor()).as("primary colour").isEqualTo("#111111");
        assertThat(saved.accentColor()).as("accent colour").isEqualTo("#222222");
        assertThat(saved.siteDescription()).as("site description").isEqualTo("Nueva");
    }

    @Test
    @DisplayName("A clinic without favicon keeps it empty when the settings are saved")
    void leavesTheFaviconEmptyWhenThereIsNone() {
        when(clinics.findBranding(CLINIC_ID)).thenReturn(ClinicBranding.empty());

        service.update(CLINIC_ID, command(new BrandingCommand(null, null, null, null)));

        ClinicBranding saved = savedBranding();
        assertThat(saved.faviconUrl()).as("favicon").isNull();
        assertThat(saved.logoUrl()).as("logo").isNull();
        assertThat(saved.primaryColor()).as("primary colour").isNull();
        assertThat(saved.siteDescription()).as("site description").isNull();
    }

    private ClinicBranding savedBranding() {
        ArgumentCaptor<ClinicSettings> saved = ArgumentCaptor.forClass(ClinicSettings.class);
        verify(clinics).saveSettings(eq(CLINIC_ID), saved.capture());
        return saved.getValue().branding();
    }

    private static UpdateClinicSettingsCommand command(BrandingCommand branding) {
        return new UpdateClinicSettingsCommand(
                "Clínica",
                "Corta",
                "Cra. 1 #2-3",
                "+57 300 1112233",
                null,
                "America/Bogota",
                "57",
                List.of(new DayCommand(1, List.of(
                        new ShiftCommand("Mañana", LocalTime.of(8, 0), LocalTime.of(12, 0))))),
                branding,
                "Política",
                new TimeCommand(LocalTime.of(19, 0), LocalTime.of(9, 0)));
    }
}
