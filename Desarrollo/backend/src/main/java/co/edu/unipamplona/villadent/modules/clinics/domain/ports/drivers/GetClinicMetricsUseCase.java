package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

/** RNF08, S5: the platform reads one clinic's usage counters. */
public interface GetClinicMetricsUseCase {

    ClinicMetrics clinicMetrics(long clinicId);
}
