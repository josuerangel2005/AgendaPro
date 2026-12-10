package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import java.time.Instant;

/**
 * RNF08: per-clinic usage counters read with the platform datasource, outside row level
 * security, so the platform panel can compare clinics.
 *
 * @param lastStaffLoginAt the most recent successful sign-in of any staff account of the
 *     clinic, or {@code null} when nobody has signed in yet.
 */
public record ClinicMetrics(
        long appointmentsThisMonth,
        long patients,
        long activeDentists,
        long remindersSent30d,
        long remindersFailed30d,
        Instant lastStaffLoginAt) {
}
