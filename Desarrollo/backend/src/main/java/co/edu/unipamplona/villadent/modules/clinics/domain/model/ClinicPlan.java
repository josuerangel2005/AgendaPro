package co.edu.unipamplona.villadent.modules.clinics.domain.model;

/**
 * Subscription plan of a clinic (RF19).
 *
 * <p>A clinic on {@link #GRATIS} can keep at most one active dentist and receive at most
 * fifty appointments in a calendar month; {@link #PRO} lifts both limits and carries an
 * optional expiry date. The limits live here so every rule reads the same numbers.
 */
public enum ClinicPlan {
    GRATIS(1, 50),
    PRO(null, null);

    private final Integer dentistLimit;
    private final Integer appointmentLimit;

    ClinicPlan(Integer dentistLimit, Integer appointmentLimit) {
        this.dentistLimit = dentistLimit;
        this.appointmentLimit = appointmentLimit;
    }

    /** Maximum number of active dentists, or {@code null} when the plan has no limit. */
    public Integer dentistLimit() {
        return dentistLimit;
    }

    /** Maximum number of appointments per calendar month, or {@code null} without limit. */
    public Integer appointmentLimit() {
        return appointmentLimit;
    }
}
