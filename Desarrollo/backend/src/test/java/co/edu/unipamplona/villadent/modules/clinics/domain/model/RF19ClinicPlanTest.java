package co.edu.unipamplona.villadent.modules.clinics.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class RF19ClinicPlanTest {

    private static final Clock CLOCK = Clock.fixed(
            Instant.parse("2026-12-09T12:00:00Z"), ZoneId.of("America/Bogota"));

    private static Clinic clinic(ClinicPlan plan, LocalDate expiresOn) {
        return new Clinic(
                1L, new ClinicSlug("demo"), "Demo", "Demo", null, null, null,
                "America/Bogota", "57", true, null, plan, expiresOn);
    }

    @Test
    @DisplayName("CP-RF19-01: Gratis allows one active dentist and fifty appointments a month")
    void gratisLimits() {
        assertThat(ClinicPlan.GRATIS.dentistLimit()).isEqualTo(1);
        assertThat(ClinicPlan.GRATIS.appointmentLimit()).isEqualTo(50);
        assertThat(ClinicPlan.PRO.dentistLimit()).isNull();
        assertThat(ClinicPlan.PRO.appointmentLimit()).isNull();
    }

    @Test
    @DisplayName("CP-RF19-04: an expired Pro plan applies as Gratis without a scheduler")
    void expiredProFallsBackToGratis() {
        Clinic expired = clinic(ClinicPlan.PRO, LocalDate.of(2026, 12, 8));

        assertThat(expired.effectivePlan(CLOCK)).isEqualTo(ClinicPlan.GRATIS);
        assertThat(expired.effectivePlan(CLOCK).dentistLimit()).isEqualTo(1);
        assertThat(expired.effectivePlan(CLOCK).appointmentLimit()).isEqualTo(50);
        assertThat(expired.isExpiringSoon(CLOCK)).isFalse();
    }

    @Test
    @DisplayName("CP-RF19-04: Pro stays Pro through its expiry date")
    void proStaysProOnItsExpiryDate() {
        Clinic today = clinic(ClinicPlan.PRO, LocalDate.of(2026, 12, 9));

        assertThat(today.effectivePlan(CLOCK)).isEqualTo(ClinicPlan.PRO);
        assertThat(today.isExpiringSoon(CLOCK)).isTrue();
    }

    @Test
    @DisplayName("CP-RF19-04: the renewal notice shows during the seven days before expiry")
    void expiringSoonWindow() {
        assertThat(clinic(ClinicPlan.PRO, LocalDate.of(2026, 12, 16)).isExpiringSoon(CLOCK)).isTrue();
        assertThat(clinic(ClinicPlan.PRO, LocalDate.of(2026, 12, 17)).isExpiringSoon(CLOCK)).isFalse();
        assertThat(clinic(ClinicPlan.PRO, null).isExpiringSoon(CLOCK)).isFalse();
    }
}
