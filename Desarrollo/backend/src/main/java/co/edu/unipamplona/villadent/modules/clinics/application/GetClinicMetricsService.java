package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ClinicMetrics;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicMetricsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;

/**
 * RNF08, S5: resolves the clinic and its time zone, then delegates the clinic-scoped counts
 * to the platform repository, which reads outside row level security.
 */
public class GetClinicMetricsService implements GetClinicMetricsUseCase {

    private final PlatformClinicRepository clinics;
    private final Clock clock;

    public GetClinicMetricsService(PlatformClinicRepository clinics, Clock clock) {
        this.clinics = clinics;
        this.clock = clock;
    }

    @Override
    public ClinicMetrics clinicMetrics(long clinicId) {
        Clinic clinic = clinics.findById(clinicId).orElseThrow(ClinicNotFoundException::new);
        ZoneId zone = ZoneId.of(clinic.timeZone());
        LocalDate today = LocalDate.now(clock.withZone(zone));
        LocalDate monthStart = today.with(TemporalAdjusters.firstDayOfMonth());
        LocalDate monthEnd = today.with(TemporalAdjusters.lastDayOfMonth());
        Instant windowStart = clock.instant().minusSeconds(30L * 24 * 60 * 60);
        return clinics.findMetrics(clinicId, monthStart, monthEnd, windowStart);
    }
}
