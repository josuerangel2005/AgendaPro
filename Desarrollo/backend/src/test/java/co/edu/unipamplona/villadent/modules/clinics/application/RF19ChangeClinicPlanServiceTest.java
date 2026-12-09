package co.edu.unipamplona.villadent.modules.clinics.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicSettingsException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ChangeClinicPlanUseCase.ChangeClinicPlanCommand;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PlatformClinicSummary;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import java.time.LocalDate;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class RF19ChangeClinicPlanServiceTest {

    @Mock
    private PlatformClinicRepository clinics;

    @Mock
    private RecordAuditEntryUseCase audit;

    private ChangeClinicPlanService service;

    @BeforeEach
    void setUp() {
        service = new ChangeClinicPlanService(clinics, audit);
    }

    private static Clinic clinic(ClinicPlan plan, LocalDate expiresOn) {
        return new Clinic(
                1L, new ClinicSlug("demo"), "Demo", "Demo", null, null, null,
                "America/Bogota", "57", true, null, plan, expiresOn);
    }

    @Test
    @DisplayName("CP-RF19-03: Gratis ignores and clears the expiry")
    void gratisClearsExpiry() {
        when(clinics.findById(1L))
                .thenReturn(Optional.of(clinic(ClinicPlan.PRO, LocalDate.of(2026, 12, 31))))
                .thenReturn(Optional.of(clinic(ClinicPlan.GRATIS, null)));
        when(clinics.findVerifiedDomain(1L)).thenReturn(Optional.empty());

        PlatformClinicSummary summary = service.change(
                1L, new ChangeClinicPlanCommand(ClinicPlan.GRATIS, LocalDate.of(2026, 12, 31)));

        verify(clinics).setPlan(1L, ClinicPlan.GRATIS, null);
        assertThat(summary.plan()).isEqualTo("GRATIS");
        ArgumentCaptor<RecordAuditEntryCommand> entry =
                ArgumentCaptor.forClass(RecordAuditEntryCommand.class);
        verify(audit).record(entry.capture());
        assertThat(entry.getValue().action()).isEqualTo(AuditAction.CAMBIAR_PLAN);
        assertThat(entry.getValue().targetClinicId()).isEqualTo(1L);
    }

    @Test
    @DisplayName("CP-RF19-03: Pro keeps the expiry it receives")
    void proKeepsExpiry() {
        LocalDate expiresOn = LocalDate.of(2027, 1, 31);
        when(clinics.findById(1L))
                .thenReturn(Optional.of(clinic(ClinicPlan.GRATIS, null)))
                .thenReturn(Optional.of(clinic(ClinicPlan.PRO, expiresOn)));
        when(clinics.findVerifiedDomain(1L)).thenReturn(Optional.of("demo.agendapro.co"));

        PlatformClinicSummary summary = service.change(
                1L, new ChangeClinicPlanCommand(ClinicPlan.PRO, expiresOn));

        verify(clinics).setPlan(1L, ClinicPlan.PRO, expiresOn);
        assertThat(summary.plan()).isEqualTo("PRO");
        assertThat(summary.planExpiresOn()).isEqualTo("2027-01-31");
        assertThat(summary.customDomain()).isEqualTo("demo.agendapro.co");
    }

    @Test
    @DisplayName("CP-RF19-03: a change without a plan is rejected")
    void planIsRequired() {
        assertThatThrownBy(() -> service.change(1L, new ChangeClinicPlanCommand(null, null)))
                .isInstanceOf(InvalidClinicSettingsException.class);
        verifyNoInteractions(clinics, audit);
    }
}
