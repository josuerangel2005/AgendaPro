package co.edu.unipamplona.villadent.modules.clinics.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.ClinicAppointmentUsageUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicPlanUseCase.ClinicPlanView;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ClinicDentistUsageUseCase;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class RF19GetClinicPlanServiceTest {

    private static final Clock CLOCK = Clock.fixed(
            Instant.parse("2026-12-09T12:00:00Z"), ZoneId.of("America/Bogota"));
    private static final String CONTACT = "soporte@agendapro.co";

    @Mock
    private ClinicRepository clinics;

    @Mock
    private ClinicAppointmentUsageUseCase appointmentUsage;

    @Mock
    private ClinicDentistUsageUseCase dentistUsage;

    private GetClinicPlanService service;

    @BeforeEach
    void setUp() {
        service = new GetClinicPlanService(
                clinics, appointmentUsage, dentistUsage, CLOCK, () -> 1L, CONTACT);
    }

    private static Clinic clinic(ClinicPlan plan, LocalDate expiresOn) {
        return new Clinic(
                1L, new ClinicSlug("demo"), "Demo", "Demo", null, null, null,
                "America/Bogota", "57", true, null, plan, expiresOn);
    }

    @Test
    @DisplayName("CP-RF19-05: the plan view carries the usage and the contact to upgrade")
    void gratisPlanView() {
        when(clinics.findById(1L)).thenReturn(Optional.of(clinic(ClinicPlan.GRATIS, null)));
        when(appointmentUsage.appointmentsThisMonth()).thenReturn(32L);
        when(dentistUsage.activeDentists()).thenReturn(1L);

        ClinicPlanView view = service.plan();

        assertThat(view.plan()).isEqualTo("GRATIS");
        assertThat(view.expiresOn()).isNull();
        assertThat(view.expiringSoon()).isFalse();
        assertThat(view.contactEmail()).isEqualTo(CONTACT);
        assertThat(view.usage().appointmentsThisMonth()).isEqualTo(32L);
        assertThat(view.usage().appointmentLimit()).isEqualTo(50);
        assertThat(view.usage().activeDentists()).isEqualTo(1L);
        assertThat(view.usage().dentistLimit()).isEqualTo(1);
    }

    @Test
    @DisplayName("CP-RF19-05: Pro reports no limits and its expiry")
    void proPlanView() {
        when(clinics.findById(1L)).thenReturn(Optional.of(
                clinic(ClinicPlan.PRO, LocalDate.of(2027, 1, 31))));
        when(appointmentUsage.appointmentsThisMonth()).thenReturn(120L);
        when(dentistUsage.activeDentists()).thenReturn(4L);

        ClinicPlanView view = service.plan();

        assertThat(view.plan()).isEqualTo("PRO");
        assertThat(view.expiresOn()).isEqualTo("2027-01-31");
        assertThat(view.usage().appointmentLimit()).isNull();
        assertThat(view.usage().dentistLimit()).isNull();
    }
}
